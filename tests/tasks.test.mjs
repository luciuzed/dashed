import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeTask } from '../src/task-list.ts';

function taskList() {
  return { tasks: [], nextId: 1 };
}

test('new tasks appear first with spaces trimmed', () => {
  const list = taskList();
  changeTask(list, { title: 'Groceries' });

  const tasks = changeTask(list, { title: '  Pack a bag  ' });

  assert.equal(tasks[0].title, 'Pack a bag');
  assert.equal(tasks[1].title, 'Groceries');
});

test('reopening a task keeps its ID and title', () => {
  const list = taskList();
  changeTask(list, { title: 'Read a book' });
  changeTask(list, { id: 1, done: true });

  const [task] = changeTask(list, { id: 1, done: false });

  assert.deepEqual(task, { id: 1, title: 'Read a book', done: false });
});

test('a deleted ID cannot change the next task', () => {
  const list = taskList();
  changeTask(list, { title: 'Groceries' });
  changeTask(list, { id: 1, remove: true });
  changeTask(list, { title: 'Laundry' });

  assert.throws(() => changeTask(list, { id: 1, done: true }), { code: 'missing_task' });
  assert.equal(list.tasks[0].done, false);
});

test('invalid titles leave the list empty', () => {
  const list = taskList();

  for (const title of ['  ', 'one\ntwo', 'one\0two', 'é'.repeat(501)]) {
    assert.throws(() => changeTask(list, { title }), { code: 'invalid_task' });
  }

  assert.equal(list.tasks.length, 0);
  assert.equal(list.nextId, 1);
});

test('renaming a completed task preserves its ID and status', () => {
  const list = taskList();
  changeTask(list, { title: 'Letter' });
  changeTask(list, { id: 1, done: true });

  const [task] = changeTask(list, { id: 1, title: ' Post the letter ' });

  assert.deepEqual(task, { id: 1, title: 'Post the letter', done: true });
});
