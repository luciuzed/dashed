import type { JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { backend } from './backend';
import { Icon } from './icons';
import type { TaskChange } from './task-list';
import { describe, type Task } from './types';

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

  async function change(command: TaskChange) {
    if (busy) return false;
    setBusy(true);
    setError('');

    try {
      setItems(await backend.task(command));
      return true;
    } catch (fault) {
      setError(describe(fault).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: SubmitEvent) {
    event.preventDefault();
    const submitted = text;
    if (submitted.trim() && await change({ title: submitted })) {
      setText(current => current === submitted ? '' : current);
    }
  }

  function beginEdit(task: Task) {
    setTitle(task.title);
    setEditing(task.id);
  }

  async function rename(event: SubmitEvent) {
    event.preventDefault();
    if (editing !== null && await change({ id: editing, title })) {
      setEditing(null);
    }
  }

  function closeSearch() {
    setSearchOpen(false);
    setQuery('');
    searchButton.current?.focus();
  }

  function toggleSearch() {
    if (searchOpen) closeSearch();
    else setSearchOpen(true);
  }

  function searchKey(event: JSX.TargetedKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSearch();
    }
  }

  function editForm() {
    return <form class="rename-task" onSubmit={rename}>
      <input aria-label="Task title" autoFocus value={title} maxlength={1000}
        onInput={event => setTitle(event.currentTarget.value)}
        onKeyDown={event => { if (event.key === 'Escape') setEditing(null); }} />
      <button class="icon-button" title="Save task title" aria-label="Save task title" disabled={busy || !title.trim()}>
        <Icon name="check" />
      </button>
      <button class="icon-button" type="button" title="Cancel edit" aria-label="Cancel task edit"
        onClick={() => setEditing(null)}>
        <Icon name="close" />
      </button>
    </form>;
  }

  function taskActions(task: Task) {
    return <>
      <span class="task-title">{task.title}</span>
      <button class="icon-button task-action" title="Rename task" aria-label={`Rename ${task.title}`} disabled={busy}
        onClick={() => beginEdit(task)}>
        <Icon name="edit" size={15} />
      </button>
      <button class="icon-button task-action" title="Delete task" aria-label={`Delete ${task.title}`} disabled={busy}
        onClick={() => change({ id: task.id, remove: true })}>
        <Icon name="trash" size={15} />
      </button>
    </>;
  }

  function row(task: Task) {
    const action = task.done ? 'Reopen' : 'Complete';

    return <li class={task.done ? 'task-row is-done' : 'task-row'} key={task.id}>
      <input type="checkbox" class="task-checkbox" checked={task.done} disabled={busy}
        aria-label={`${action} ${task.title}`} onChange={() => change({ id: task.id, done: !task.done })} />
      {editing === task.id ? editForm() : taskActions(task)}
    </li>;
  }

  function taskList() {
    const term = query.trim().toLocaleLowerCase();
    if (term) {
      const matches = [...open, ...completed].filter(task => task.title.toLocaleLowerCase().includes(term));
      if (!matches.length) return <p class="tasks-empty" role="status">No matching tasks</p>;

      return <ul class="plain-list">{matches.map(row)}</ul>;
    }

    const emptyMessage = completed.length ? 'All tasks complete' : 'No tasks yet';

    return <>
      {open.length > 0
        ? <ul class="plain-list">{open.map(row)}</ul>
        : <p class="tasks-empty">{emptyMessage}</p>}
      {completed.length > 0 && <details class="completed">
        <summary><Icon name="chevron" size={14} /> Completed <span class="numeric">{completed.length}</span></summary>
        <ul class="plain-list">{completed.map(row)}</ul>
      </details>}
    </>;
  }

  return <div class="tasks-body">
    <form class="task-input" onSubmit={add}>
      <input aria-label="New task" placeholder="Add a task…" maxlength={1000}
        value={text} onInput={event => setText(event.currentTarget.value)} />
      <button class="button primary add-task" disabled={busy || !text.trim()} aria-label="Add task" title="Add task">
        <Icon name="plus" size={17} />
      </button>
      <button ref={searchButton} class="icon-button secondary task-search-button" type="button" aria-label="Search tasks"
        title="Search tasks" aria-expanded={searchOpen} onClick={toggleSearch}>
        <Icon name="search" size={16} />
      </button>
    </form>
    {searchOpen && <div class="task-input">
      <input type="search" aria-label="Filter tasks by title" placeholder="Search all tasks…" autoFocus value={query}
        onInput={event => setQuery(event.currentTarget.value)} onKeyDown={searchKey} />
    </div>}
    {error && <p class="widget-message" role="alert">{error}</p>}
    <div class="task-list">{taskList()}</div>
  </div>;
}
