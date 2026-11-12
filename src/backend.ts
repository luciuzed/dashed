import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { editDraft } from './draft';
import { readPreview, updatePreview } from './preview';
import { previewFile } from './preview-files';
import { changeTask, type TaskChange } from './task-list';
import type { Dashboard, DocumentAction, Media, MediaAction, Note, Stats, Task, Theme, WidgetRect } from './types';

export const native = isTauri();

export const backend = {
  async dashboard(): Promise<Dashboard> {
    if (native) return invoke('dashboard');

    const { theme, tasks, layout, note } = readPreview();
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

    try {
      updatePreview(data => { data.layout = layout; });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        throw new Error('Browser storage is full. Remove an image or try a smaller one.');
      }
      throw error;
    }
  },

  async task(change: TaskChange): Promise<Task[]> {
    if (native) {
      const args = { id: null, title: null, done: null, remove: false, ...change };
      return invoke('change_task', args);
    }

    return updatePreview(data => changeTask(data, change));
  },

  async draft(text: string, revision: number): Promise<Note> {
    if (native) return invoke('save_draft', { text, revision });

    return updatePreview(data => {
      data.note = editDraft(data.note, text, revision);
      return data.note;
    });
  },

  file(action: DocumentAction, revision: number, discard: boolean): Promise<Note | null> {
    if (native) return invoke('document_action', { action, revision, discard });

    return previewFile(action, revision);
  },

  autostart(enabled: boolean) {
    return invoke<void>('set_autostart', { enabled });
  },

  async stats(): Promise<Stats | null> {
    if (!native) return null;
    return invoke('stats_sample');
  },

  async media(): Promise<Media | null> {
    if (!native) return null;
    return invoke('media_get');
  },

  async onMedia(update: (media: Media | null) => void) {
    if (!native) return () => {};
    return listen<Media | null>('media-update', event => update(event.payload));
  },

  mediaAction(action: MediaAction, generation: number) {
    return invoke<void>('media_action', { action, generation });
  },
};
