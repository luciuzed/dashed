use crate::{
    model::{Document, Encoding, Fault, Newline, Note, Reply},
    store::{Store, put_note, read_note},
};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::Path,
};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FilePath, FsExt};

const LIMIT: usize = 2 * 1024 * 1024;

pub fn check_text(text: &str) -> Reply<()> {
    if text.len() > LIMIT || text.contains('\0') {
        return Err(Fault::new(
            "unsupported_text",
            "Use plain text smaller than 2 MiB.",
        ));
    }
    Ok(())
}

fn read_disk(path: &Path) -> Reply<Vec<u8>> {
    let file = fs::File::open(path).map_err(|_| {
        Fault::new(
            "file_unavailable",
            "The file is unavailable or cannot be read.",
        )
    })?;
    read_bytes(file)
}

fn read_bytes(reader: impl Read) -> Reply<Vec<u8>> {
    let mut bytes = Vec::new();
    reader
        .take((LIMIT * 2 + 3) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| {
            Fault::new(
                "file_unavailable",
                "The file is unavailable or cannot be read.",
            )
        })?;
    if bytes.len() > LIMIT * 2 + 2 {
        return Err(Fault::new(
            "unsupported_text",
            "The document exceeds the size limit.",
        ));
    }
    Ok(bytes)
}

fn decode(bytes: &[u8]) -> Reply<(String, Encoding, Newline)> {
    let bad_text = || {
        Fault::new(
            "unsupported_text",
            "Open a UTF-8 or BOM-marked UTF-16 plain-text file.",
        )
    };
    let (text, style) = match bytes {
        [0xff, 0xfe, rest @ ..] | [0xfe, 0xff, rest @ ..] => {
            let (pairs, remainder) = rest.as_chunks::<2>();
            if !remainder.is_empty() {
                return Err(bad_text());
            }
            let little = bytes[0] == 0xff;
            let units: Vec<u16> = pairs
                .iter()
                .copied()
                .map(|pair| {
                    if little {
                        u16::from_le_bytes(pair)
                    } else {
                        u16::from_be_bytes(pair)
                    }
                })
                .collect();
            let style = if little {
                Encoding::Utf16Le
            } else {
                Encoding::Utf16Be
            };
            (String::from_utf16(&units).map_err(|_| bad_text())?, style)
        }
        [0xef, 0xbb, 0xbf, rest @ ..] => (
            String::from_utf8(rest.to_vec()).map_err(|_| bad_text())?,
            Encoding::Utf8Bom,
        ),
        _ => (
            String::from_utf8(bytes.to_vec()).map_err(|_| bad_text())?,
            Encoding::Utf8,
        ),
    };
    check_text(&text)?;
    let newline = text
        .find(['\r', '\n'])
        .map(|index| {
            if text[index..].starts_with("\r\n") {
                Newline::CrLf
            } else if text[index..].starts_with('\r') {
                Newline::Cr
            } else {
                Newline::Lf
            }
        })
        .unwrap_or(Newline::Lf);
    Ok((
        text.replace("\r\n", "\n").replace('\r', "\n"),
        style,
        newline,
    ))
}

fn encode(text: &str, style: Encoding, newline: Newline) -> Vec<u8> {
    let text = match newline {
        Newline::Lf => std::borrow::Cow::Borrowed(text),
        Newline::CrLf => text.replace('\n', "\r\n").into(),
        Newline::Cr => text.replace('\n', "\r").into(),
    };
    match style {
        Encoding::Utf8 => text.as_bytes().to_vec(),
        Encoding::Utf8Bom => [&[0xef, 0xbb, 0xbf], text.as_bytes()].concat(),
        Encoding::Utf16Le => [
            vec![0xff, 0xfe],
            text.encode_utf16().flat_map(u16::to_le_bytes).collect(),
        ]
        .concat(),
        Encoding::Utf16Be => [
            vec![0xfe, 0xff],
            text.encode_utf16().flat_map(u16::to_be_bytes).collect(),
        ]
        .concat(),
    }
}

fn fingerprint(bytes: &[u8]) -> [u8; 32] {
    Sha256::digest(bytes).into()
}

fn conflict() -> Fault {
    Fault::new(
        "document_conflict",
        "The linked document changed, moved, or became unreachable. Save your draft as a new file.",
    )
}

pub fn save_draft(store: &Store, text: String, revision: u64) -> Reply<Note> {
    check_text(&text)?;
    store.read(|db| {
        let mut note = read_note(db)?;
        if note.revision != revision {
            return Err(conflict());
        }
        if note.text != text {
            note.revision += 1;
            note.text = text;
            note.dirty = true;
            put_note(db, &note)?;
        }
        Ok(note.public())
    })
}

fn write_atomic(path: &Path, bytes: &[u8], replace: bool) -> Reply<()> {
    let cannot_save = || {
        Fault::new(
            "file_write",
            "Could not save to that location. Your draft is still available.",
        )
    };
    let folder = path.parent().ok_or_else(cannot_save)?;
    let mut temporary = tempfile::NamedTempFile::new_in(folder).map_err(|_| cannot_save())?;
    temporary
        .write_all(bytes)
        .and_then(|()| temporary.as_file().sync_all())
        .map_err(|_| cannot_save())?;
    if replace {
        temporary.persist(path).map_err(|_| cannot_save())?;
    } else {
        temporary
            .persist_noclobber(path)
            .map_err(|_| cannot_save())?;
    }
    Ok(())
}

fn open_selected(app: &AppHandle, selected: FilePath, revision: u64) -> Reply<Note> {
    let (bytes, name, reference) = match selected {
        FilePath::Path(path) => (
            read_disk(&path)?,
            path.file_name()
                .map(|name| name.to_string_lossy().into_owned()),
            Some(
                path.to_str()
                    .ok_or_else(|| {
                        Fault::new("file_unavailable", "The file name cannot be represented.")
                    })?
                    .to_owned(),
            ),
        ),
        FilePath::Url(url) => {
            let mut options = tauri_plugin_fs::OpenOptions::new();
            options.read(true);
            let file = app.fs().open(FilePath::Url(url), options).map_err(|_| {
                Fault::new(
                    "file_unavailable",
                    "Could not access the selected document.",
                )
            })?;
            (
                read_bytes(file)?,
                Some("Imported document".to_owned()),
                None,
            )
        }
    };
    let (text, encoding, newline) = decode(&bytes)?;
    Ok(Note {
        text,
        name,
        revision: revision + 1,
        dirty: false,
        document: reference.map(|path| Document {
            path,
            digest: fingerprint(&bytes),
            encoding,
            newline,
        }),
    })
}

fn save_file(path: &Path, snapshot: Note, linked: bool) -> Reply<Note> {
    let revision = snapshot.revision;
    let existing = if linked {
        snapshot.document.as_ref()
    } else {
        None
    };
    let replace = path.exists();
    if let Some(link) = existing {
        let current = read_disk(path).map_err(|_| conflict())?;
        if fingerprint(&current) != link.digest {
            return Err(conflict());
        }
    }
    let format = snapshot
        .document
        .as_ref()
        .map(|link| (link.encoding, link.newline))
        .unwrap_or((Encoding::Utf8, Newline::Lf));
    let location = path
        .to_str()
        .ok_or_else(|| Fault::new("file_write", "The chosen file name cannot be represented."))?;
    let bytes = encode(&snapshot.text, format.0, format.1);
    write_atomic(path, &bytes, replace)?;
    Ok(Note {
        text: snapshot.text,
        dirty: false,
        revision: revision + 1,
        name: path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned()),
        document: Some(Document {
            path: location.to_owned(),
            digest: fingerprint(&bytes),
            encoding: format.0,
            newline: format.1,
        }),
    })
}

pub fn action(
    app: &AppHandle,
    store: &Store,
    action: &str,
    revision: u64,
    discard: bool,
) -> Reply<Option<Note>> {
    let snapshot = store.note()?;
    if snapshot.revision != revision {
        return Err(conflict());
    }
    if snapshot.dirty && matches!(action, "new" | "open") && !discard {
        return Err(Fault::new(
            "dirty_document",
            "Confirm before replacing the current draft.",
        ));
    }
    let candidate = match action {
        "new" => Note {
            revision: revision + 1,
            ..Note::default()
        },
        "open" => {
            let Some(selected) = app
                .dialog()
                .file()
                .set_title("Open plain text")
                .blocking_pick_file()
            else {
                return Ok(None);
            };
            open_selected(app, selected, revision)?
        }
        "save" | "saveAs" => {
            let existing = if action == "save" {
                snapshot.document.as_ref()
            } else {
                None
            };
            let Some(path) = existing
                .map(|link| FilePath::Path(link.path.clone().into()))
                .or_else(|| {
                    app.dialog()
                        .file()
                        .set_title("Save plain text")
                        .set_file_name(snapshot.name.as_deref().unwrap_or("Untitled.txt"))
                        .blocking_save_file()
                })
            else {
                return Ok(None);
            };
            let FilePath::Path(path) = path else {
                return Err(Fault::new(
                    "file_write",
                    "This file provider does not support safe replacement. Your draft is still available.",
                ));
            };
            // Recheck the revision after the file dialog, before touching the linked file.
            return store.read(|db| {
                if read_note(db)?.revision != revision {
                    return Err(conflict());
                }
                let saved = save_file(&path, snapshot, action == "save")?;
                put_note(db, &saved)?;
                Ok(Some(saved.public()))
            });
        }
        _ => {
            return Err(Fault::new(
                "invalid_document_action",
                "Choose a valid document action.",
            ));
        }
    };
    store.read(|db| {
        if read_note(db)?.revision != revision {
            return Err(conflict());
        }
        put_note(db, &candidate)?;
        Ok(Some(candidate.public()))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_bom_and_line_endings() {
        for format in [
            Encoding::Utf8,
            Encoding::Utf8Bom,
            Encoding::Utf16Le,
            Encoding::Utf16Be,
        ] {
            for separator in [Newline::Lf, Newline::CrLf, Newline::Cr] {
                let bytes = encode("Coffee\nTea\n", format, separator);
                let (text, encoding, newline) = decode(&bytes).unwrap();
                assert_eq!(text, "Coffee\nTea\n");
                assert_eq!(encode(&text, encoding, newline), bytes);
            }
        }
    }

    #[test]
    fn rejects_binary_and_incomplete_utf16() {
        assert!(decode(b"ab\0c").is_err());
        assert!(decode(&[0xff, 0xfe, 0]).is_err());
    }

    #[test]
    fn save_replaces_the_linked_file_without_exposing_its_path() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("notes.txt");
        let mut note = save_file(&path, Note::default(), false).unwrap();
        note.text = "Coffee".into();

        let saved = save_file(&path, note, true).unwrap();

        assert_eq!(fs::read_to_string(path).unwrap(), "Coffee");
        assert!(saved.public().document.is_none());
        assert!(!saved.dirty);
    }

    #[test]
    fn external_changes_survive_a_conflicting_save() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("notes.txt");
        let note = save_file(&path, Note::default(), false).unwrap();
        fs::write(&path, "Another edit").unwrap();

        let result = save_file(&path, note, true);

        assert_eq!(result.err().unwrap().code, "document_conflict");
        assert_eq!(fs::read_to_string(path).unwrap(), "Another edit");
    }

    #[test]
    fn stale_edits_leave_the_saved_draft_intact() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("dashed.sqlite3");
        let store = Store::open(&path).unwrap();
        save_draft(&store, "Shopping".into(), 0).unwrap();

        assert!(save_draft(&store, "Stale".into(), 0).is_err());
        drop(store);

        let saved = Store::open(&path).unwrap().note().unwrap();
        assert_eq!(saved.text, "Shopping");
        assert!(saved.dirty);
    }
}
