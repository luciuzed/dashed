import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Dashboard, DocumentAction, Media, MediaAction, Note, Stats, Task, Theme, WidgetRect } from './types';

export const native = isTauri();
const STORAGE = 'dashed.dashboard.preview.v1';
const emptyNote: Note = { text: '', name: null, dirty: false, revision: 0 };

interface PreviewData {
  theme: Theme;
  tasks: Task[];
  nextId: number;
  layout: WidgetRect[];
  note: Note;
}

function getPreview(): PreviewData {
  const data = localStorage.getItem(STORAGE);
  return data ? JSON.parse(data) : { theme: 'dark', tasks: [], nextId: 1, layout: [], note: emptyNote };
}

function updatePreview<T>(mutate: (data: PreviewData) => T): T {
  const data = getPreview();
  const result = mutate(data);
  localStorage.setItem(STORAGE, JSON.stringify(data));
  return result;
}

function openPreview(): Promise<File | null> {
  const input = document.createElement('input');
  input.type = 'file';
  return new Promise(resolve => {
    input.addEventListener('change', () => resolve(input.files?.item(0) ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

const tooLarge = { code: 'unsupported_text', message: 'Use plain text smaller than 2 MiB.' };
const limit = 2 * 1024 * 1024;

async function previewFile(action: DocumentAction, revision: number): Promise<Note | null> {
  const current = getPreview().note;
  if (current.revision !== revision) throw { code: 'document_conflict', message: 'The draft changed. Try again.' };
  if (action === 'open') {
    const file = await openPreview();
    if (!file) return null;
    if (file.size > limit * 2 + 2) throw tooLarge;
    const bytes = new Uint8Array(await file.arrayBuffer());
    let encoding = 'utf-8';
    if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
    if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';
    let contents: string;
    try { contents = new TextDecoder(encoding, { fatal: true }).decode(bytes); }
    catch { throw tooLarge; }
    if (contents.includes('\0')) throw tooLarge;
    return updatePreview(data => data.note = {
      text: contents.replace(/\r\n?/g, '\n'), name: file.name, dirty: false, revision: revision + 1,
    });
  }
  if (action === 'new') {
    return updatePreview(data => data.note = { ...emptyNote, revision: revision + 1 });
  }
  const name = (action === 'save' && current.name) || window.prompt('File name', current.name || 'Untitled.txt')?.trim();
  if (!name) return null;
  const url = URL.createObjectURL(new Blob([current.text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return updatePreview(data => data.note = { ...current, name, dirty: false, revision: revision + 1 });
}

export const backend = {
  async dashboard(): Promise<Dashboard> {
    if (native) return invoke('dashboard');
    const { theme, tasks, layout, note } = getPreview();
    return {
      theme, tasks, layout, note, launchOnStartup: false,
      capabilities: { autostart: false, stats: true, media: true },
    };
  },
  async theme(theme: Theme) {
    if (native) return invoke<void>('set_theme', { theme });
    updatePreview(data => { data.theme = theme; });
  },
  async layout(layout: WidgetRect[]) {
    if (native) return invoke<void>('save_layout', { layout });
    try { updatePreview(data => { data.layout = layout; }); }
    catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        throw new Error('Browser storage is full. Remove an image or try a smaller one.');
      }
      throw error;
    }
  },
  async task(change: { id?: number; title?: string; done?: boolean; remove?: boolean }): Promise<Task[]> {
    const args = { id: null, title: null, done: null, remove: false, ...change };
    if (native) return invoke('change_task', args);
    return updatePreview(data => {
      const title = change.title?.trim();
      if (change.title !== undefined && (!title || new TextEncoder().encode(title).length > 1000 || /[\n\r\0]/.test(title))) {
        throw { code: 'invalid_task', message: 'Enter one line of text up to 1,000 bytes.' };
      }
      if (change.remove) data.tasks = data.tasks.filter(task => task.id !== change.id);
      else if (change.id === undefined && title) data.tasks.unshift({ id: data.nextId++, title, done: false });
      else {
        const task = data.tasks.find(task => task.id === change.id);
        if (task) {
          if (title !== undefined) task.title = title;
          if (change.done !== undefined) task.done = change.done;
        }
      }
      return data.tasks;
    });
  },
  async draft(text: string, revision: number): Promise<Note> {
    if (native) return invoke('save_draft', { text, revision });
    if (new TextEncoder().encode(text).length > limit || text.includes('\0')) throw tooLarge;
    return updatePreview(data => {
      if (data.note.revision !== revision) throw { code: 'document_conflict', message: 'The draft changed. Try again.' };
      if (data.note.text !== text) data.note = { ...data.note, text, revision: revision + 1, dirty: true };
      return data.note;
    });
  },
  file(action: DocumentAction, revision: number, discard: boolean): Promise<Note | null> {
    return native ? invoke('document_action', { action, revision, discard }) : previewFile(action, revision);
  },
  autostart: (enabled: boolean) => invoke<void>('set_autostart', { enabled }),
  stats: () => native ? invoke<Stats>('stats_sample') : Promise.resolve(null),
  media: () => native ? invoke<Media | null>('media_get') : Promise.resolve(null),
  onMedia: (update: (media: Media | null) => void) => native
    ? listen<Media | null>('media-update', event => update(event.payload))
    : Promise.resolve(() => {}),
  mediaAction: (action: MediaAction, generation: number) => invoke<void>('media_action', { action, generation }),
};
