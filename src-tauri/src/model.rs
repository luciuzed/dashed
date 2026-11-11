use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fault {
    pub code: &'static str,
    pub message: String,
}

impl Fault {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

pub type Reply<T> = Result<T, Fault>;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetRect {
    pub widget_id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub z: u8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<WidgetImage>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct WidgetImage {
    pub name: String,
    pub source: String,
    pub cropped: bool,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Theme {
    System,
    Light,
    Dark,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: i64,
    pub title: String,
    pub done: bool,
}

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub text: String,
    pub name: Option<String>,
    pub dirty: bool,
    pub revision: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) document: Option<Document>,
}

impl Note {
    pub fn public(&self) -> Self {
        Self {
            document: None,
            ..self.clone()
        }
    }
}

#[derive(Clone, Deserialize, Serialize)]
pub(crate) struct Document {
    pub path: String,
    pub digest: [u8; 32],
    pub encoding: Encoding,
    pub newline: Newline,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
pub(crate) enum Encoding {
    Utf8,
    Utf8Bom,
    Utf16Le,
    Utf16Be,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
pub(crate) enum Newline {
    Lf,
    CrLf,
    Cr,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capabilities {
    pub autostart: bool,
    pub media: bool,
    pub stats: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Dashboard {
    pub theme: Theme,
    pub launch_on_startup: bool,
    pub tasks: Vec<Task>,
    pub layout: Vec<WidgetRect>,
    pub note: Note,
    pub capabilities: Capabilities,
}
