use crate::model::{Fault, Note, Reply, Task, Theme, WidgetRect};
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Serialize, de::DeserializeOwned};
use std::{collections::HashSet, path::Path, sync::Mutex, time::Duration};

pub struct Store(Mutex<Connection>);

pub fn db_error(_: rusqlite::Error) -> Fault {
    Fault::new(
        "storage",
        "The local database could not complete that change.",
    )
}

impl Store {
    fn initialize(path: &Path) -> rusqlite::Result<Self> {
        let mut db = Connection::open(path)?;
        db.busy_timeout(Duration::from_secs(3))?;
        let version: i64 = db.pragma_query_value(None, "user_version", |row| row.get(0))?;
        if version > 1 {
            return Err(rusqlite::Error::InvalidQuery);
        }
        db.pragma_update(None, "journal_mode", "WAL")?;
        if version == 0 {
            let tx = db.transaction()?;
            tx.execute_batch(
                    "CREATE TABLE tasks (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        title TEXT NOT NULL,
                        done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
                    );
                    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                    CREATE TABLE widget_layout (position INTEGER PRIMARY KEY, rectangle TEXT NOT NULL);
                    CREATE TABLE note_draft (
                        id INTEGER PRIMARY KEY CHECK (id = 1),
                        draft TEXT NOT NULL
                    );
                    PRAGMA user_version = 1;",
                )?;
            tx.commit()?;
        }
        Ok(Self(Mutex::new(db)))
    }

    pub fn open(path: &Path) -> Reply<Self> {
        Self::initialize(path).map_err(|_| {
            Fault::new("database_open", format!(
                "Dashed could not open or migrate its local data at {}. Your data file was retained.",
                path.display()
            ))
        })
    }

    pub fn read<T>(&self, read: impl FnOnce(&mut Connection) -> Reply<T>) -> Reply<T> {
        let mut db = self
            .0
            .lock()
            .map_err(|_| Fault::new("storage", "Restart Dashed to reopen local storage."))?;
        read(&mut db)
    }

    pub fn get<T: DeserializeOwned>(&self, key: &str) -> Reply<Option<T>> {
        self.read(|db| {
            let row: Option<String> = db
                .query_row("SELECT value FROM settings WHERE key = ?", [key], |row| {
                    row.get(0)
                })
                .optional()
                .map_err(db_error)?;
            row.map(|value| parse(&value)).transpose()
        })
    }

    pub fn set(&self, key: &str, value: &impl Serialize) -> Reply<()> {
        self.read(|db| {
            db.execute(
                "INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![key, encode(value)?],
            ).map_err(db_error)?;
            Ok(())
        })
    }

    pub fn theme(&self) -> Reply<Theme> {
        Ok(self.get("theme")?.unwrap_or(Theme::Dark))
    }

    pub fn tasks(&self) -> Reply<Vec<Task>> {
        self.read(|db| {
            let mut query = db
                .prepare("SELECT id, title, done FROM tasks ORDER BY id DESC")
                .map_err(db_error)?;
            query
                .query_map([], |row| {
                    Ok(Task {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        done: row.get(2)?,
                    })
                })
                .map_err(db_error)?
                .collect::<Result<_, _>>()
                .map_err(db_error)
        })
    }

    pub fn change_task(
        &self,
        id: Option<i64>,
        title: Option<String>,
        done: Option<bool>,
        remove: bool,
    ) -> Reply<Vec<Task>> {
        let title = title
            .map(|title| {
                let title = title.trim().to_owned();
                if title.is_empty() || title.len() > 1000 || title.contains(['\r', '\n', '\0']) {
                    Err(Fault::new(
                        "invalid_task",
                        "Enter one line of text up to 1,000 bytes.",
                    ))
                } else {
                    Ok(title)
                }
            })
            .transpose()?;
        self.read(|db| {
            let changed = match (id, title, done, remove) {
                (None, Some(title), None, false) => {
                    db.execute("INSERT INTO tasks (title) VALUES (?)", [title])
                }
                (Some(id), Some(title), None, false) => db.execute(
                    "UPDATE tasks SET title = ? WHERE id = ?",
                    params![title, id],
                ),
                (Some(id), None, Some(done), false) => {
                    db.execute("UPDATE tasks SET done = ? WHERE id = ?", params![done, id])
                }
                (Some(id), None, None, true) => db.execute("DELETE FROM tasks WHERE id = ?", [id]),
                _ => return Err(Fault::new("invalid_task", "Choose a valid task action.")),
            }
            .map_err(db_error)?;
            if changed == 0 {
                return Err(Fault::new("missing_task", "This task no longer exists."));
            }
            Ok(())
        })?;
        self.tasks()
    }

    pub fn layout(&self) -> Reply<Vec<WidgetRect>> {
        self.read(|db| {
            let mut query = db
                .prepare("SELECT rectangle FROM widget_layout ORDER BY position")
                .map_err(db_error)?;
            query
                .query_map([], |row| row.get::<_, String>(0))
                .map_err(db_error)?
                .map(|row| parse(&row.map_err(db_error)?))
                .collect()
        })
    }

    pub fn save_layout(&self, layout: Vec<WidgetRect>) -> Reply<()> {
        const MAX_IMAGES: usize = 16;
        const MAX_WIDGETS: usize = 7 + MAX_IMAGES;
        let mut ids = HashSet::new();
        let mut layers = HashSet::new();
        if layout.len() > MAX_WIDGETS
            || layout.iter().filter(|rect| rect.image.is_some()).count() > MAX_IMAGES
            || layout.iter().any(|rect| {
                !ids.insert(rect.widget_id.as_str())
                    || !layers.insert(rect.z)
                    || usize::from(rect.z) > MAX_WIDGETS
                    || !valid_widget(rect)
                    || !(0.0..=12_000.0).contains(&rect.x)
                    || !(0.0..=12_000.0).contains(&rect.y)
            })
        {
            return Err(Fault::new(
                "invalid_layout",
                "The arrangement contains out-of-range widget positions.",
            ));
        }
        self.read(|db| {
            let tx = db.transaction().map_err(db_error)?;
            tx.execute("DELETE FROM widget_layout", [])
                .map_err(db_error)?;
            for (position, rect) in layout.iter().enumerate() {
                tx.execute(
                    "INSERT INTO widget_layout VALUES (?, ?)",
                    params![position as i64, encode(rect)?],
                )
                .map_err(db_error)?;
            }
            tx.commit().map_err(db_error)
        })
    }

    pub fn note(&self) -> Reply<Note> {
        self.read(read_note)
    }
}

fn valid_widget(rect: &WidgetRect) -> bool {
    let (min_width, min_height) = if let Some(image) = &rect.image {
        let valid_id = rect.widget_id.strip_prefix("image-").is_some_and(|id| {
            id.len() == 36
                && id
                    .bytes()
                    .all(|byte| byte.is_ascii_hexdigit() || byte == b'-')
        });
        let valid_source = image.source.len() <= 4 * 1024 * 1024
            && image
                .source
                .strip_prefix("data:image/webp;base64,")
                .is_some_and(|data| {
                    data.starts_with("UklGR")
                        && data.len().is_multiple_of(4)
                        && data
                            .bytes()
                            .all(|byte| byte.is_ascii_alphanumeric() || b"+/=".contains(&byte))
                });
        if !valid_id || image.name.is_empty() || image.name.len() > 1024 || !valid_source {
            return false;
        }
        (84.0, 72.0)
    } else if matches!(
        rect.widget_id.as_str(),
        "clock" | "tasks" | "note" | "calendar" | "media" | "stats" | "focus"
    ) {
        (132.0, 96.0)
    } else {
        return false;
    };
    (min_width..=4_000.0).contains(&rect.width) && (min_height..=4_000.0).contains(&rect.height)
}

pub fn read_note(db: &mut Connection) -> Reply<Note> {
    let row: Option<String> = db
        .query_row("SELECT draft FROM note_draft WHERE id = 1", [], |row| {
            row.get(0)
        })
        .optional()
        .map_err(db_error)?;
    Ok(row
        .map(|value| parse(&value))
        .transpose()?
        .unwrap_or_default())
}

pub fn put_note(db: &mut Connection, note: &Note) -> Reply<()> {
    db.execute(
        "INSERT INTO note_draft VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET draft = excluded.draft",
        [encode(note)?],
    )
    .map_err(db_error)?;
    Ok(())
}

fn encode(value: &impl Serialize) -> Reply<String> {
    serde_json::to_string(value)
        .map_err(|_| Fault::new("storage", "This change could not be stored."))
}

fn parse<T: DeserializeOwned>(value: &str) -> Reply<T> {
    serde_json::from_str(value)
        .map_err(|_| Fault::new("storage", "Stored settings could not be read."))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn photo() -> WidgetRect {
        serde_json::from_value(serde_json::json!({
            "widgetId": "image-33854447-2c21-4fca-8662-16599188bb36",
            "x": 16, "y": 32, "width": 232, "height": 128, "z": 1,
            "image": {
                "name": "Photo.webp",
                "source": "data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",
                "cropped": true,
            }
        })).unwrap()
    }

    #[test]
    fn invalid_images_leave_the_previous_layout_intact() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("dashed.sqlite3");
        let store = Store::open(&path).unwrap();
        store.save_layout(vec![photo()]).unwrap();
        let mut bad = photo();
        bad.image.as_mut().unwrap().source = "https://example.org/photo.webp".into();

        assert!(store.save_layout(vec![bad]).is_err());
        drop(store);

        let reopened = Store::open(&path).unwrap();
        let layout = reopened.layout().unwrap();
        assert_eq!(layout[0].widget_id, photo().widget_id);
        assert_eq!(layout[0].width, 232.0);
        assert!(layout[0].image.as_ref().unwrap().cropped);
    }

    #[test]
    fn a_duplicate_widget_cannot_replace_the_layout() {
        let store = Store::open(Path::new(":memory:")).unwrap();
        assert!(store.save_layout(vec![photo(), photo()]).is_err());
        assert!(store.layout().unwrap().is_empty());
    }

    #[test]
    fn reopening_restores_the_theme_and_completed_tasks() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("dashed.sqlite3");
        let store = Store::open(&path).unwrap();
        store.set("theme", &Theme::System).unwrap();
        let tasks = store
            .change_task(None, Some("  Read  ".into()), None, false)
            .unwrap();
        let id = tasks[0].id;
        store
            .change_task(Some(id), None, Some(true), false)
            .unwrap();
        drop(store);

        let reopened = Store::open(&path).unwrap();
        let saved = reopened.tasks().unwrap();

        assert!(matches!(reopened.theme().unwrap(), Theme::System));
        assert_eq!(saved[0].title, "Read");
        assert!(saved[0].done);
    }

    #[test]
    fn invalid_task_input_does_not_add_a_row() {
        let store = Store::open(Path::new(":memory:")).unwrap();
        for title in ["  ", "a\nb", &"a".repeat(1001)] {
            assert!(
                store
                    .change_task(None, Some(title.into()), None, false)
                    .is_err()
            );
        }
        assert!(store.tasks().unwrap().is_empty());
    }

    #[test]
    fn newer_databases_are_left_untouched() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("dashed.sqlite3");
        let connection = Connection::open(&path).unwrap();
        connection.pragma_update(None, "user_version", 2).unwrap();
        drop(connection);
        let before = std::fs::read(&path).unwrap();

        assert!(Store::open(&path).is_err());

        assert_eq!(std::fs::read(path).unwrap(), before);
    }
}
