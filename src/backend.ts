import { readPreview, updatePreview } from './preview';
import { changeTask, type TaskChange } from './task-list';
import type { Dashboard, Task, Theme } from './types';

export const backend = {
  async dashboard(): Promise<Dashboard> {
    return readPreview();
  },

  async theme(theme: Theme) {
    updatePreview(data => { data.theme = theme; });
  },

  async task(change: TaskChange): Promise<Task[]> {
    return updatePreview(data => changeTask(data, change));
  },
};
