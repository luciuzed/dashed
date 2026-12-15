import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { backend, native } from './backend';
import { dayId, monthWeeks } from './calendar';
import { Icon } from './icons';
import { describe, type DocumentAction, type Media, type MediaAction, type Note, type Stats, type Task } from './types';

function useCurrentTime() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const instant = new Date();
      setNow(instant);
      timer = setTimeout(tick, 60_000 - (instant.getTime() % 60_000) + 20);
    };
    tick();
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

export function Clock() {
  const now = useCurrentTime();
  const parts = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).formatToParts(now);
  const digits = parts.filter(part => part.type !== 'dayPeriod').map(part => part.value).join('').trim();
  const period = parts.find(part => part.type === 'dayPeriod')?.value;
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
  return <div class="clock-body">
    <div class="clock-values">
      <time class="clock-digits" dateTime={now.toISOString()}>{digits}</time>
      {period && <span class="clock-period">{period}</span>}
    </div>
    <div class="clock-date">{date}</div>
  </div>;
}

export function Tasks({ initial }: { initial: Task[] }) {
  const [items, setItems] = useState(initial);
  const [text, setText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchButton = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const open = items.filter(task => !task.done);
  const completed = items.filter(task => task.done);
  const term = query.trim().toLocaleLowerCase();
  const matches = term ? [...open, ...completed].filter(task => task.title.toLocaleLowerCase().includes(term)) : [];

  function closeSearch() {
    setSearchOpen(false);
    setQuery('');
    searchButton.current?.focus();
  }

  async function change(command: Parameters<typeof backend.task>[0]) {
    if (busy) return false;
    setBusy(true);
    setError('');
    try { setItems(await backend.task(command)); return true; }
    catch (fault) { setError(describe(fault).message); return false; }
    finally { setBusy(false); }
  }

  const add = async (event: SubmitEvent) => {
    event.preventDefault();
    const submitted = text;
    if (submitted.trim() && await change({ title: submitted })) {
      setText(current => current === submitted ? '' : current);
    }
  };

  const render = (task: Task) => <li class={task.done ? 'task-row is-done' : 'task-row'} key={task.id}>
    <input type="checkbox" class="task-checkbox" checked={task.done} disabled={busy}
      aria-label={task.done ? `Reopen ${task.title}` : `Complete ${task.title}`}
      onChange={() => void change({ id: task.id, done: !task.done })} />
    {editing === task.id ? (
      <form class="rename-task" onSubmit={async event => {
        event.preventDefault();
        if (await change({ id: task.id, title })) setEditing(null);
      }}>
        <input aria-label="Task title" autoFocus value={title} maxlength={1000}
          onInput={event => setTitle(event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Escape') setEditing(null); }} />
        <button class="icon-button" title="Save task title" aria-label="Save task title" disabled={busy || !title.trim()}>
          <Icon name="check" />
        </button>
        <button class="icon-button" type="button" title="Cancel edit" aria-label="Cancel task edit" onClick={() => setEditing(null)}>
          <Icon name="close" />
        </button>
      </form>
    ) : <>
      <span class="task-title">{task.title}</span>
      <button class="icon-button task-action" title="Rename task" aria-label={`Rename ${task.title}`} disabled={busy}
        onClick={() => { setTitle(task.title); setEditing(task.id); }}><Icon name="edit" size={15} /></button>
      <button class="icon-button task-action" title="Delete task" aria-label={`Delete ${task.title}`} disabled={busy}
        onClick={() => void change({ id: task.id, remove: true })}><Icon name="trash" size={15} /></button>
    </>}
  </li>;

  return <div class="tasks-body">
    <form class="task-input" onSubmit={add}>
      <input aria-label="New task" placeholder="Add a task…" maxlength={1000}
        value={text} onInput={event => setText(event.currentTarget.value)} />
      <button class="button primary add-task" disabled={busy || !text.trim()} aria-label="Add task" title="Add task">
        <Icon name="plus" size={17} />
      </button>
      <button ref={searchButton} class="icon-button secondary task-search-button" type="button" aria-label="Search tasks"
        title="Search tasks" aria-expanded={searchOpen} onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)}>
        <Icon name="search" size={16} />
      </button>
    </form>
    {searchOpen && <div class="task-input">
      <input type="search" aria-label="Filter tasks by title" placeholder="Search all tasks…" autoFocus value={query}
        onInput={event => setQuery(event.currentTarget.value)} onKeyDown={event => {
          if (event.key === 'Escape') { event.preventDefault(); closeSearch(); }
        }} />
    </div>}
    {error && <p class="widget-message" role="alert">{error}</p>}
    <div class="task-list">
      {term ? (matches.length ? <ul class="plain-list">{matches.map(render)}</ul> :
        <p class="tasks-empty" role="status">No matching tasks</p>) : <>
        {open.length ? <ul class="plain-list">{open.map(render)}</ul> :
          <p class="tasks-empty">{completed.length ? 'All tasks complete' : 'No tasks yet'}</p>}
        {completed.length > 0 && <details class="completed">
          <summary><Icon name="chevron" size={14} /> Completed <span class="numeric">{completed.length}</span></summary>
          <ul class="plain-list">{completed.map(render)}</ul>
        </details>}
      </>}
    </div>
  </div>;
}

export function Notepad({ initial }: { initial: Note }) {
  const [note, setNote] = useState(initial);
  const [text, setText] = useState(initial.text);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const latest = useRef(initial.text);
  const stored = useRef(initial);
  const pending = useRef<Promise<Note> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const locked = useRef(false);

  async function flush() {
    clearTimeout(timer.current);
    if (pending.current) await pending.current;
    if (latest.current === stored.current.text) return stored.current;
    const mutation = backend.draft(latest.current, stored.current.revision);
    pending.current = mutation;
    try {
      const value = await mutation;
      stored.current = value;
      setNote(value);
      return value;
    } finally {
      if (pending.current === mutation) pending.current = null;
    }
  }

  useEffect(() => {
    const onHide = () => {
      if (document.hidden && !locked.current) void flush().catch(error => setMessage(describe(error).message));
    };
    document.addEventListener('visibilitychange', onHide);
    return () => { clearTimeout(timer.current); document.removeEventListener('visibilitychange', onHide); };
  }, []);

  function input(event: JSX.TargetedEvent<HTMLTextAreaElement, Event>) {
    const value = event.currentTarget.value;
    latest.current = value;
    setText(value);
    setMessage('');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void flush().catch(error => setMessage(describe(error).message));
    }, 500);
  }

  async function file(action: DocumentAction) {
    if (locked.current) return;
    const replacing = action === 'new' || action === 'open';
    const dirty = stored.current.dirty || latest.current !== stored.current.text;
    if (replacing && dirty && !window.confirm('Discard the unsaved draft?')) return;
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      const snapshot = replacing && dirty ? await pending.current ?? stored.current : await flush();
      if (replacing) clearTimeout(timer.current);
      const result = await backend.file(action, snapshot.revision, replacing && dirty);
      if (!result) {
        if (replacing && dirty) await flush();
        return;
      }
      latest.current = result.text;
      stored.current = result;
      setText(result.text);
      setNote(result);
      setConflict(false);
      if (action === 'save' || action === 'saveAs') setMessage(native ? 'File saved' : 'File downloaded');
    } catch (error) {
      const fault = describe(error);
      setConflict(fault.code === 'document_conflict');
      setMessage(fault.message);
      if (replacing && dirty) await flush().catch(() => {});
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  const pendingText = text !== note.text;
  const status = message || (pendingText ? 'Saving draft…' : note.dirty ? 'Draft saved locally' : note.name ? 'Saved' : 'Plain text');
  return <div class="notes-body">
    <div class="note-toolbar">
      <div class="note-file" title={note.name || 'Untitled'}><Icon name="file" size={15} /> <span>{note.name || 'Untitled'}</span>
        {(note.dirty || pendingText) && <span class="dirty-dot" aria-label="Unsaved file">●</span>}
      </div>
      <div class="note-controls">
        {([['new', 'New'], ['open', 'Open'], ['save', 'Save'], ['saveAs', 'Save As']] as const).map(([action, label]) =>
          <button class={action === 'save' ? 'button quiet note-save' : 'button quiet'} key={action}
            onClick={() => void file(action)} disabled={busy || (action === 'save' && conflict)}>{label}</button>)}
      </div>
    </div>
    <textarea spellcheck={false} readOnly={busy} aria-label="Notepad text" placeholder="Write a note…"
      value={text} onInput={input} onKeyDown={event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          void file(event.shiftKey || conflict ? 'saveAs' : 'save');
        }
      }} />
    <div class="note-status" role="status"><span>{status}</span><span><span class="numeric">{new Intl.NumberFormat().format(text.length)}</span> characters</span></div>
  </div>;
}

function MediaArtwork({ thumbnail }: { thumbnail?: string | null }) {
  const [failed, setFailed] = useState(false);
  return <div class="media-artwork">
    {thumbnail && !failed ? <img src={thumbnail} alt="" onError={() => setFailed(true)} /> :
      <Icon name="music" size={24} />}
  </div>;
}

export function NowPlaying() {
  const [media, setMedia] = useState<Media | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    let receivedUpdate = false;
    let dispose = () => {};
    void backend.onMedia(value => {
      if (!live) return;
      receivedUpdate = true;
      setMedia(value);
      setError('');
    }).then(unlisten => {
      if (!live) { unlisten(); return null; }
      dispose = unlisten;
      return backend.media();
    }).then(value => { if (live && !receivedUpdate) setMedia(value); })
      .catch(error => { if (live && !receivedUpdate) setError(describe(error).message); });
    return () => { live = false; dispose(); };
  }, []);

  async function transport(action: MediaAction) {
    if (!media || busy) return;
    setBusy(true);
    setError('');
    try { await backend.mediaAction(action, media.generation); }
    catch (fault) { setError(describe(fault).message); }
    finally { setBusy(false); }
  }

  return <div class="media-body">
    <div class="media-details">
      <div class="track">
        <div class="track-title" title={media?.title || undefined}>{media?.title || (media ? 'Untitled media' : 'Nothing playing')}</div>
        {media?.artist && <div class="track-source" title={media.artist}>{media.artist}</div>}
        {!media && <div class="track-source">{native ? 'Start playback in a media app' : 'Available in the Windows app'}</div>}
      </div>
      <MediaArtwork key={media?.thumbnail ?? ''} thumbnail={media?.thumbnail} />
    </div>
    <div class="transport">
      {([['previous', 'previous', 'Previous track'], ['toggle', media?.playing ? 'pause' : 'play', media?.playing ? 'Pause' : 'Play'],
        ['next', 'next', 'Next track']] as const).map(([action, icon, title]) =>
        <button class={action === 'toggle' ? 'icon-button transport-main' : 'icon-button'} key={action} aria-label={title}
          title={title} disabled={!media?.actions.includes(action) || busy} onClick={() => void transport(action)}>
          <Icon name={icon} size={17} />
        </button>)}
    </div>
    {error && <p class="widget-message" role="alert">{error}</p>}
  </div>;
}

function Metric({ label, load, detail }: { label: string; load?: number | null; detail?: string }) {
  const percent = load == null || !Number.isFinite(load) ? null : Math.round(Math.min(100, Math.max(0, load)));
  return <li class="metric" title={detail}>
    <div class="metric-ring" aria-hidden="true">
      <svg viewBox="0 0 100 100" focusable="false">
        <circle class="metric-track" cx="50" cy="50" r="44" />
        {percent != null && percent > 0 && <circle class="metric-fill" cx="50" cy="50" r="44" pathLength="100"
          stroke-dasharray={`${percent} 100`} transform="rotate(-90 50 50)" />}
      </svg>
      <span class="metric-value">{percent ?? '—'}{percent != null && <small>%</small>}</span>
    </div>
    <span class="metric-label">{label}<span class="sr-only"> {percent == null ? 'unavailable' : `${percent}%`}</span></span>
    <span class={label === 'RAM' ? 'metric-detail numeric' : 'metric-detail'}>{detail}</span>
  </li>;
}

export function SystemStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let sampling = false;
    const sample = async () => {
      clearTimeout(timer);
      if (!native || document.hidden || sampling) return;
      sampling = true;
      try {
        const value = await backend.stats();
        if (live) setStats(value);
      } catch {
        if (live) setStats(null);
      } finally {
        sampling = false;
        if (live && !document.hidden) timer = setTimeout(sample, 2000);
      }
    };
    void sample();
    document.addEventListener('visibilitychange', sample);
    return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', sample); };
  }, []);
  const memory = stats?.ramTotal ? {
    text: `${(stats.ramUsed / 2 ** 30).toFixed(1)} / ${(stats.ramTotal / 2 ** 30).toFixed(1)} GB`,
    load: stats.ramUsed / stats.ramTotal * 100,
  } : null;
  const [gpu1, gpu2] = stats?.gpus ?? [];
  return <div class="stats-body">
    <ul class="stats-grid plain-list" aria-label="Hardware utilization">
      <Metric label="CPU" load={stats?.cpu} />
      <Metric label="RAM" load={memory?.load} detail={memory?.text} />
      <Metric label="GPU1" load={gpu1?.load} detail={gpu1?.name ?? (stats ? 'No GPU detected' : undefined)} />
      <Metric label="GPU2" load={gpu2?.load} detail={gpu2?.name ?? (stats ? 'No second GPU detected' : undefined)} />
    </ul>
  </div>;
}

const showMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const shortWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const longWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const weekdays = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, 7 + index));

export function CalendarPanel() {
  const now = useCurrentTime();
  const [viewedMonth, setViewedMonth] = useState<Date | null>(null);
  const month = viewedMonth ?? now;
  const today = dayId(now);
  const monthTitle = showMonth.format(month);
  const moveMonth = (step: number) => setViewedMonth(previous => {
    const active = previous ?? now;
    const next = new Date(active.getFullYear(), active.getMonth() + step, 1);
    return next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth() ? null : next;
  });

  return <div class="calendar-body">
    <div class="calendar-month-bar">
      <h3 aria-live="polite">{monthTitle}</h3>
      <div class="calendar-month-navigation">
        <button class="icon-button quiet" aria-label="Previous month" title="Previous month" onClick={() => moveMonth(-1)}>
          <Icon name="left" size={16} />
        </button>
        <button class="icon-button quiet" aria-label="Next month" title="Next month" onClick={() => moveMonth(1)}>
          <Icon name="right" size={16} />
        </button>
      </div>
    </div>
    <table class="calendar-month" aria-label={monthTitle}>
      <thead><tr>
        {weekdays.map((date, weekday) => <th key={weekday} scope="col" abbr={longWeekday.format(date)}>
          {shortWeekday.format(date)}
        </th>)}
      </tr></thead>
      <tbody>
        {monthWeeks(month).map((week, row) => <tr key={row}>
          {week.map((date, weekday) => {
            if (!date) return <td key={weekday} />;
            const id = dayId(date);
            return <td key={weekday}>
              <time dateTime={id} aria-current={id === today ? 'date' : undefined}>
                {date.getDate()}
              </time>
            </td>;
          })}
        </tr>)}
      </tbody>
    </table>
  </div>;
}
