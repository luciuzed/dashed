import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { backend } from './backend';
import { Icon } from './icons';
import { describe, type Note } from './types';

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
      if (document.hidden) saveDraft();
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

  return <div class="notes-body">
    <div class="note-toolbar">
      <div class="note-file" title={name}>
        <Icon name="file" size={15} />
        <span>{name}</span>
        {(note.dirty || pendingText) && <span class="dirty-dot" aria-label="Unsaved file">●</span>}
      </div>
    </div>
    <textarea spellcheck={false} aria-label="Notepad text" placeholder="Write a note…"
      value={text} onInput={input} />
    <div class="note-status" role="status">
      <span>{status}</span>
      <span><span class="numeric">{count}</span> characters</span>
    </div>
  </div>;
}
