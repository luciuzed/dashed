import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { backend } from './backend';
import { prepareImage } from './image';
import { gap, isImageWidget, maxImages, moveRect, placeImage, resetWidgetPositions, toFront, widgetNames,
  withAvailableWidgets, type Edge } from './layout';
import { describe, type BuiltInWidgetId, type ImageWidgetId, type WidgetId, type WidgetRect } from './types';

const directions: Record<Edge, string> = {
  move: 'Move', n: 'Resize top edge of', s: 'Resize bottom edge of', e: 'Resize right edge of', w: 'Resize left edge of',
  ne: 'Resize top-right corner of', nw: 'Resize top-left corner of',
  se: 'Resize bottom-right corner of', sw: 'Resize bottom-left corner of',
};

type Pointer = JSX.TargetedPointerEvent<HTMLButtonElement>;
type Key = JSX.TargetedKeyboardEvent<HTMLButtonElement>;
interface Gesture {
  pointer: number;
  id: WidgetId;
  edge: Edge;
  rect: WidgetRect;
  startX: number;
  startY: number;
  scrollX: number;
  scrollY: number;
  x: number;
  y: number;
  frame?: number;
}

export function useLayoutEditor(
  initialLayout: WidgetRect[], available: BuiltInWidgetId[], setMessage: (message: string) => void,
) {
  const [saved, setSaved] = useState(initialLayout);
  const [draft, setDraft] = useState<WidgetRect[] | null>(null);
  const live = useRef<WidgetRect[]>([]);
  const [saving, setSaving] = useState(false);
  const [addingImage, setAddingImage] = useState(false);
  const [width, setWidth] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const imagePicker = useRef<HTMLInputElement>(null);
  const addImageButton = useRef<HTMLButtonElement>(null);
  const newImage = useRef<ImageWidgetId | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const arranged = draft ?? withAvailableWidgets(saved, width || 1000, available);
  const visible = arranged.filter(rect => isImageWidget(rect.widgetId) || available.includes(rect.widgetId));
  const editing = draft !== null;
  const busy = saving || addingImage;

  useEffect(() => {
    const id = newImage.current;
    if (!id) return;
    const tile = frame.current?.querySelector(`[data-widget="${id}"]`);
    tile?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    tile?.querySelector<HTMLButtonElement>('.drag-handle')?.focus({ preventScroll: true });
    newImage.current = null;
  }, [draft]);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function updateDraft(rects: WidgetRect[]) {
    live.current = rects;
    setDraft(rects);
  }

  function cancel() {
    if (gesture.current?.frame) cancelAnimationFrame(gesture.current.frame);
    gesture.current = null;
    setDraft(null);
    setMessage('');
  }

  async function commit(rects: WidgetRect[]) {
    setSaving(true);
    setMessage('');
    try {
      await backend.layout(rects);
      setSaved(rects);
      setDraft(null);
    } catch (error) {
      setMessage(describe(error).message);
    } finally {
      setSaving(false);
    }
  }

  async function addImage(event: JSX.TargetedEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.item(0);
    event.currentTarget.value = '';
    if (!file || !editing || busy || gesture.current) return;
    if (live.current.filter(rect => rect.image).length >= maxImages) {
      setMessage(`The dashboard can hold up to ${maxImages} images.`);
      return;
    }
    setAddingImage(true);
    setMessage('');
    try {
      const imported = await prepareImage(file);
      const id: ImageWidgetId = `image-${crypto.randomUUID()}`;
      const rect = placeImage(live.current, width, id, imported.image, imported.width, imported.height);
      newImage.current = id;
      updateDraft([...live.current, rect]);
    } catch (error) {
      setMessage(describe(error).message);
    } finally {
      setAddingImage(false);
    }
  }

  function removeImage(id: ImageWidgetId) {
    if (busy || gesture.current) return;
    updateDraft(toFront(live.current.filter(rect => rect.widgetId !== id), id));
    addImageButton.current?.focus();
  }

  function start(event: Pointer, id: WidgetId, edge: Edge) {
    if (event.button !== 0 || gesture.current || busy) return;
    event.preventDefault();
    const next = toFront(live.current, id);
    const rect = next.find(rect => rect.widgetId === id);
    const container = frame.current;
    if (!rect || !container) return;
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      pointer: event.pointerId, id, edge, rect,
      startX: event.clientX, startY: event.clientY,
      x: event.clientX, y: event.clientY, scrollX: container.scrollLeft, scrollY: container.scrollTop,
    };
    updateDraft(next);
  }

  function applyPointer(state: Gesture) {
    const container = frame.current;
    if (!container) return;
    const dx = state.x - state.startX + container.scrollLeft - state.scrollX;
    const dy = state.y - state.startY + container.scrollTop - state.scrollY;
    const rect = moveRect(state.rect, state.edge, dx, dy);
    updateDraft(live.current.map(current => current.widgetId === state.id ? rect : current));
  }

  function drag(event: Pointer) {
    const state = gesture.current;
    if (!state || state.pointer !== event.pointerId) return;
    state.x = event.clientX;
    state.y = event.clientY;
    if (state.frame) return;
    state.frame = requestAnimationFrame(() => {
      state.frame = undefined;
      if (gesture.current === state) applyPointer(state);
    });
  }

  function end(event: Pointer) {
    const state = gesture.current;
    if (!state || state.pointer !== event.pointerId) return;
    if (state.frame) cancelAnimationFrame(state.frame);
    if (event.type === 'pointerup') {
      state.x = event.clientX;
      state.y = event.clientY;
    }
    applyPointer(state);
    gesture.current = null;
  }

  function nudge(event: Key, id: WidgetId, edge: Edge) {
    if (busy || gesture.current) return;
    let dx = 0;
    let dy = 0;
    switch (event.key) {
      case 'ArrowLeft': dx = -1; break;
      case 'ArrowRight': dx = 1; break;
      case 'ArrowUp': dy = -1; break;
      case 'ArrowDown': dy = 1; break;
      default: return;
    }

    event.preventDefault();
    const ordered = toFront(live.current, id);
    updateDraft(ordered.map(rect => rect.widgetId === id ? moveRect(rect, edge, dx, dy) : rect));
  }

  function handleProps(id: WidgetId, edge: Edge) {
    return {
      'aria-label': `${directions[edge]} ${isImageWidget(id) ? 'image' : widgetNames[id]}`,
      onPointerDown: (event: Pointer) => start(event, id, edge),
      onPointerMove: drag, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
      onKeyDown: (event: Key) => nudge(event, id, edge),
    };
  }

  function reset() {
    if (window.confirm('Restore the default widget positions?')) {
      const resetLayout = resetWidgetPositions(arranged, width, available);
      if (editing) {
        updateDraft(resetLayout);
      } else {
        const hasImages = resetLayout.some(rect => rect.image);
        void commit(hasImages ? resetLayout : []);
      }
    }
  }

  const right = Math.max(0, ...visible.map(rect => rect.x + rect.width));
  const bottom = Math.max(0, ...visible.map(rect => rect.y + rect.height));
  const dim = { width: right > width ? right + gap : width, height: bottom + 24 };

  return {
    frame, imagePicker, addImageButton, visible, dim, width, editing, saving, addingImage, busy,
    begin: () => updateDraft(arranged),
    save: () => commit(live.current),
    cancel, reset, addImage, removeImage, handleProps,
  };
}
