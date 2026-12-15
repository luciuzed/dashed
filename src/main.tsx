import { render, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { backend } from './backend';
import { FocusTimer } from './focus-timer';
import { Icon } from './icons';
import { imageFileTypes } from './image';
import { edges, isImageWidget, widgetNames } from './layout';
import { Settings } from './settings';
import { describe, type BuiltInWidgetId, type Dashboard, type Theme } from './types';
import { useLayoutEditor } from './use-layout-editor';
import { CalendarPanel, Clock, Notepad, NowPlaying, SystemStats, Tasks } from './widgets';
import './style.css';

const widgetIcons = { tasks: 'list', note: 'file', calendar: 'calendar', media: 'music', stats: 'pulse', focus: 'timer' } as const;

function Brand() {
  return <h1 class="brand"><img src="/dashed.svg" alt="Dashed" width={36} height={36} /></h1>;
}

function Workspace({ data }: { data: Dashboard }) {
  const [theme, setTheme] = useState(data.theme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [settings, setSettings] = useState(false);
  const [message, setMessage] = useState('');
  const available: BuiltInWidgetId[] = ['clock', 'tasks', 'note'];
  if (data.capabilities.media) available.push('media');
  if (data.capabilities.stats) available.push('stats');
  available.push('calendar', 'focus');
  const editor = useLayoutEditor(data.layout, available, setMessage);

  useEffect(() => {
    const color = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(color.matches);
    color.addEventListener('change', update);
    return () => color.removeEventListener('change', update);
  }, []);
  const color = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  useEffect(() => { document.documentElement.dataset.theme = color; }, [color]);

  async function appearance(next: Theme) {
    try { await backend.theme(next); setTheme(next); }
    catch (error) { setMessage(describe(error).message); }
  }

  function contents(id: BuiltInWidgetId): ComponentChildren {
    switch (id) {
      case 'clock': return <Clock />;
      case 'tasks': return <Tasks initial={data.tasks} />;
      case 'note': return <Notepad initial={data.note} />;
      case 'media': return <NowPlaying />;
      case 'stats': return <SystemStats />;
      case 'focus': return <FocusTimer />;
      case 'calendar': return <CalendarPanel />;
    }
  }

  return <div class="shell" onKeyDown={event => {
    if (event.key === 'Escape' && editor.editing && !settings && !editor.busy) editor.cancel();
  }}>
    <header class="masthead">
      <div class="masthead-content">
        <Brand />
        <div class="header-actions">
          {editor.editing ? <button class="button primary" disabled={editor.busy} onClick={() => void editor.save()}>
            <Icon name="check" size={16} />
            {editor.saving ? 'Saving…' : 'Done'}
          </button> : <button class="icon-button header-icon" aria-label="Edit layout" title="Edit layout"
            onClick={editor.begin}><Icon name="move" size={19} /></button>}
          {editor.editing ? <button class="button quiet cancel-edit" onClick={editor.cancel} disabled={editor.busy}>Cancel</button> : <>
            <button class="icon-button header-icon" aria-label={`Switch to ${color === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${color === 'dark' ? 'light' : 'dark'} mode`}
              onClick={() => void appearance(color === 'dark' ? 'light' : 'dark')}>
              <Icon name={color === 'dark' ? 'sun' : 'moon'} size={19} />
            </button>
            <button class="icon-button header-icon" aria-label="Settings" title="Settings" onClick={() => setSettings(true)}>
              <Icon name="settings" size={19} />
            </button>
          </>}
        </div>
      </div>
    </header>
    {editor.editing && <div class="edit-hint"><span>Drag to move. Pull any border to resize.</span>
      <div class="edit-actions">
        <input ref={editor.imagePicker} type="file" accept={imageFileTypes} hidden onChange={editor.addImage} />
        <button ref={editor.addImageButton} class="button secondary" disabled={editor.busy} onClick={() => editor.imagePicker.current?.click()}>
          <Icon name="plus" size={16} />{editor.addingImage ? 'Adding image…' : 'Add image'}
        </button>
        <button class="button quiet" onClick={editor.reset} disabled={editor.busy}>Reset arrangement</button>
      </div>
    </div>}
    {message && <div class="workspace-alert" role="alert"><span>{message}</span>
      <button class="icon-button" aria-label="Dismiss message" onClick={() => setMessage('')}><Icon name="close" /></button>
    </div>}
    <main ref={editor.frame} class={editor.editing ? 'board-frame is-editing' : 'board-frame'} aria-label="Dashboard">
      {editor.width > 0 && <div class="board" style={editor.dim}>
        {editor.visible.map(rect => {
          const id = rect.widgetId;
          const moveHandle = editor.editing && <button class="icon-button drag-handle" {...editor.handleProps(id, 'move')}><Icon name="move" size={16} /></button>;
          const resizeHandles = editor.editing && edges.map(edge =>
            <button key={edge} class={`resize-handle handle-${edge}`} {...editor.handleProps(id, edge)} />);
          const style = { left: rect.x, top: rect.y, width: rect.width, height: rect.height, zIndex: rect.z };
          if (isImageWidget(id)) {
            const image = rect.image;
            if (!image) return null;
            return <section key={id} class="widget widget-image" data-widget={id} style={style} aria-label={image.name}>
              <img class={image.cropped ? 'is-cropped' : undefined} src={image.source} alt={image.name} draggable={false} />
              {editor.editing && <div class="image-actions">{moveHandle}
                <button class="icon-button" aria-label={`Remove ${image.name}`} title="Remove image" disabled={editor.busy}
                  onClick={() => editor.removeImage(id)}><Icon name="trash" size={16} /></button>
              </div>}
              {resizeHandles}
            </section>;
          }
          return <section key={id} class={`widget widget-${id}`} data-widget={id} aria-label={widgetNames[id]}
            style={style}>
            {id === 'clock' ? moveHandle : <div class="widget-header">
              <div class="widget-label">
                <Icon name={widgetIcons[id]} size={16} />
                <h2>{widgetNames[id]}</h2>
              </div>
              {moveHandle}
            </div>}
            <div class="widget-body" inert={editor.editing}>{contents(id)}</div>
            {resizeHandles}
          </section>;
        })}
      </div>}
    </main>
    {settings && <Settings data={data} theme={theme} setTheme={choice => void appearance(choice)}
      startup={async enabled => { await backend.autostart(enabled); data.launchOnStartup = enabled; }}
      close={() => setSettings(false)} reset={editor.reset} />}
  </div>;
}

function App() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');
  async function load() {
    setError('');
    try { setData(await backend.dashboard()); }
    catch (error) { setError(describe(error).message); }
  }
  useEffect(() => { void load(); }, []);
  if (data) return <Workspace data={data} />;
  return <div class="boot"><Brand />
    <p role={error ? 'alert' : 'status'}>{error || 'Opening dashboard…'}</p>
    {error && <button class="button secondary" onClick={() => void load()}>Try again</button>}
  </div>;
}

render(<App />, document.getElementById('app')!);
