import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editDraft, emptyNote } from '../src/draft.ts';

test('editing a draft keeps the file name and marks the file as unsaved', () => {
  const note = { ...emptyNote(), name: 'List.txt' };

  const edited = editDraft(note, 'Bread', 0);

  assert.equal(edited.name, 'List.txt');
  assert.equal(edited.dirty, true);
  assert.equal(edited.revision, 1);
});

test('unchanged text keeps the current revision', () => {
  const note = editDraft(emptyNote(), 'Bread', 0);

  const unchanged = editDraft(note, 'Bread', 1);

  assert.equal(unchanged.revision, 1);
});

test('a stale revision cannot replace a newer draft', () => {
  const note = editDraft(emptyNote(), 'Bread', 0);

  assert.throws(() => editDraft(note, 'Milk', 0), { code: 'document_conflict' });
  assert.equal(note.text, 'Bread');
});

test('drafts accept up to two MiB of UTF-8 text', () => {
  const text = 'é'.repeat(1024 * 1024);
  const note = editDraft(emptyNote(), text, 0);

  assert.throws(() => editDraft(note, text + 'a', 1), { code: 'unsupported_text' });
  assert.equal(note.revision, 1);
});
