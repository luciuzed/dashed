import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './icons';
import type { Theme } from './types';

interface SettingsProps {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  reset: () => void;
  close: () => void;
}

export function Settings({ theme, setTheme, reset, close }: SettingsProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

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
      <section class="settings-row">
        <div><h3>Arrangement</h3><p>Restore the default widget positions.</p></div>
        <button class="button secondary" onClick={reset}>Reset</button>
      </section>
    </div>
  </dialog>;
}
