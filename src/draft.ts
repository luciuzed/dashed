import type { Note } from './types';

const limit = 2 * 1024 * 1024;
export const maxFileBytes = limit * 2 + 2;
export const unsupportedText = { code: 'unsupported_text', message: 'Use plain text smaller than 2 MiB.' };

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
    throw unsupportedText;
  }
}

export function editDraft(note: Note, text: string, revision: number): Note {
  checkText(text);
  checkRevision(note, revision);
  if (note.text === text) return note;

  return { ...note, text, dirty: true, revision: revision + 1 };
}

export function decodeText(bytes: Uint8Array) {
  let encoding = 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';

  let text: string;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw unsupportedText;
  }

  if (text.includes('\0')) throw unsupportedText;
  return text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}
