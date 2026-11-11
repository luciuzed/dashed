import { editDraft } from './draft';
import { readPreview, updatePreview } from './preview';
import { previewFile } from './preview-files';
import { changeTask, type TaskChange } from './task-list';
import type { Dashboard, DocumentAction, Note, Task, Theme, WidgetRect } from './types';

export const backend = {
  async dashboard(): Promise<Dashboard> {
    return readPreview();
  },

  async theme(theme: Theme) {
    updatePreview(data => { data.theme = theme; });
  },

  async layout(layout: WidgetRect[]) {
    updatePreview(data => { data.layout = layout; });
  },

  async task(change: TaskChange): Promise<Task[]> {
    return updatePreview(data => changeTask(data, change));
  },

  async draft(text: string, revision: number): Promise<Note> {
    return updatePreview(data => {
      data.note = editDraft(data.note, text, revision);
      return data.note;
    });
  },

  file(action: DocumentAction, revision: number): Promise<Note | null> {
    return previewFile(action, revision);
  },
};
