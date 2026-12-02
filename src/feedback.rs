//! Player feedback & bug reports, stored as JSON Lines on disk.

use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr},
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use axum::{
    Json,
    body::Bytes,
    extract::{ConnectInfo, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tokio::io::AsyncWriteExt;

use crate::{AppState, games};

const MAX_BODY_BYTES: usize = 16 * 1024;
const MAX_MESSAGE_CHARS: usize = 2000;
const COOLDOWN: Duration = Duration::from_secs(15);

#[derive(Default)]
pub struct FeedbackStore {
    rate: Mutex<HashMap<IpAddr, Instant>>,
    write_lock: tokio::sync::Mutex<()>,
}

#[derive(Deserialize)]
struct FeedbackInput {
    kind: String,
    message: String,
    game: Option<String>,
    code: Option<String>,
    player: Option<String>,
    ua: Option<String>,
    viewport: Option<String>,
    errors: Option<Vec<String>>,
}

#[derive(Serialize)]
struct FeedbackEntry {
    ts: u64,
    kind: String,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    game: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    player: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    ua: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    viewport: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    errors: Vec<String>,
}

fn clip(s: &str, max_chars: usize) -> String {
    s.trim().chars().take(max_chars).collect()
}

fn clip_opt(s: Option<String>, max_chars: usize) -> Option<String> {
    s.map(|v| clip(&v, max_chars)).filter(|v| !v.is_empty())
}

fn check_rate(store: &FeedbackStore, ip: IpAddr) -> bool {
    let now = Instant::now();
    let mut map = store.rate.lock().unwrap();
    if map.len() > 1000 {
        map.retain(|_, t| now.duration_since(*t) < COOLDOWN);
    }
    if let Some(prev) = map.get(&ip) {
        if now.duration_since(*prev) < COOLDOWN {
            return false;
        }
    }
    map.insert(ip, now);
    true
}

/// POST /api/feedback — store a player bug report or feedback item as a JSON line.
pub async fn submit(
    State(st): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    body: Bytes,
) -> Response {
    if body.len() > MAX_BODY_BYTES {
        return (StatusCode::PAYLOAD_TOO_LARGE, "feedback payload too large\n").into_response();
    }
    let Ok(input) = serde_json::from_slice::<FeedbackInput>(&body) else {
        return (StatusCode::BAD_REQUEST, "invalid JSON\n").into_response();
    };
    let kind = match input.kind.trim().to_ascii_lowercase().as_str() {
        "bug" => "bug",
        "feedback" => "feedback",
        _ => return (StatusCode::BAD_REQUEST, "kind must be bug or feedback\n").into_response(),
    };
    let message = clip(&input.message, MAX_MESSAGE_CHARS);
    if message.is_empty() {
        return (StatusCode::BAD_REQUEST, "message cannot be empty\n").into_response();
    }
    if !check_rate(&st.feedback, addr.ip()) {
        return (
            StatusCode::TOO_MANY_REQUESTS,
            "please wait a few seconds before sending again\n",
        )
            .into_response();
    }

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let errors = input
        .errors
        .unwrap_or_default()
        .into_iter()
        .take(5)
        .map(|e| clip(&e, 300))
        .filter(|e| !e.is_empty())
        .collect();

    let entry = FeedbackEntry {
        ts,
        kind: kind.to_string(),
        message,
        game: clip_opt(input.game, 64),
        code: clip_opt(input.code, 8),
        player: clip_opt(input.player, 32),
        ua: clip_opt(input.ua, 300),
        viewport: clip_opt(input.viewport, 32),
        errors,
    };

    let Ok(mut line) = serde_json::to_string(&entry) else {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    };
    line.push('\n');

    let _guard = st.feedback.write_lock.lock().await;
    if let Some(parent) = st.cfg.feedback_file.parent() {
        if !parent.as_os_str().is_empty() {
            if let Err(e) = tokio::fs::create_dir_all(parent).await {
                tracing::error!("feedback mkdir failed: {e}");
                return StatusCode::INTERNAL_SERVER_ERROR.into_response();
            }
        }
    }
    let open = tokio::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&st.cfg.feedback_file)
        .await;
    let mut file = match open {
        Ok(f) => f,
        Err(e) => {
            tracing::error!("feedback open failed: {e}");
            return StatusCode::INTERNAL_SERVER_ERROR.into_response();
        }
    };
    if let Err(e) = file.write_all(line.as_bytes()).await {
        tracing::error!("feedback write failed: {e}");
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }

    (StatusCode::CREATED, Json(json!({ "ok": true }))).into_response()
}

/// GET /api/feedback — admin-only download of the feedback JSONL log.
pub async fn list(State(st): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    if !games::authorized(&st, &headers) {
        return (StatusCode::UNAUTHORIZED, "bad or missing admin token\n").into_response();
    }
    match tokio::fs::read(&st.cfg.feedback_file).await {
        Ok(bytes) => (
            [(header::CONTENT_TYPE, "application/x-ndjson; charset=utf-8")],
            bytes,
        )
            .into_response(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => (
            [(header::CONTENT_TYPE, "application/x-ndjson; charset=utf-8")],
            "",
        )
            .into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("{e}\n")).into_response(),
    }
}
