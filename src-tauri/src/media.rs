use crate::model::{Fault, Reply};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use std::{
    sync::{Arc, Mutex, mpsc},
    time::Duration,
};
use tauri::{AppHandle, Emitter};
use windows::{
    Foundation::TypedEventHandler,
    Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as SessionManager,
        GlobalSystemMediaTransportControlsSessionMediaProperties as MediaProperties,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Playback,
    },
    Storage::Streams::DataReader,
    Win32::System::WinRT::{RO_INIT_MULTITHREADED, RoInitialize, RoUninitialize},
};

#[derive(Clone, Copy, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum MediaAction {
    Toggle,
    Previous,
    Next,
}

#[derive(Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Media {
    generation: u64,
    title: String,
    artist: String,
    source: String,
    thumbnail: Option<String>,
    playing: bool,
    actions: Vec<MediaAction>,
}

enum MediaMessage {
    Update,
    PropertiesChanged(u64),
    Action(MediaAction, u64, mpsc::SyncSender<Reply<()>>),
}

pub struct MediaService {
    sender: mpsc::Sender<MediaMessage>,
    latest: Arc<Mutex<Option<Media>>>,
}

impl MediaService {
    pub fn start(app: AppHandle) -> Self {
        let (sender, receiver) = mpsc::channel();
        let latest = Arc::new(Mutex::new(None));
        let shared = Arc::clone(&latest);
        let updater = sender.clone();
        std::thread::spawn(move || {
            if unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_ok() {
                media_loop(&app, updater, receiver, shared);
                unsafe { RoUninitialize() };
            }
        });
        Self { sender, latest }
    }

    pub fn current(&self) -> Option<Media> {
        self.latest.lock().ok().and_then(|latest| latest.clone())
    }

    pub fn action(&self, action: MediaAction, generation: u64) -> Reply<()> {
        let unavailable = || Fault::new("media_unavailable", "The media session is unavailable.");
        let (send, receive) = mpsc::sync_channel(1);
        self.sender
            .send(MediaMessage::Action(action, generation, send))
            .map_err(|_| unavailable())?;
        receive
            .recv_timeout(Duration::from_secs(2))
            .map_err(|_| unavailable())?
    }
}

struct Active {
    session: Session,
    generation: u64,
    properties_subscription: Option<i64>,
    playback_subscription: Option<i64>,
}

impl Active {
    fn new(session: Session, generation: u64, sender: &mpsc::Sender<MediaMessage>) -> Self {
        let properties = sender.clone();
        let playback = sender.clone();
        let properties_subscription = session
            .MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
                let _ = properties.send(MediaMessage::PropertiesChanged(generation));
                Ok(())
            }))
            .ok();
        let playback_subscription = session
            .PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
                let _ = playback.send(MediaMessage::Update);
                Ok(())
            }))
            .ok();
        Self {
            session,
            generation,
            properties_subscription,
            playback_subscription,
        }
    }
}

impl Drop for Active {
    fn drop(&mut self) {
        if let Some(token) = self.properties_subscription {
            let _ = self.session.RemoveMediaPropertiesChanged(token);
        }
        if let Some(token) = self.playback_subscription {
            let _ = self.session.RemovePlaybackInfoChanged(token);
        }
    }
}

fn media_loop(
    app: &AppHandle,
    sender: mpsc::Sender<MediaMessage>,
    receiver: mpsc::Receiver<MediaMessage>,
    latest: Arc<Mutex<Option<Media>>>,
) {
    let Ok(manager) = SessionManager::RequestAsync().and_then(|request| request.join()) else {
        return;
    };
    let changed = sender.clone();
    let subscription = manager
        .CurrentSessionChanged(&TypedEventHandler::new(move |_, _| {
            let _ = changed.send(MediaMessage::Update);
            Ok(())
        }))
        .ok();
    let mut active: Option<Active> = None;
    let mut view: Option<Media> = None;
    let mut generation = 0;
    let mut message = MediaMessage::Update;
    loop {
        let current = manager.GetCurrentSession().ok();
        let session_changed = current.as_ref() != active.as_ref().map(|active| &active.session);
        if session_changed {
            generation += 1;
            active = current.map(|session| Active::new(session, generation, &sender));
        }
        if let MediaMessage::Action(action, expected, reply) = &message {
            let result = match active
                .as_ref()
                .filter(|active| active.generation == *expected)
            {
                Some(active) => transport(&active.session, *action),
                None => Err(Fault::new(
                    "media_changed",
                    "The active player changed. Try the current controls.",
                )),
            };
            let _ = reply.send(result);
        }
        if session_changed
            || matches!(message, MediaMessage::PropertiesChanged(expected) if expected == generation)
        {
            view = active.as_ref().map(media_snapshot);
        } else if let (Some(active), Some(view)) = (&active, &mut view) {
            let (playing, _, actions) = controls(&active.session);
            view.playing = playing;
            view.actions = actions;
        }
        if let Ok(mut latest) = latest.lock()
            && *latest != view
        {
            latest.clone_from(&view);
            drop(latest);
            let _ = app.emit("media-update", &view);
        }
        message = match receiver.recv() {
            Ok(message) => message,
            Err(_) => break,
        };
    }
    if let Some(token) = subscription {
        let _ = manager.RemoveCurrentSessionChanged(token);
    }
}

fn controls(session: &Session) -> (bool, bool, Vec<MediaAction>) {
    let Ok(info) = session.GetPlaybackInfo() else {
        return (false, false, vec![]);
    };
    let playing = info
        .PlaybackStatus()
        .is_ok_and(|status| status == Playback::Playing);
    let Ok(controls) = info.Controls() else {
        return (playing, false, vec![]);
    };
    let toggle = controls.IsPlayPauseToggleEnabled().unwrap_or(false);
    let can_play_or_pause = if playing {
        controls.IsPauseEnabled()
    } else {
        controls.IsPlayEnabled()
    };
    let mut actions = Vec::new();
    if toggle || can_play_or_pause.unwrap_or(false) {
        actions.push(MediaAction::Toggle);
    }
    if controls.IsPreviousEnabled().unwrap_or(false) {
        actions.push(MediaAction::Previous);
    }
    if controls.IsNextEnabled().unwrap_or(false) {
        actions.push(MediaAction::Next);
    }
    (playing, toggle, actions)
}

fn media_snapshot(active: &Active) -> Media {
    let session = &active.session;
    let (playing, _, actions) = controls(session);
    let properties = session
        .TryGetMediaPropertiesAsync()
        .and_then(|request| request.join())
        .ok();
    let source = session
        .SourceAppUserModelId()
        .ok()
        .map(|id| id.to_string_lossy())
        .unwrap_or_default();
    let source = player_name(&source);
    Media {
        generation: active.generation,
        title: properties
            .as_ref()
            .and_then(|p| p.Title().ok())
            .map(|s| s.to_string_lossy())
            .unwrap_or_default(),
        artist: properties
            .as_ref()
            .and_then(|p| p.Artist().ok())
            .map(|s| s.to_string_lossy())
            .unwrap_or_default(),
        source,
        thumbnail: properties.as_ref().and_then(media_thumbnail),
        playing,
        actions,
    }
}

fn player_name(source: &str) -> String {
    if source.to_ascii_lowercase().contains("spotify") {
        return "Spotify".to_owned();
    }
    let filename = source.rsplit(['\\', '/']).next().unwrap_or_default();
    filename.split('!').next().unwrap_or_default().to_owned()
}

fn media_thumbnail(properties: &MediaProperties) -> Option<String> {
    const MAX_SIZE: u64 = 2 * 1024 * 1024;
    let stream = properties
        .Thumbnail()
        .ok()?
        .OpenReadAsync()
        .ok()?
        .join()
        .ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > MAX_SIZE {
        return None;
    }
    let input = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input).ok()?;
    if reader.LoadAsync(size as u32).ok()?.join().ok()? != size as u32 {
        return None;
    }
    let mut bytes = vec![0; size as usize];
    reader.ReadBytes(&mut bytes).ok()?;
    let mime = artwork_type(&bytes)?;
    Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

// Some players report a generic MIME type for artwork.
fn artwork_type(bytes: &[u8]) -> Option<&'static str> {
    let mime = match bytes {
        [0xff, 0xd8, 0xff, ..] => "image/jpeg",
        [0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, ..] => "image/png",
        [b'G', b'I', b'F', b'8', b'7' | b'9', b'a', ..] => "image/gif",
        [
            b'R',
            b'I',
            b'F',
            b'F',
            _,
            _,
            _,
            _,
            b'W',
            b'E',
            b'B',
            b'P',
            ..,
        ] => "image/webp",
        [b'B', b'M', ..] => "image/bmp",
        _ => return None,
    };
    Some(mime)
}

fn transport(session: &Session, action: MediaAction) -> Reply<()> {
    let (playing, can_toggle, actions) = controls(session);
    if !actions.contains(&action) {
        return Err(Fault::new(
            "media_unavailable",
            "This player does not support that control.",
        ));
    }
    let operation = match action {
        MediaAction::Toggle if can_toggle => session.TryTogglePlayPauseAsync(),
        MediaAction::Toggle if playing => session.TryPauseAsync(),
        MediaAction::Toggle => session.TryPlayAsync(),
        MediaAction::Previous => session.TrySkipPreviousAsync(),
        MediaAction::Next => session.TrySkipNextAsync(),
    };
    if operation
        .and_then(|request| request.join())
        .unwrap_or(false)
    {
        Ok(())
    } else {
        Err(Fault::new(
            "media_unavailable",
            "The player did not accept that action.",
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn player_names_do_not_include_the_directory_or_application_suffix() {
        assert_eq!(player_name(r"C:\Music\Player.exe!App"), "Player.exe");
        assert_eq!(player_name("SpotifyAB.SpotifyMusic!App"), "Spotify");
    }

    #[test]
    fn artwork_uses_the_bytes_instead_of_the_reported_file_type() {
        assert_eq!(artwork_type(b"RIFF1234WEBP"), Some("image/webp"));
        assert_eq!(artwork_type(&[0xff, 0xd8, 0xff]), Some("image/jpeg"));
        assert_eq!(artwork_type(b"Not an image"), None);
    }
}
