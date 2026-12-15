use crate::model::{Fault, Reply};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, mpsc},
    time::{Duration, Instant},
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
    Win32::{
        Graphics::Dxgi::{CreateDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE, IDXGIFactory1},
        System::{
            Performance::{
                PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY,
                PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData,
                PdhGetFormattedCounterArrayW, PdhOpenQueryW,
            },
            WinRT::{RO_INIT_MULTITHREADED, RoInitialize, RoUninitialize},
        },
    },
    core::{PCWSTR, w},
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
    let source = if source.to_ascii_lowercase().contains("spotify") {
        "Spotify".to_owned()
    } else {
        source
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or_default()
            .split('!')
            .next()
            .unwrap_or_default()
            .to_owned()
    };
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
    // Some players report a generic MIME type for artwork.
    let mime = match bytes.as_slice() {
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
    Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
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

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    cpu: Option<f32>,
    ram_used: u64,
    ram_total: u64,
    gpus: Vec<Gpu>,
}

#[derive(Serialize)]
struct Gpu {
    name: String,
    load: Option<f64>,
}

#[derive(Clone, Copy, Eq, Hash, PartialEq)]
struct AdapterId(u32, u32);

struct GpuQuery {
    query: PDH_HQUERY,
    counter: PDH_HCOUNTER,
}

// StatsSampler owns the PDH handles. Callers serialize access with a mutex.
unsafe impl Send for GpuQuery {}

impl Drop for GpuQuery {
    fn drop(&mut self) {
        unsafe { PdhCloseQuery(self.query) };
    }
}

impl GpuQuery {
    fn open() -> Option<Self> {
        let mut query = PDH_HQUERY::default();
        if unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut query) } != 0 {
            return None;
        }
        let mut result = Self {
            query,
            counter: PDH_HCOUNTER::default(),
        };
        let status = unsafe {
            PdhAddEnglishCounterW(
                query,
                w!(r"\GPU Engine(*)\Utilization Percentage"),
                0,
                &mut result.counter,
            )
        };
        (status == 0).then_some(result)
    }

    fn collect(&self) -> Option<HashMap<AdapterId, f64>> {
        if unsafe { PdhCollectQueryData(self.query) } != 0 {
            return None;
        }
        let (mut size, mut count) = (0, 0);
        unsafe {
            PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut size, &mut count, None)
        };
        if size == 0 || size > 16 * 1024 * 1024 {
            return None;
        }
        let mut words = vec![0u64; (size as usize).div_ceil(8)];
        let buffer = words.as_mut_ptr().cast::<PDH_FMT_COUNTERVALUE_ITEM_W>();
        let status = unsafe {
            PdhGetFormattedCounterArrayW(
                self.counter,
                PDH_FMT_DOUBLE,
                &mut size,
                &mut count,
                Some(buffer),
            )
        };
        if status != 0
            || count as usize > words.len() * 8 / size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>()
        {
            return None;
        }
        let items = unsafe { std::slice::from_raw_parts(buffer, count as usize) };
        let mut engines: HashMap<(AdapterId, u32, u32), f64> = HashMap::new();
        for item in items {
            if item.szName.is_null() || item.FmtValue.CStatus > 1 {
                continue;
            }
            let value = unsafe { item.FmtValue.Anonymous.doubleValue };
            if !value.is_finite() || value < 0.0 {
                continue;
            }
            if let Ok(name) = unsafe { item.szName.to_string() }
                && let Some(engine) = engine_key(&name)
            {
                *engines.entry(engine).or_default() += value;
            }
        }
        let mut adapters: HashMap<AdapterId, f64> = HashMap::new();
        for ((id, _, _), value) in engines {
            let entry = adapters.entry(id).or_default();
            *entry = entry.max(value.min(100.0));
        }
        Some(adapters)
    }
}

fn engine_key(name: &str) -> Option<(AdapterId, u32, u32)> {
    let (_, fields) = name.split_once("_luid_")?;
    let mut fields = fields.split('_');
    let high = u32::from_str_radix(fields.next()?.strip_prefix("0x")?, 16).ok()?;
    let low = u32::from_str_radix(fields.next()?.strip_prefix("0x")?, 16).ok()?;
    if fields.next()? != "phys" {
        return None;
    }
    let physical = fields.next()?.parse().ok()?;
    if fields.next()? != "eng" {
        return None;
    }
    let engine = fields.next()?.parse().ok()?;
    Some((AdapterId(high, low), physical, engine))
}

fn adapters() -> Vec<(AdapterId, String)> {
    let Ok(factory) = (unsafe { CreateDXGIFactory1::<IDXGIFactory1>() }) else {
        return vec![];
    };
    let mut result = Vec::new();
    for index in 0..32 {
        let Ok(adapter) = (unsafe { factory.EnumAdapters1(index) }) else {
            break;
        };
        let Ok(info) = (unsafe { adapter.GetDesc1() }) else {
            continue;
        };
        if info.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 != 0 {
            continue;
        }
        let end = info
            .Description
            .iter()
            .position(|&unit| unit == 0)
            .unwrap_or(info.Description.len());
        result.push((
            AdapterId(info.AdapterLuid.HighPart as u32, info.AdapterLuid.LowPart),
            String::from_utf16_lossy(&info.Description[..end])
                .trim()
                .to_owned(),
        ));
    }
    result
}

pub struct StatsSampler {
    system: sysinfo::System,
    adapters: Vec<(AdapterId, String)>,
    gpu: Option<GpuQuery>,
    last: Option<Instant>,
}

impl StatsSampler {
    pub fn new() -> Self {
        Self {
            system: sysinfo::System::new(),
            adapters: vec![],
            gpu: None,
            last: None,
        }
    }

    pub fn sample(&mut self) -> Stats {
        let warm_up = self
            .last
            .is_none_or(|last| last.elapsed() > Duration::from_secs(8));
        if warm_up {
            self.system = sysinfo::System::new();
            self.adapters = adapters();
            self.gpu = GpuQuery::open();
        }
        self.last = Some(Instant::now());
        self.system.refresh_cpu_usage();
        self.system.refresh_memory();
        let load = self.gpu.as_ref().and_then(GpuQuery::collect);
        let gpus = self
            .adapters
            .iter()
            .map(|(id, name)| Gpu {
                name: name.clone(),
                load: if warm_up {
                    None
                } else {
                    load.as_ref().and_then(|sample| sample.get(id).copied())
                },
            })
            .collect();
        Stats {
            cpu: (!warm_up).then(|| self.system.global_cpu_usage()),
            ram_used: self.system.used_memory(),
            ram_total: self.system.total_memory(),
            gpus,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_counter_instance_adapter_and_physical_engine() {
        let (id, physical, engine) =
            engine_key("pid_672_luid_0x00000000_0x0000d5c8_phys_0_eng_5_engtype_VideoDecode")
                .unwrap();
        assert!(id == AdapterId(0, 0xd5c8));
        assert_eq!((physical, engine), (0, 5));
        assert!(engine_key("no adapter").is_none());
    }
}
