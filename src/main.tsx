import { render, type JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { backend } from './backend';
import { Board } from './board';
import { Icon } from './icons';
import { imageFileTypes } from './image';
import { Settings } from './settings';
import { describe, type BuiltInWidgetId, type Dashboard, type Theme } from './types';
import { useLayoutEditor } from './use-layout-editor';
import './style.css';

function Brand() {
  return <h1 class="brand"><img src="/dashed.svg" alt="Dashed" width={36} height={36} /></h1>;
}

function useAppearance(theme: Theme) {
  const [preference] = useState(() => window.matchMedia('(prefers-color-scheme: dark)'));
  const [systemDark, setSystemDark] = useState(preference.matches);
  const systemTheme = systemDark ? 'dark' : 'light';
  const color = theme === 'system' ? systemTheme : theme;

  useEffect(() => {
    function followSystem() {
      setSystemDark(preference.matches);
    }

    preference.addEventListener('change', followSystem);
    return () => preference.removeEventListener('change', followSystem);
  }, [preference]);

  useEffect(() => {
    document.documentElement.dataset.theme = color;
  }, [color]);

  return color;
}

function Workspace({ data }: { data: Dashboard }) {
  const [theme, setTheme] = useState(data.theme);
  const [launch, setLaunch] = useState(data.launchOnStartup);
  const [settings, setSettings] = useState(false);
  const [message, setMessage] = useState('');
  const available: BuiltInWidgetId[] = ['clock', 'tasks', 'note'];
  if (data.capabilities.media) available.push('media');
  if (data.capabilities.stats) available.push('stats');
  available.push('calendar', 'focus');
  const editor = useLayoutEditor(data.layout, available, setMessage);
  const color = useAppearance(theme);
  const alternate = color === 'dark' ? 'light' : 'dark';
  const switchLabel = `Switch to ${alternate} mode`;

  async function startup(enabled: boolean) {
    await backend.autostart(enabled);
    setLaunch(enabled);
  }

  async function appearance(next: Theme) {
    try {
      await backend.theme(next);
      setTheme(next);
    } catch (error) {
      setMessage(describe(error).message);
    }
  }

  function keyDown(event: JSX.TargetedKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && editor.editing && !settings && !editor.busy) editor.cancel();
  }

  function headerActions() {
    if (editor.editing) {
      return <>
        <button class="button primary" disabled={editor.busy} onClick={editor.save}>
          <Icon name="check" size={16} />
          {editor.saving ? 'Saving…' : 'Done'}
        </button>
        <button class="button quiet cancel-edit" onClick={editor.cancel} disabled={editor.busy}>Cancel</button>
      </>;
    }

    return <>
      <button class="icon-button header-icon" aria-label="Edit layout" title="Edit layout" onClick={editor.begin}>
        <Icon name="move" size={19} />
      </button>
      <button class="icon-button header-icon" aria-label={switchLabel} title={switchLabel} onClick={() => appearance(alternate)}>
        <Icon name={color === 'dark' ? 'sun' : 'moon'} size={19} />
      </button>
      <button class="icon-button header-icon" aria-label="Settings" title="Settings" onClick={() => setSettings(true)}>
        <Icon name="settings" size={19} />
      </button>
    </>;
  }

  return <div class="shell" onKeyDown={keyDown}>
    <header class="masthead">
      <div class="masthead-content">
        <Brand />
        <div class="header-actions">{headerActions()}</div>
      </div>
    </header>
    {editor.editing && <div class="edit-hint">
      <span>Drag to move. Pull any border to resize.</span>
      <div class="edit-actions">
        <input ref={editor.imagePicker} type="file" accept={imageFileTypes} hidden onChange={editor.addImage} />
        <button ref={editor.addImageButton} class="button secondary" disabled={editor.busy}
          onClick={() => editor.imagePicker.current?.click()}>
          <Icon name="plus" size={16} />
          {editor.addingImage ? 'Adding image…' : 'Add image'}
        </button>
        <button class="button quiet" onClick={editor.reset} disabled={editor.busy}>Reset arrangement</button>
      </div>
    </div>}
    {message && <div class="workspace-alert" role="alert">
      <span>{message}</span>
      <button class="icon-button" aria-label="Dismiss message" onClick={() => setMessage('')}>
        <Icon name="close" />
      </button>
    </div>}
    <Board data={data} editor={editor} />
    {settings && <Settings theme={theme} setTheme={appearance} reset={editor.reset}
      launch={data.capabilities.autostart ? launch : null} startup={startup} close={() => setSettings(false)} />}
  </div>;
}

function App() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      setData(await backend.dashboard());
    } catch (error) {
      setError(describe(error).message);
    }
  }

  useEffect(() => { void load(); }, []);

  if (data) return <Workspace data={data} />;
  return <div class="boot">
    <Brand />
    <p role={error ? 'alert' : 'status'}>{error || 'Opening dashboard…'}</p>
    {error && <button class="button secondary" onClick={load}>Try again</button>}
  </div>;
}

render(<App />, document.getElementById('app')!);
