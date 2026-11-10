import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { backend } from './backend';
import { CalendarPanel } from './calendar-panel';
import { Clock } from './clock';
import { FocusTimer } from './focus-timer';
import { Icon } from './icons';
import { Notepad } from './notepad';
import { Settings } from './settings';
import { Tasks } from './tasks';
import { describe, type Dashboard, type Theme } from './types';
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
  const [settings, setSettings] = useState(false);
  const [message, setMessage] = useState('');
  const color = useAppearance(theme);
  const alternate = color === 'dark' ? 'light' : 'dark';
  const switchLabel = `Switch to ${alternate} mode`;

  async function appearance(next: Theme) {
    try {
      await backend.theme(next);
      setTheme(next);
    } catch (error) {
      setMessage(describe(error).message);
    }
  }

  return <div class="shell">
    <header class="masthead">
      <div class="masthead-content">
        <Brand />
        <div class="header-actions">
          <button class="icon-button header-icon" aria-label={switchLabel} title={switchLabel}
            onClick={() => appearance(alternate)}>
            <Icon name={color === 'dark' ? 'sun' : 'moon'} size={19} />
          </button>
          <button class="icon-button header-icon" aria-label="Settings" title="Settings" onClick={() => setSettings(true)}>
            <Icon name="settings" size={19} />
          </button>
        </div>
      </div>
    </header>
    {message && <div class="workspace-alert" role="alert">
      <span>{message}</span>
      <button class="icon-button" aria-label="Dismiss message" onClick={() => setMessage('')}>
        <Icon name="close" />
      </button>
    </div>}
    <main class="board-frame" aria-label="Dashboard">
      <div class="board">
        <section class="widget widget-clock" data-widget="clock" aria-label="Clock">
          <div class="widget-body"><Clock /></div>
        </section>
        <section class="widget widget-tasks" data-widget="tasks" aria-label="Tasks">
          <div class="widget-header">
            <div class="widget-label">
              <Icon name="list" size={16} />
              <h2>Tasks</h2>
            </div>
          </div>
          <div class="widget-body"><Tasks initial={data.tasks} /></div>
        </section>
        <section class="widget widget-note" data-widget="note" aria-label="Notepad">
          <div class="widget-header">
            <div class="widget-label">
              <Icon name="file" size={16} />
              <h2>Notepad</h2>
            </div>
          </div>
          <div class="widget-body"><Notepad initial={data.note} /></div>
        </section>
        <section class="widget widget-calendar" data-widget="calendar" aria-label="Calendar">
          <div class="widget-header">
            <div class="widget-label">
              <Icon name="calendar" size={16} />
              <h2>Calendar</h2>
            </div>
          </div>
          <div class="widget-body"><CalendarPanel /></div>
        </section>
        <section class="widget widget-focus" data-widget="focus" aria-label="Focus timer">
          <div class="widget-header">
            <div class="widget-label">
              <Icon name="timer" size={16} />
              <h2>Focus timer</h2>
            </div>
          </div>
          <div class="widget-body"><FocusTimer /></div>
        </section>
      </div>
    </main>
    {settings && <Settings theme={theme} setTheme={appearance} close={() => setSettings(false)} />}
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
