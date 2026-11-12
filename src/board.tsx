import { CalendarPanel } from './calendar-panel';
import { Clock } from './clock';
import { FocusTimer } from './focus-timer';
import { Icon } from './icons';
import { edges, isImageWidget, widgetNames } from './layout';
import { NowPlaying } from './media';
import { Notepad } from './notepad';
import { SystemStats } from './stats';
import { Tasks } from './tasks';
import type { BuiltInWidgetId, Dashboard, WidgetRect } from './types';
import type { useLayoutEditor } from './use-layout-editor';

const widgetIcons = {
  tasks: 'list',
  note: 'file',
  calendar: 'calendar',
  focus: 'timer',
  media: 'music',
  stats: 'pulse',
} as const;

interface BoardProps {
  data: Dashboard;
  editor: ReturnType<typeof useLayoutEditor>;
}

function contents(id: BuiltInWidgetId, data: Dashboard) {
  switch (id) {
    case 'clock': return <Clock />;
    case 'tasks': return <Tasks initial={data.tasks} />;
    case 'note': return <Notepad initial={data.note} />;
    case 'calendar': return <CalendarPanel />;
    case 'media': return <NowPlaying />;
    case 'stats': return <SystemStats />;
    case 'focus': return <FocusTimer />;
  }
}

export function Board({ data, editor }: BoardProps) {
  function tile(rect: WidgetRect) {
    const id = rect.widgetId;
    const style = { left: rect.x, top: rect.y, width: rect.width, height: rect.height, zIndex: rect.z };
    const moveHandle = editor.editing && <button class="icon-button drag-handle" {...editor.handleProps(id, 'move')}>
      <Icon name="move" size={16} />
    </button>;
    const resizeHandles = editor.editing && edges.map(edge =>
      <button key={edge} class={`resize-handle handle-${edge}`} {...editor.handleProps(id, edge)} />);

    if (isImageWidget(id)) {
      const image = rect.image;
      if (!image) return null;

      return <section key={id} class="widget widget-image" data-widget={id} style={style} aria-label={image.name}>
        <img class={image.cropped ? 'is-cropped' : undefined} src={image.source} alt={image.name} draggable={false} />
        {editor.editing && <div class="image-actions">
          {moveHandle}
          <button class="icon-button" aria-label={`Remove ${image.name}`} title="Remove image" disabled={editor.busy}
            onClick={() => editor.removeImage(id)}>
            <Icon name="trash" size={16} />
          </button>
        </div>}
        {resizeHandles}
      </section>;
    }

    return <section key={id} class={`widget widget-${id}`} data-widget={id} aria-label={widgetNames[id]} style={style}>
      {id === 'clock' ? moveHandle : <div class="widget-header">
        <div class="widget-label">
          <Icon name={widgetIcons[id]} size={16} />
          <h2>{widgetNames[id]}</h2>
        </div>
        {moveHandle}
      </div>}
      <div class="widget-body" inert={editor.editing}>{contents(id, data)}</div>
      {resizeHandles}
    </section>;
  }

  return <main ref={editor.frame} class={editor.editing ? 'board-frame is-editing' : 'board-frame'} aria-label="Dashboard">
    {editor.width > 0 && <div class="board" style={editor.dim}>{editor.visible.map(tile)}</div>}
  </main>;
}
