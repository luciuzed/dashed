import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';
import { describe, type Dashboard, type Theme } from './types';

export function Settings({ data, theme, setTheme, startup, close, reset }: {
  data: Dashboard;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  startup: (enabled: boolean) => Promise<void>;
  close: () => void;
  reset: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [launch, setLaunch] = useState(data.launchOnStartup);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function launchChange(enabled: boolean) {
    setBusy(true);
    setError('');
    try { await startup(enabled); setLaunch(enabled); }
    catch (fault) { setError(describe(fault).message); }
    finally { setBusy(false); }
  }

  return <dialog ref={dialog} class="settings" aria-labelledby="settings-title" onClose={close}>
    <div class="dialog-title">
      <h2 id="settings-title">Settings</h2>
      <button class="icon-button" aria-label="Close settings" title="Close settings" onClick={() => dialog.current?.close()}>
        <Icon name="close" />
      </button>
    </div>
    <div class="settings-body">
      <section class="settings-row">
        <div><h3>Appearance</h3><p>Choose a theme for this device.</p></div>
        <div class="segmented" aria-label="Appearance">
          {(['system', 'light', 'dark'] as const).map(item =>
            <button class="button" key={item} aria-pressed={theme === item} onClick={() => setTheme(item)}>
              {item[0].toUpperCase() + item.slice(1)}
            </button>)}
        </div>
      </section>
      {data.capabilities.autostart && <section class="settings-row">
        <label htmlFor="launch"><h3>Launch at sign-in</h3><p>Open Dashed when you sign in to Windows.</p></label>
        <input class="switch" id="launch" type="checkbox" role="switch" checked={launch} disabled={busy}
          onChange={event => void launchChange(event.currentTarget.checked)} />
      </section>}
      <section class="settings-row">
        <div><h3>Arrangement</h3><p>Restore the default widget positions.</p></div>
        <button class="button secondary" onClick={reset}>Reset</button>
      </section>
      {error && <p class="widget-message" role="alert">{error}</p>}
    </div>
  </dialog>;
}
