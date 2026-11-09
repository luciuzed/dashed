import { readPreview, updatePreview } from './preview';
import type { Dashboard, Theme } from './types';

export const backend = {
  async dashboard(): Promise<Dashboard> {
    return readPreview();
  },

  async theme(theme: Theme) {
    updatePreview(data => { data.theme = theme; });
  },
};
