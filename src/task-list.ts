import type { Task } from './types';

export type TaskChange =
  | { title: string }
  | { id: number; title: string }
  | { id: number; done: boolean }
  | { id: number; remove: true };

interface TaskList {
  tasks: Task[];
  nextId: number;
}

function taskTitle(input: string) {
  const title = input.trim();
  const bytes = new TextEncoder().encode(title).length;
  if (!title || bytes > 1000 || /[\r\n\0]/.test(title)) {
    throw { code: 'invalid_task', message: 'Enter one line of text up to 1,000 bytes.' };
  }
  return title;
}

export function changeTask(list: TaskList, change: TaskChange) {
  if (!('id' in change)) {
    const title = taskTitle(change.title);
    list.tasks.unshift({ id: list.nextId++, title, done: false });
    return list.tasks;
  }

  const task = list.tasks.find(item => item.id === change.id);
  if (!task) {
    throw { code: 'missing_task', message: 'This task no longer exists.' };
  }

  if ('remove' in change) {
    list.tasks = list.tasks.filter(item => item.id !== change.id);
  } else if ('title' in change) {
    task.title = taskTitle(change.title);
  } else {
    task.done = change.done;
  }
  return list.tasks;
}
