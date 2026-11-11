import { emptyNote } from './draft';
import type { Dashboard } from './types';

const storageKey = 'dashed.dashboard.preview.v1';

interface PreviewData extends Omit<Dashboard, 'capabilities' | 'launchOnStartup'> {
  nextId: number;
}

export function readPreview(): PreviewData {
  const stored = localStorage.getItem(storageKey);
  const defaults: PreviewData = { theme: 'dark', tasks: [], layout: [], nextId: 1, note: emptyNote() };
  if (!stored) return defaults;

  return { ...defaults, ...JSON.parse(stored) };
}

export function updatePreview<T>(change: (data: PreviewData) => T): T {
  const data = readPreview();
  const result = change(data);
  localStorage.setItem(storageKey, JSON.stringify(data));
  return result;
}
