mod document;
mod model;
#[cfg(windows)]
mod platform;
mod store;

use model::{Capabilities, Dashboard, Fault, Note, Reply, Task, Theme, WidgetRect};
use store::Store;
use tauri::{AppHandle, Manager};
#[cfg(windows)]
use tauri_plugin_autostart::ManagerExt;

struct AppState {
    store: Result<Store, String>,
    #[cfg(windows)]
    stats: std::sync::Mutex<platform::StatsSampler>,
    #[cfg(windows)]
    media: platform::MediaService,
}

impl AppState {
    fn store(&self) -> Reply<&Store> {
        self.store
            .as_ref()
            .map_err(|message| Fault::new("database_open", message.clone()))
    }
}

async fn worker<T: Send + 'static>(
    app: AppHandle,
    action: impl FnOnce(&AppState, &AppHandle) -> Reply<T> + Send + 'static,
) -> Reply<T> {
    tauri::async_runtime::spawn_blocking(move || action(&app.state::<AppState>(), &app))
        .await
        .map_err(|_| Fault::new("worker", "Dashed could not complete that operation."))?
}

#[tauri::command]
async fn dashboard(app: AppHandle) -> Reply<Dashboard> {
    worker(app, |state, _app| {
        let store = state.store()?;
        #[cfg(windows)]
        let launch_on_startup = _app.autolaunch().is_enabled().unwrap_or(false);
        #[cfg(not(windows))]
        let launch_on_startup = false;
        Ok(Dashboard {
            theme: store.theme()?,
            launch_on_startup,
            tasks: store.tasks()?,
            layout: store.layout()?,
            note: store.note()?.public(),
            capabilities: Capabilities {
                autostart: cfg!(windows),
                media: cfg!(windows),
                stats: cfg!(windows),
            },
        })
    })
    .await
}

#[tauri::command]
async fn set_theme(app: AppHandle, theme: Theme) -> Reply<()> {
    worker(app, move |state, _| state.store()?.set("theme", &theme)).await
}

#[tauri::command]
async fn save_layout(app: AppHandle, layout: Vec<WidgetRect>) -> Reply<()> {
    worker(app, move |state, _| state.store()?.save_layout(layout)).await
}

#[tauri::command]
async fn change_task(
    app: AppHandle,
    id: Option<i64>,
    title: Option<String>,
    done: Option<bool>,
    remove: bool,
) -> Reply<Vec<Task>> {
    worker(app, move |state, _| {
        state.store()?.change_task(id, title, done, remove)
    })
    .await
}

#[tauri::command]
async fn save_draft(app: AppHandle, text: String, revision: u64) -> Reply<Note> {
    worker(app, move |state, _| {
        document::save_draft(state.store()?, text, revision)
    })
    .await
}

#[tauri::command]
async fn document_action(
    app: AppHandle,
    action: String,
    revision: u64,
    discard: bool,
) -> Reply<Option<Note>> {
    worker(app, move |state, app| {
        document::action(app, state.store()?, &action, revision, discard)
    })
    .await
}

#[cfg(windows)]
#[tauri::command]
async fn set_autostart(app: AppHandle, enabled: bool) -> Reply<()> {
    worker(app, move |state, app| {
        if enabled {
            app.autolaunch().enable()
        } else {
            app.autolaunch().disable()
        }
        .map_err(|_| Fault::new("startup", "Windows could not update the startup setting."))?;
        state.store()?.set("startup_initialized", &true)
    })
    .await
}

#[cfg(windows)]
#[tauri::command]
async fn stats_sample(app: AppHandle) -> Reply<platform::Stats> {
    worker(app, |state, _| {
        let mut stats = state
            .stats
            .lock()
            .map_err(|_| Fault::new("stats", "System stats are unavailable."))?;
        Ok(stats.sample())
    })
    .await
}

#[cfg(windows)]
#[tauri::command]
fn media_get(app: AppHandle) -> Option<platform::Media> {
    app.state::<AppState>().media.current()
}

#[cfg(windows)]
#[tauri::command]
async fn media_action(app: AppHandle, action: platform::MediaAction, generation: u64) -> Reply<()> {
    worker(app, move |state, _| state.media.action(action, generation)).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default();
    #[cfg(windows)]
    let app = app
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .app_name("Dashed")
                .args(["--startup"])
                .build(),
        );

    let app = app
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let store = (|| {
                let folder = app
                    .path()
                    .app_local_data_dir()
                    .map_err(|error| error.to_string())?;
                #[cfg(debug_assertions)]
                let folder = std::env::var_os("DASHED_DEV_DATA_DIR")
                    .map(std::path::PathBuf::from)
                    .unwrap_or(folder);
                std::fs::create_dir_all(&folder).map_err(|_| {
                    format!("Could not create the data folder at {}.", folder.display())
                })?;
                Store::open(&folder.join("dashed.sqlite3")).map_err(|error| error.message)
            })();
            #[cfg(all(windows, not(debug_assertions)))]
            if let Ok(store) = &store
                && store
                    .get::<bool>("startup_initialized")
                    .is_ok_and(|setting| setting.is_none())
                && app.autolaunch().enable().is_ok()
            {
                let _ = store.set("startup_initialized", &true);
            }
            app.manage(AppState {
                store,
                #[cfg(windows)]
                stats: std::sync::Mutex::new(platform::StatsSampler::new()),
                #[cfg(windows)]
                media: platform::MediaService::start(app.handle().clone()),
            });
            Ok(())
        });

    #[cfg(windows)]
    let app = app.invoke_handler(tauri::generate_handler![
        dashboard,
        set_theme,
        save_layout,
        change_task,
        save_draft,
        document_action,
        set_autostart,
        stats_sample,
        media_get,
        media_action
    ]);

    #[cfg(not(windows))]
    let app = app.invoke_handler(tauri::generate_handler![
        dashboard,
        set_theme,
        save_layout,
        change_task,
        save_draft,
        document_action,
    ]);

    app.run(tauri::generate_context!())
        .expect("could not initialize Dashed");
}
