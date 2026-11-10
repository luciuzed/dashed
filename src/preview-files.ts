import { checkRevision, decodeText, emptyNote, maxFileBytes, unsupportedText } from './draft';
import { readPreview, updatePreview } from './preview';
import type { DocumentAction, Note } from './types';

function chooseFile(): Promise<File | null> {
  const input = document.createElement('input');
  input.type = 'file';

  return new Promise(resolve => {
    input.addEventListener('change', () => resolve(input.files?.item(0) ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

async function openFile(revision: number): Promise<Note | null> {
  const file = await chooseFile();
  if (!file) return null;
  if (file.size > maxFileBytes) throw unsupportedText;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = decodeText(bytes);
  return { text, name: file.name, dirty: false, revision: revision + 1 };
}

function download(note: Note, saveAs: boolean): Note | null {
  let name = note.name;
  if (saveAs || !name) {
    name = window.prompt('File name', name || 'Untitled.txt')?.trim() || null;
  }
  if (!name) return null;

  const blob = new Blob([note.text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { ...note, name, dirty: false, revision: note.revision + 1 };
}

export async function previewFile(action: DocumentAction, revision: number): Promise<Note | null> {
  const current = readPreview().note;
  checkRevision(current, revision);

  let next: Note | null;
  if (action === 'new') {
    next = emptyNote(revision + 1);
  } else if (action === 'open') {
    next = await openFile(revision);
  } else {
    next = download(current, action === 'saveAs');
  }
  if (!next) return null;

  return updatePreview(data => {
    // A second preview tab might have edited the draft while the picker was open.
    checkRevision(data.note, revision);
    data.note = next;
    return data.note;
  });
}
