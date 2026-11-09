import { useState } from 'preact/hooks';
import { backend } from './backend';
import { Icon } from './icons';
import type { TaskChange } from './task-list';
import { describe, type Task } from './types';

export function Tasks({ initial }: { initial: Task[] }) {
  const [items, setItems] = useState(initial);
  const [text, setText] = useState('');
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

  function row(task: Task) {
    const action = task.done ? 'Reopen' : 'Complete';

    return <li class={task.done ? 'task-row is-done' : 'task-row'} key={task.id}>
      <input type="checkbox" class="task-checkbox" checked={task.done} disabled={busy}
        aria-label={`${action} ${task.title}`} onChange={() => change({ id: task.id, done: !task.done })} />
      <span class="task-title">{task.title}</span>
      <button class="icon-button task-action" title="Delete task" aria-label={`Delete ${task.title}`} disabled={busy}
        onClick={() => change({ id: task.id, remove: true })}>
        <Icon name="trash" size={15} />
      </button>
    </li>;
  }

  function taskList() {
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
    </form>
    {error && <p class="widget-message" role="alert">{error}</p>}
    <div class="task-list">{taskList()}</div>
  </div>;
}
