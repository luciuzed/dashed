import type { Dashboard } from './types';

const storageKey = 'dashed.dashboard.preview.v1';

export function readPreview(): Dashboard {
  const stored = localStorage.getItem(storageKey);
  const defaults: Dashboard = { theme: 'dark' };
  if (!stored) return defaults;

  return { ...defaults, ...JSON.parse(stored) };
}

export function updatePreview<T>(change: (data: Dashboard) => T): T {
  const data = readPreview();
  const result = change(data);
  localStorage.setItem(storageKey, JSON.stringify(data));
  return result;
}
