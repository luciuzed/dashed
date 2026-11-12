import { useEffect, useState } from 'preact/hooks';
import { backend, native } from './backend';
import { Icon } from './icons';
import { describe, type Media, type MediaAction } from './types';

function MediaArtwork({ thumbnail }: { thumbnail?: string | null }) {
  const [failed, setFailed] = useState(false);
  return <div class="media-artwork">
    {thumbnail && !failed ? <img src={thumbnail} alt="" onError={() => setFailed(true)} /> :
      <Icon name="music" size={24} />}
  </div>;
}

export function NowPlaying() {
  const [media, setMedia] = useState<Media | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    let receivedUpdate = false;
    let dispose = () => {};
    async function subscribe() {
      const unlisten = await backend.onMedia(value => {
        if (!live) return;
        receivedUpdate = true;
        setMedia(value);
        setError('');
      });
      if (!live) {
        unlisten();
        return;
      }

      dispose = unlisten;
      const current = await backend.media();
      // A live event can arrive before the initial snapshot returns.
      if (live && !receivedUpdate) setMedia(current);
    }

    void subscribe().catch(error => {
      if (live && !receivedUpdate) setError(describe(error).message);
    });
    return () => {
      live = false;
      dispose();
    };
  }, []);

  async function transport(action: MediaAction) {
    if (!media || busy) return;
    setBusy(true);
    setError('');
    try {
      await backend.mediaAction(action, media.generation);
    } catch (fault) {
      setError(describe(fault).message);
    } finally {
      setBusy(false);
    }
  }

  return <div class="media-body">
    <div class="media-details">
      <div class="track">
        <div class="track-title" title={media?.title || undefined}>{media?.title || (media ? 'Untitled media' : 'Nothing playing')}</div>
        {media?.artist && <div class="track-source" title={media.artist}>{media.artist}</div>}
        {!media && <div class="track-source">{native ? 'Start playback in a media app' : 'Available in the Windows app'}</div>}
      </div>
      <MediaArtwork key={media?.thumbnail ?? ''} thumbnail={media?.thumbnail} />
    </div>
    <div class="transport">
      {([['previous', 'previous', 'Previous track'], ['toggle', media?.playing ? 'pause' : 'play', media?.playing ? 'Pause' : 'Play'],
        ['next', 'next', 'Next track']] as const).map(([action, icon, title]) =>
        <button class={action === 'toggle' ? 'icon-button transport-main' : 'icon-button'} key={action} aria-label={title}
          title={title} disabled={!media?.actions.includes(action) || busy} onClick={() => void transport(action)}>
          <Icon name={icon} size={17} />
        </button>)}
    </div>
    {error && <p class="widget-message" role="alert">{error}</p>}
  </div>;
}
