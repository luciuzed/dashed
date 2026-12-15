export type BuiltInWidgetId = 'clock' | 'tasks' | 'note' | 'calendar' | 'media' | 'stats' | 'focus';
export type ImageWidgetId = `image-${string}`;
export type WidgetId = BuiltInWidgetId | ImageWidgetId;
export type Theme = 'system' | 'light' | 'dark';

export interface WidgetRect {
  widgetId: WidgetId;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  image?: WidgetImage;
}

export interface WidgetImage {
  name: string;
  source: string;
  cropped: boolean;
}

export interface Task {
  id: number;
  title: string;
  done: boolean;
}

export interface Note {
  text: string;
  name: string | null;
  dirty: boolean;
  revision: number;
}

export interface Capabilities {
  autostart: boolean;
  media: boolean;
  stats: boolean;
}

export interface Dashboard {
  theme: Theme;
  launchOnStartup: boolean;
  tasks: Task[];
  layout: WidgetRect[];
  note: Note;
  capabilities: Capabilities;
}

export type MediaAction = 'toggle' | 'previous' | 'next';

export interface Media {
  generation: number;
  title: string;
  artist: string;
  source: string;
  thumbnail: string | null;
  playing: boolean;
  actions: MediaAction[];
}

export interface Stats {
  cpu: number | null;
  ramUsed: number;
  ramTotal: number;
  gpus: { name: string; load: number | null }[];
}

export type DocumentAction = 'new' | 'open' | 'save' | 'saveAs';

export interface Fault {
  code: string;
  message: string;
}

export function describe(error: unknown): Fault {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return {
      message: String(error.message),
      code: 'code' in error ? String(error.code) : 'unexpected',
    };
  }
  return { code: 'unexpected', message: typeof error === 'string' ? error : 'Something went wrong. Try again.' };
}
