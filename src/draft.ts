import type { Note } from './types';

const limit = 2 * 1024 * 1024;

export function emptyNote(revision = 0): Note {
  return { text: '', name: null, dirty: false, revision };
}

export function checkRevision(note: Note, revision: number) {
  if (note.revision !== revision) {
    throw { code: 'document_conflict', message: 'The draft changed. Try again.' };
  }
}

function checkText(text: string) {
  if (text.includes('\0') || new TextEncoder().encode(text).length > limit) {
    throw { code: 'unsupported_text', message: 'Use plain text smaller than 2 MiB.' };
  }
}

export function editDraft(note: Note, text: string, revision: number): Note {
  checkText(text);
  checkRevision(note, revision);
  if (note.text === text) return note;

  return { ...note, text, dirty: true, revision: revision + 1 };
}
