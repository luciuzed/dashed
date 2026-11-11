import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { backend, native } from './backend';
import { Icon } from './icons';
import { describe, type DocumentAction, type Note } from './types';

const actions: [DocumentAction, string][] = [
  ['new', 'New'], ['open', 'Open'], ['save', 'Save'], ['saveAs', 'Save As'],
];

function draftStatus(note: Note, pending: boolean) {
  if (pending) return 'Saving draft…';
  if (note.dirty) return 'Draft saved locally';
  if (note.name) return 'Saved';
  return 'Plain text';
}

export function Notepad({ initial }: { initial: Note }) {
  const [note, setNote] = useState(initial);
  const [text, setText] = useState(initial.text);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const locked = useRef(false);
  const latest = useRef(initial.text);
  const stored = useRef(initial);
  const pending = useRef<Promise<Note> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pendingText = text !== note.text;
  const status = message || draftStatus(note, pendingText);
  const name = note.name || 'Untitled';
  const count = new Intl.NumberFormat().format(text.length);

  async function flush() {
    clearTimeout(timer.current);
    while (pending.current) await pending.current;
    if (latest.current === stored.current.text) return stored.current;

    pending.current = backend.draft(latest.current, stored.current.revision);
    try {
      const saved = await pending.current;
      stored.current = saved;
      setNote(saved);
      return saved;
    } finally {
      pending.current = null;
    }
  }

  function saveDraft() {
    void flush().catch(error => setMessage(describe(error).message));
  }

  useEffect(() => {
    function saveWhenHidden() {
      if (document.hidden && !locked.current) saveDraft();
    }

    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', saveWhenHidden);
    };
  }, []);

  function input(event: JSX.TargetedEvent<HTMLTextAreaElement>) {
    latest.current = event.currentTarget.value;
    setText(latest.current);
    setMessage('');
    clearTimeout(timer.current);
    timer.current = setTimeout(saveDraft, 500);
  }

  async function file(action: DocumentAction) {
    if (locked.current) return;
    const replacing = action === 'new' || action === 'open';
    const dirty = stored.current.dirty || latest.current !== stored.current.text;
    const discard = replacing && dirty;
    if (discard && !window.confirm('Discard the unsaved draft?')) return;

    locked.current = true;
    setBusy(true);
    setMessage('');
    clearTimeout(timer.current);
    try {
      // An invalid draft can still be discarded. Wait for any earlier write first.
      if (discard) await pending.current;
      else await flush();

      const result = await backend.file(action, stored.current.revision, discard);
      if (!result) {
        if (discard) await flush();
        return;
      }

      latest.current = result.text;
      stored.current = result;
      setText(result.text);
      setNote(result);
      setConflict(false);
      if (action === 'save' || action === 'saveAs') {
        setMessage(native ? 'File saved' : 'File downloaded');
      }
    } catch (error) {
      const fault = describe(error);
      setConflict(fault.code === 'document_conflict');
      setMessage(fault.message);
      if (discard) await flush().catch(() => {});
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function saveShortcut(event: JSX.TargetedKeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;

    event.preventDefault();
    void file(event.shiftKey || conflict ? 'saveAs' : 'save');
  }

  return <div class="notes-body">
    <div class="note-toolbar">
      <div class="note-file" title={name}>
        <Icon name="file" size={15} />
        <span>{name}</span>
        {(note.dirty || pendingText) && <span class="dirty-dot" aria-label="Unsaved file">●</span>}
      </div>
      <div class="note-controls">
        {actions.map(([action, label]) =>
          <button class={action === 'save' ? 'button quiet note-save' : 'button quiet'} key={action}
            onClick={() => file(action)} disabled={busy || (action === 'save' && conflict)}>
            {label}
          </button>)}
      </div>
    </div>
    <textarea spellcheck={false} readOnly={busy} aria-label="Notepad text" placeholder="Write a note…"
      value={text} onInput={input} onKeyDown={saveShortcut} />
    <div class="note-status" role="status">
      <span>{status}</span>
      <span><span class="numeric">{count}</span> characters</span>
    </div>
  </div>;
}
