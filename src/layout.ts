import type { BuiltInWidgetId, ImageWidgetId, WidgetId, WidgetImage, WidgetRect } from './types';

export const widgetNames: Record<BuiltInWidgetId, string> = {
  clock: 'Clock', tasks: 'Tasks', note: 'Notepad', calendar: 'Calendar',
  media: 'Now Playing', stats: 'System stats', focus: 'Focus timer',
};

const minimums: Record<BuiltInWidgetId, [number, number]> = {
  clock: [190, 155], tasks: [260, 200], note: [280, 215], calendar: [240, 240],
  media: [208, 160], stats: [208, 208], focus: [220, 200],
};

export const gap = 16;
export const maxImages = 16;
const imageMinimum = [84, 72] as const;

export function isImageWidget(id: WidgetId): id is ImageWidgetId {
  return id.startsWith('image-');
}

export function initialLayout(width: number, shown: BuiltInWidgetId[]): WidgetRect[] {
  const result: WidgetRect[] = [];
  const append = (id: BuiltInWidgetId, x: number, y: number, w: number, h: number) => {
    result.push({ widgetId: id, x, y, width: w, height: h, z: result.length + 1 });
  };

  if (width < 680) {
    const size = Math.max(280, Math.round(width));
    const phoneHeights: Record<BuiltInWidgetId, number> = {
      clock: 166, tasks: 304, note: 340, calendar: 330, media: 180, stats: 322, focus: 200,
    };
    let top = 0;
    for (const id of ['clock', 'focus', 'media', 'stats', 'tasks', 'note', 'calendar'] as const) {
      if (!shown.includes(id)) continue;
      append(id, 0, top, size, phoneHeights[id]);
      top += phoneHeights[id] + gap;
    }
    return result;
  }

  const hasCalendar = shown.includes('calendar');
  const rail = Math.round(Math.max(hasCalendar ? 240 : 220, Math.min(284, width * 0.235)));
  const columns = hasCalendar && width >= 900 ? 3 : 2;
  const main = width - (columns - 1) * (rail + gap);
  let y = 0;
  for (const [id, height] of [['clock', 166], ['media', 182], ['stats', 322]] as const) {
    if (!shown.includes(id)) continue;
    append(id, 0, y, rail, height);
    y += height + gap;
  }

  append('tasks', rail + gap, 0, main, 310);
  append('note', rail + gap, 310 + gap, main, 376);
  if (columns === 3) {
    const right = rail + main + gap * 2;
    const calendarHeight = shown.includes('focus') ? 486 : 702;
    append('calendar', right, 0, rail, calendarHeight);
    if (shown.includes('focus')) append('focus', right, calendarHeight + gap, rail, 200);
  } else if (hasCalendar) {
    append('calendar', 0, y, rail, 380);
    if (shown.includes('focus')) append('focus', rail + gap, 702, main, 200);
  }
  return result;
}

export function withAvailableWidgets(
  saved: WidgetRect[], width: number, available: BuiltInWidgetId[],
): WidgetRect[] {
  if (!saved.length) return initialLayout(width, available);
  let bottom = Math.max(0, ...saved.map(rect => rect.y + rect.height));
  const unseen = available.filter(id => !saved.some(rect => rect.widgetId === id));
  return [...saved, ...unseen.map((id, index) => {
    const [minWidth, minHeight] = minimums[id];
    const rect = {
      widgetId: id, x: 0, y: Math.min(12_000, bottom + gap),
      width: Math.max(minWidth, Math.min(440, width)), height: minHeight + 42,
      z: saved.length + index + 1,
    };
    bottom = rect.y + rect.height;
    return rect;
  })];
}

export function resetWidgetPositions(layout: WidgetRect[], width: number, available: BuiltInWidgetId[]) {
  const defaults = initialLayout(width, available);
  const images = layout.filter(rect => rect.image).sort((a, b) => a.z - b.z);
  return [...defaults, ...images.map((rect, index) => ({
    ...rect, z: defaults.length + index + 1,
  }))];
}

export type Edge = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const edges: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function placeImage(
  layout: WidgetRect[], boardWidth: number, widgetId: ImageWidgetId, image: WidgetImage,
  naturalWidth: number, naturalHeight: number,
): WidgetRect {
  const builtIns = layout.filter(rect => !isImageWidget(rect.widgetId));
  const typicalSize = (side: 'width' | 'height', fallback: number) => {
    const sizes = builtIns.map(rect => rect[side]).sort((a, b) => a - b);
    return sizes[Math.floor(sizes.length / 2)] ?? fallback;
  };
  const [minWidth, minHeight] = imageMinimum;
  const boxWidth = limit(typicalSize('width', 280), minWidth, Math.min(360, boardWidth));
  const boxHeight = limit(typicalSize('height', 224), minHeight, 300);
  const scale = Math.min(boxWidth / naturalWidth, boxHeight / naturalHeight);
  return {
    widgetId, image, x: 0,
    y: Math.min(12_000, Math.max(0, ...layout.map(rect => rect.y + rect.height + gap))),
    width: Math.max(minWidth, Math.round(naturalWidth * scale)),
    height: Math.max(minHeight, Math.round(naturalHeight * scale)),
    z: Math.max(0, ...layout.map(rect => rect.z)) + 1,
  };
}

export function moveRect(rect: WidgetRect, edge: Edge, dx: number, dy: number): WidgetRect {
  const id = rect.widgetId;
  const [minWidth, minHeight] = isImageWidget(id) ? imageMinimum : minimums[id];
  if (edge === 'move') {
    return { ...rect, x: limit(rect.x + dx, 0, 12_000), y: limit(rect.y + dy, 0, 12_000) };
  }

  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  const x = edge.includes('w') ? limit(rect.x + dx, Math.max(0, right - 4000), right - minWidth) : rect.x;
  const y = edge.includes('n') ? limit(rect.y + dy, Math.max(0, bottom - 4000), bottom - minHeight) : rect.y;
  const width = edge.includes('e') ? limit(rect.width + dx, minWidth, 4000) : right - x;
  const height = edge.includes('s') ? limit(rect.height + dy, minHeight, 4000) : bottom - y;
  const next = { ...rect, x: Math.min(12_000, x), y: Math.min(12_000, y), width, height };
  if (rect.image && !rect.image.cropped && (width !== rect.width || height !== rect.height)) {
    next.image = { ...rect.image, cropped: true };
  }
  return next;
}

export function toFront(layout: WidgetRect[], id: WidgetId): WidgetRect[] {
  const ordered = [...layout].sort((a, b) => a.z - b.z);
  const others = ordered.filter(rect => rect.widgetId !== id);
  const selected = ordered.find(rect => rect.widgetId === id);
  if (selected) others.push(selected);

  return layout.map(rect => ({ ...rect, z: others.indexOf(rect) + 1 }));
}
