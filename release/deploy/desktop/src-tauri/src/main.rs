#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod download_history;
mod download_location;

use download_history::{CompletedDownload, FileStatus};
use futures_util::StreamExt;
use keyring::Entry;
use reqwest::header::{CONTENT_LENGTH, CONTENT_RANGE, ETAG, IF_RANGE, LAST_MODIFIED, RANGE};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_updater::UpdaterExt;
use tokio::io::AsyncWriteExt;
use tokio::sync::watch;
use url::Url;

const VERSION: &str = env!("CARGO_PKG_VERSION");
const BRIDGE: &str = include_str!("bridge.js");
const DEFAULT_SERVER: &str = include_str!("../local-pages/server-default.txt");

#[derive(Clone)]
struct DesktopState {
    product_name: String,
    settings_path: PathBuf,
    downloads: Arc<Mutex<HashMap<String, DownloadRecord>>>,
    history_lock: Arc<Mutex<()>>,
    client: reqwest::Client,
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Settings {
    server_url: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadView {
    request_id: String,
    file_name: String,
    loaded: u64,
    total: u64,
    state: String,
    message: String,
}

struct DownloadRecord {
    view: DownloadView,
    endpoint: String,
    material_id: Option<u64>,
    token: String,
    account_id: u64,
    student: bool,
    target_path: PathBuf,
    temporary_path: PathBuf,
    server_url: String,
    validator: String,
    control: watch::Sender<Option<String>>,
}

#[derive(Deserialize)]
struct DownloadAccount {
    id: u64,
    role: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct SavedCredential {
    username: String,
    password: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CredentialResult {
    available: bool,
    status: &'static str,
    credentials: Option<RememberedAccount>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateInfo {
    available: bool,
    version: Option<String>,
    notes: Option<String>,
}

fn read_settings(path: &Path) -> Settings {
    fs::read(path)
        .ok()
        .and_then(|contents| serde_json::from_slice::<Settings>(&contents).ok())
        .and_then(|settings| normalize_server_url(&settings.server_url).ok())
        .map(|server_url| Settings {
            server_url: if matches!(server_url.as_str(), "http://nas.local:34567" | "http://nas.local:12345") {
                DEFAULT_SERVER.trim().into()
            } else {
                server_url
            },
        })
        .unwrap_or_else(|| Settings { server_url: DEFAULT_SERVER.trim().into() })
}

fn write_settings(path: &Path, settings: &Settings) -> Result<(), String> {
    let parent = path.parent().ok_or("设置目录无效")?;
    fs::create_dir_all(parent).map_err(|_| "无法创建设置目录")?;
    let bytes = serde_json::to_vec_pretty(settings).map_err(|_| "无法保存设置")?;
    fs::write(path, bytes).map_err(|_| "无法保存设置".to_owned())
}

fn normalize_server_url(input: &str) -> Result<String, String> {
    let mut input = input.trim().to_owned();
    if input.is_empty() {
        return Err("请输入服务器地址".into());
    }
    if !input.contains("://") {
        input = format!("http://{input}");
    }
    let url = Url::parse(&input).map_err(|_| "服务器地址格式无效")?;
    if url.scheme() != "http" {
        return Err("服务器地址仅支持 HTTP".into());
    }
    if !url.username().is_empty() || url.password().is_some() || url.host().is_none() {
        return Err("服务器地址中不能包含账号或密码".into());
    }
    if url.path() != "/" || url.query().is_some() || url.fragment().is_some() {
        return Err("请输入服务器根地址，不含路径、查询参数或片段".into());
    }
    let mut normalized = url.to_string();
    while normalized.ends_with('/') {
        normalized.pop();
    }
    Ok(normalized)
}

fn origin(value: &str) -> Result<String, String> {
    let url = Url::parse(value).map_err(|_| "地址无效")?;
    let host = url.host_str().ok_or("地址无效")?;
    Ok(format!(
        "{}://{}:{}",
        url.scheme(),
        host,
        url.port_or_known_default().unwrap_or(0)
    ))
}

fn require_window(window: &WebviewWindow, state: &DesktopState) -> Result<(), String> {
    if window.label() != "main" {
        return Err("当前窗口不能访问桌面端功能".into());
    }
    let configured = read_settings(&state.settings_path).server_url;
    if configured.is_empty() {
        return Err("尚未设置服务器地址".into());
    }
    let current = window.url().map_err(|_| "无法读取当前页面")?;
    let current_origin = format!(
        "{}://{}:{}",
        current.scheme(),
        current.host_str().ok_or("当前页面地址无效")?,
        current.port_or_known_default().unwrap_or(0)
    );
    if current_origin != origin(&configured)? {
        return Err("当前页面不能访问桌面端功能".into());
    }
    Ok(())
}

fn safe_file_name(value: &str) -> String {
    let cleaned: String = value
        .chars()
        .map(|character| {
            if matches!(
                character,
                '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'
            ) || character.is_control()
            {
                '_'
            } else {
                character
            }
        })
        .collect();
    let cleaned = cleaned.trim().trim_end_matches(['.', ' ']);
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        "学习资料".into()
    } else {
        cleaned.to_owned()
    }
}

fn allowed_download_endpoint(endpoint: &str, role: &str) -> bool {
    let Ok(url) = Url::parse(&format!("http://download.local{endpoint}")) else {
        return false;
    };
    if url.host_str() != Some("download.local") {
        return false;
    }
    let path = url.path();
    if url.query().is_none()
        && path.strip_prefix("/api/materials/").is_some_and(|rest| {
            rest.strip_suffix("/file")
                .is_some_and(|id| !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit()))
        })
    {
        return true;
    }
    role == "teacher"
        && (path
            .strip_prefix("/api/submissions/")
            .is_some_and(|rest| valid_teacher_download_path(rest, url.query()))
            || path
                .strip_prefix("/api/group-submissions/")
                .is_some_and(|rest| valid_teacher_download_path(rest, url.query()))
            || (url.query().is_none() && path.strip_prefix("/api/assignments/")
                .and_then(|rest| rest.strip_suffix("/excellent-list"))
                .is_some_and(|id| !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit())))
            || (url.query().map_or(true, |q| q.strip_prefix("ids=").is_some_and(|ids| {
                ids.split(',').all(|id| !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit()))
            }))
                && path.strip_prefix("/api/assignments/").is_some_and(|rest| {
                    rest.strip_suffix("/package")
                        .is_some_and(|id| !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit()))
                }))
            || (matches!(url.query(), None | Some("detail=1"))
                && path.strip_prefix("/api/courses/").is_some_and(|rest| {
                    rest.strip_suffix("/summary/export")
                        .is_some_and(|id| !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit()))
                })))
}

fn valid_teacher_download_path(rest: &str, query: Option<&str>) -> bool {
    let Some((id, action)) = rest.split_once('/') else {
        return false;
    };
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    (action == "package" && query.is_none())
        || (action == "file"
            && match query {
                None => true,
                Some(value) => value
                    .strip_prefix("history_id=")
                    .is_some_and(|id| !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit())),
            })
        || action.strip_prefix("receipts/").is_some_and(|tail| {
            if query.is_some() {
                return false;
            }
            let Some((receipt, file)) = tail.split_once('/') else {
                return false;
            };
            file == "file"
                && !receipt.is_empty()
                && receipt
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
        })
}

fn update_record(app: &AppHandle, state: &DesktopState, id: &str, status: &str, message: &str) {
    let view = {
        let Ok(mut records) = state.downloads.lock() else {
            return;
        };
        let Some(record) = records.get_mut(id) else {
            return;
        };
        record.view.state = status.into();
        record.view.message = message.into();
        record.view.clone()
    };
    let _ = app.emit("download:progress", view);
}

fn start_transfer(app: AppHandle, state: DesktopState, id: String, resume: bool) {
    let snapshot = {
        let Ok(mut records) = state.downloads.lock() else {
            return;
        };
        let Some(record) = records.get_mut(&id) else {
            return;
        };
        let (control, receiver) = watch::channel(None);
        record.control = control;
        let snapshot = (
            record.endpoint.clone(),
            record.material_id,
            record.student,
            record.account_id,
            record.token.clone(),
            record.target_path.clone(),
            record.temporary_path.clone(),
            record.server_url.clone(),
            record.validator.clone(),
            record.view.loaded,
            record.view.total,
            receiver,
        );
        record.view.state = "preparing".into();
        record.view.message = "正在检查磁盘空间并连接服务器…".into();
        snapshot
    };
    let (
        endpoint,
        material_id,
        student,
        account_id,
        token,
        target,
        temporary,
        server,
        validator,
        loaded,
        old_total,
        mut control,
    ) = snapshot;
    update_record(
        &app,
        &state,
        &id,
        "preparing",
        "正在检查磁盘空间并连接服务器…",
    );
    tauri::async_runtime::spawn(async move {
        let outcome = transfer(
            &app,
            &state,
            &id,
            &endpoint,
            material_id,
            &token,
            &target,
            &temporary,
            &server,
            &validator,
            loaded,
            old_total,
            resume,
            &mut control,
        )
        .await;
        match outcome {
            Ok((bytes, total, new_validator)) => {
                {
                    let Ok(mut records) = state.downloads.lock() else {
                        return;
                    };
                    let Some(record) = records.get_mut(&id) else {
                        return;
                    };
                    record.view.loaded = bytes;
                    record.view.total = total;
                    record.validator = new_validator;
                    record.view.file_name = target
                        .file_name()
                        .and_then(|v| v.to_str())
                        .unwrap_or("学习资料")
                        .to_owned();
                }
                let final_path = reserve_unique_path(&state, &id, &target);
                let result = fs::rename(&temporary, &final_path);
                if result.is_err() {
                    let _ = fs::remove_file(&temporary);
                    update_record(&app, &state, &id, "failed", "无法保存下载文件");
                    cleanup_later(app, state, id, true);
                    return;
                }
                if let Ok(mut records) = state.downloads.lock() {
                    if let Some(record) = records.get_mut(&id) {
                        record.target_path = final_path.clone();
                        record.view.file_name = final_path
                            .file_name()
                            .and_then(|v| v.to_str())
                            .unwrap_or("学习资料")
                            .to_owned();
                    }
                }
                let history_result = save_completed_download(&state, CompletedDownload {
                    request_id: id.clone(),
                    account_id,
                    server: server.clone(),
                    path: final_path,
                    completed_at: std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .unwrap_or_default()
                        .as_millis() as u64,
                });
                let message = if history_result.is_ok() {
                    ""
                } else {
                    "文件已保存，但无法写入下载记录"
                };
                update_record(&app, &state, &id, "completed", message);
                if student {
                    if let Some(material_id) = material_id {
                        let endpoint = format!(
                            "{server}/api/materials/{material_id}/download-completed"
                        );
                        for attempt in 1..=3 {
                            let response = state
                                .client
                                .post(endpoint.as_str())
                                .bearer_auth(&token)
                                .timeout(Duration::from_secs(5))
                                .json(&serde_json::json!({"download_id": id}))
                                .send()
                                .await;
                            if let Ok(response) = response {
                                let status = response.status();
                                if !(status.is_server_error() || matches!(status.as_u16(), 408 | 429)) {
                                    break;
                                }
                            }
                            if attempt < 3 {
                                tokio::time::sleep(Duration::from_millis(250 * attempt)).await;
                            }
                        }
                    }
                }
                cleanup_later(app, state, id, false);
            }
            Err(TransferError::Paused(bytes, total, new_validator)) => {
                if let Ok(mut records) = state.downloads.lock() {
                    if let Some(record) = records.get_mut(&id) {
                        record.view.loaded = bytes;
                        record.view.total = total;
                        record.validator = new_validator;
                    }
                }
                update_record(&app, &state, &id, "paused", "下载已暂停");
            }
            Err(TransferError::Cancelled) => {
                let _ = fs::remove_file(&temporary);
                update_record(&app, &state, &id, "cancelled", "下载已取消");
                cleanup_later(app, state, id, true);
            }
            Err(TransferError::Failed(message, bytes, total)) => {
                if let Ok(mut records) = state.downloads.lock() {
                    if let Some(record) = records.get_mut(&id) {
                        record.view.loaded = bytes;
                        record.view.total = total;
                    }
                }
                update_record(&app, &state, &id, "failed", &message);
                cleanup_later(app, state, id, true);
            }
        }
    });
}

enum TransferError {
    Paused(u64, u64, String),
    Cancelled,
    Failed(String, u64, u64),
}

#[allow(clippy::too_many_arguments)]
async fn transfer(
    app: &AppHandle,
    state: &DesktopState,
    id: &str,
    endpoint: &str,
    material_id: Option<u64>,
    token: &str,
    target: &Path,
    temporary: &Path,
    server: &str,
    validator: &str,
    mut loaded: u64,
    mut total: u64,
    resume: bool,
    control: &mut watch::Receiver<Option<String>>,
) -> Result<(u64, u64, String), TransferError> {
    let mut result_validator = validator.to_owned();
    let result = async {
        if total > 0 {
            let available = fs2::available_space(target.parent().unwrap_or(Path::new(".")))
                .map_err(|_| "无法检查下载磁盘空间".to_owned())?;
            if total.saturating_sub(loaded) > available {
                return Err("磁盘空间不足".to_owned());
            }
        }
        let url = Url::parse(server)
            .map_err(|_| "服务器地址无效".to_owned())?
            .join(endpoint)
            .map_err(|_| "下载地址无效".to_owned())?;
        let mut request = state
            .client
            .get(url)
            .bearer_auth(token)
            .header("X-Download-Request-Id", id);
        if resume && loaded > 0 {
            request = request.header(RANGE, format!("bytes={loaded}-"));
            if !validator.is_empty() {
                request = request.header(IF_RANGE, validator);
            }
        }
        let response = request
            .send()
            .await
            .map_err(|error| format!("无法连接服务器：{}", error))?;
        if origin(response.url().as_str()).ok() != origin(server).ok() {
            return Err("下载地址不属于当前服务器".to_owned());
        }
        let status = response.status();
        if !status.is_success() {
            let message = response
                .json::<serde_json::Value>()
                .await
                .ok()
                .and_then(|value| {
                    value
                        .get("message")
                        .and_then(|message| message.as_str())
                        .map(str::to_owned)
                })
                .unwrap_or_else(|| format!("服务器返回 {}", status.as_u16()));
            return Err(message);
        }
        if resume && loaded > 0 && status == reqwest::StatusCode::PARTIAL_CONTENT {
            let range = response
                .headers()
                .get(CONTENT_RANGE)
                .and_then(|value| value.to_str().ok())
                .unwrap_or("");
            if !range.starts_with(&format!("bytes {loaded}-")) {
                return Err("服务器返回的断点位置不一致，请重试".into());
            }
            if let Some(value) = range
                .rsplit('/')
                .next()
                .and_then(|value| value.parse::<u64>().ok())
            {
                total = value;
            }
        } else {
            if resume && loaded > 0 {
                let _ = fs::remove_file(temporary);
                loaded = 0;
            }
            total = response
                .headers()
                .get(CONTENT_LENGTH)
                .and_then(|value| value.to_str().ok())
                .and_then(|value| value.parse().ok())
                .unwrap_or(total);
        }
        result_validator = response
            .headers()
            .get(ETAG)
            .or_else(|| response.headers().get(LAST_MODIFIED))
            .and_then(|value| value.to_str().ok())
            .unwrap_or(validator)
            .to_owned();
        let mut file = tokio::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(temporary)
            .await
            .map_err(|_| "无法创建下载临时文件".to_owned())?;
        update_record(app, state, id, "downloading", "");
        let mut stream = response.bytes_stream();
        let mut last_emit = std::time::Instant::now();
        loop {
            let next = tokio::select! {
                changed = control.changed() => {
                    if changed.is_err() {
                        return Err("下载控制通道已关闭".to_owned());
                    }
                    let command = control.borrow().clone().unwrap_or_default();
                    if command == "pause" { return Err("__PAUSED__".to_owned()); }
                    if command == "cancel" { return Err("__CANCELLED__".to_owned()); }
                    continue;
                }
                chunk = stream.next() => chunk,
            };
            let Some(next) = next else { break };
            let bytes = next.map_err(|error| error.to_string())?;
            file.write_all(&bytes)
                .await
                .map_err(|_| "无法写入下载文件".to_owned())?;
            loaded += bytes.len() as u64;
            if last_emit.elapsed() >= Duration::from_millis(200) || (total > 0 && loaded >= total) {
                if let Ok(mut records) = state.downloads.lock() {
                    if let Some(record) = records.get_mut(id) {
                        record.view.loaded = loaded;
                        record.view.total = total;
                    }
                }
                update_record(app, state, id, "downloading", "");
                last_emit = std::time::Instant::now();
            }
        }
        file.flush()
            .await
            .map_err(|_| "无法完成下载文件".to_owned())?;
        if total > 0 && loaded != total {
            return Err("下载未完成，请重试".into());
        }
        let _ = material_id;
        Ok((loaded, total, result_validator.clone()))
    }
    .await;
    match result {
        Ok(value) => Ok(value),
        Err(message) if message == "__PAUSED__" => {
            Err(TransferError::Paused(loaded, total, result_validator))
        }
        Err(message) if message == "__CANCELLED__" => Err(TransferError::Cancelled),
        Err(message) => {
            let bytes = fs::metadata(temporary)
                .map(|metadata| metadata.len())
                .unwrap_or(loaded);
            Err(TransferError::Failed(message, bytes, total))
        }
    }
}

fn cleanup_later(app: AppHandle, state: DesktopState, id: String, remove_part: bool) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(5)).await;
        if let Ok(mut records) = state.downloads.lock() {
            if let Some(record) = records.get(&id) {
                if remove_part {
                    let _ = fs::remove_file(&record.temporary_path);
                }
            }
            records.remove(&id);
        }
        let _ = app.emit("download:removed", id);
    });
}

fn reserve_unique_path(state: &DesktopState, id: &str, proposed: &Path) -> PathBuf {
    let parent = proposed.parent().unwrap_or(Path::new("."));
    let name = proposed
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("学习资料");
    let stem = proposed
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("学习资料");
    let extension = proposed
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| format!(".{value}"))
        .unwrap_or_default();
    for index in 1..10_000 {
        let candidate = if index == 1 {
            parent.join(name)
        } else {
            parent.join(format!("{stem} ({index}){extension}"))
        };
        let in_use = state.downloads.lock().ok().is_some_and(|records| {
            records
                .iter()
                .any(|(other_id, record)| other_id != id && record.target_path == candidate)
        });
        if !candidate.exists() && !in_use {
            return candidate;
        }
    }
    parent.join(format!("{stem}-{}-{extension}", id))
}

fn credential_service(server: &str) -> Result<String, String> {
    Ok(format!("com.kexu.courseassistant.{}", origin(server)?))
}

async fn download_account(
    state: &DesktopState,
    server: &str,
    token: &str,
) -> Result<DownloadAccount, String> {
    if token.is_empty() {
        return Err("登录状态已失效，请重新登录".into());
    }
    state
        .client
        .get(format!("{server}/api/auth/session"))
        .bearer_auth(token)
        .timeout(Duration::from_secs(8))
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|_| "无法验证下载权限，请检查登录状态和服务器连接".to_owned())?
        .json::<DownloadAccount>()
        .await
        .map_err(|_| "无法读取当前账号".to_owned())
        .and_then(|account| match account.role.as_str() {
            "student" | "teacher" => Ok(account),
            _ => Err("当前账号无下载权限".into()),
        })
}

async fn check_server_url(
    input: &str,
    state: &DesktopState,
    version: &str,
) -> Result<String, String> {
    let server = normalize_server_url(input)?;
    let health = Url::parse(&server)
        .map_err(|_| "服务器地址无效")?
        .join("/api/health")
        .map_err(|_| "服务器地址无效")?;
    let response = state
        .client
        .get(health)
        .timeout(Duration::from_secs(8))
        .header("User-Agent", format!("CourseAssistant/{version}"))
        .send()
        .await
        .map_err(|error| format!("无法连接服务器：{error}"))?;
    if !response.status().is_success() {
        return Err(format!("服务器返回 {}", response.status().as_u16()));
    }
    let body = response
        .json::<serde_json::Value>()
        .await
        .map_err(|_| "服务器健康检查响应无效")?;
    if body.get("ok") != Some(&serde_json::Value::Bool(true)) {
        return Err("服务器健康检查未通过".into());
    }
    Ok(server)
}

#[tauri::command]
fn get_settings(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<serde_json::Value, String> {
    if window.label() != "setup" {
        require_window(&window, &state)?;
    }
    let settings = read_settings(&state.settings_path);
    Ok(
        serde_json::json!({"productName":state.product_name,"version":VERSION,"serverUrl":settings.server_url,"defaultServerUrl":DEFAULT_SERVER.trim()}),
    )
}

#[tauri::command]
async fn test_server(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    input: String,
) -> Result<serde_json::Value, String> {
    if window.label() != "setup" {
        return Err("当前页面不能更改服务器地址".into());
    }
    let server_url = check_server_url(&input, &state, VERSION).await?;
    Ok(serde_json::json!({"ok":true,"serverUrl":server_url}))
}

#[tauri::command]
async fn save_server(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    input: String,
) -> Result<serde_json::Value, String> {
    if window.label() != "setup" {
        return Err("当前页面不能更改服务器地址".into());
    }
    let server_url = check_server_url(&input, &state, VERSION).await?;
    {
        let mut records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
        if server_url != read_settings(&state.settings_path).server_url {
            if records.values().any(|record| {
                !matches!(record.view.state.as_str(), "completed" | "failed" | "cancelled")
            }) {
                return Err("请先完成或取消下载任务，再修改服务器地址".into());
            }
            write_settings(&state.settings_path, &Settings { server_url: server_url.clone() })?;
            records.clear();
        }
    }
    create_main_window(&app, state.inner(), &server_url).map_err(|error| error.to_string())?;
    let _ = window.close();
    Ok(serde_json::json!({"ok":true,"serverUrl":server_url}))
}

// The webview receives only the username. Never serialize a stored secret into the page.
#[derive(Serialize)]
struct RememberedAccount {
    username: String,
}

#[tauri::command]
async fn login_with_saved_password(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    username: String,
) -> Result<serde_json::Value, String> {
    let server = read_settings(&state.settings_path).server_url;
    require_window(&window, &state)?;
    let current = window.url().map_err(|_| "无法读取当前页面")?;
    if !matches!(current.path(), "/" | "/login") || origin(current.as_str())? != origin(&server)? {
        return Err("请在当前服务器登录页操作".into());
    }
    let service = credential_service(&server)?;
    let entry = Entry::new(&service, "saved-account").map_err(|_| "系统凭据不可用")?;
    let value = entry.get_password().map_err(|_| "请重新输入密码")?;
    let saved: SavedCredential = serde_json::from_str(&value).map_err(|_| "请重新输入密码")?;
    if saved.username != username {
        return Err("账号已变更，请重新输入密码".into());
    }
    let response = state.client.post(format!("{server}/api/auth/login"))
        .timeout(Duration::from_secs(15))
        .json(&saved).send().await.map_err(|_| "连接失败，请检查服务器地址")?;
    let status = response.status().as_u16();
    let data = response.json::<serde_json::Value>().await.map_err(|_| "登录响应无效")?;
    require_window(&window, &state)?;
    Ok(serde_json::json!({ "status": status, "data": data }))
}

#[tauri::command]
fn get_saved_credentials(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<CredentialResult, String> {
    require_window(&window, &state)?;
    let current = window.url().map_err(|_| "无法读取当前页面")?;
    if !matches!(current.path(), "/" | "/login" | "/password") {
        return Ok(CredentialResult { available: false, status: "page_unavailable", credentials: None });
    }
    let service = credential_service(current.as_str())?;
    let entry = match Entry::new(&service, "saved-account") {
        Ok(entry) => entry,
        Err(_) => return Ok(CredentialResult { available: false, status: "storage_unavailable", credentials: None }),
    };
    let (status, credentials) = match entry.get_password() {
        Ok(value) => match serde_json::from_str::<SavedCredential>(&value) {
            Ok(saved) if !saved.username.trim().is_empty() && !saved.password.is_empty() =>
                ("saved", Some(RememberedAccount { username: saved.username })),
            _ => ("invalid_record", None),
        },
        Err(keyring::Error::NoEntry) => ("empty", None),
        Err(_) => ("storage_unavailable", None),
    };
    Ok(CredentialResult { available: matches!(status, "saved" | "empty" | "invalid_record"), status, credentials })
}

#[tauri::command]
fn save_credentials(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    credentials: SavedCredential,
    remember: Option<bool>,
) -> Result<CredentialResult, String> {
    require_window(&window, &state)?;
    let current = window.url().map_err(|_| "无法读取当前页面")?;
    if !matches!(current.path(), "/" | "/login" | "/password") {
        return Ok(CredentialResult { available: false, status: "page_unavailable", credentials: None });
    }
    if credentials.username.trim().is_empty()
        || credentials.username.len() > 200
        || credentials.password.is_empty()
        || credentials.password.len() > 1000
    {
        return Err("账号或密码格式无效".into());
    }
    let service = credential_service(current.as_str())?;
    let entry = Entry::new(&service, "saved-account").map_err(|_| "安全密码存储不可用")?;
    let remember = remember.unwrap_or(true);
    if remember {
        entry
            .set_password(&serde_json::to_string(&credentials).map_err(|_| "无法保存账号信息")?)
            .map_err(|_| "无法保存账号信息")?;
    } else {
        let _ = entry.delete_credential();
    }
    Ok(CredentialResult {
        available: true,
        status: if remember { "saved" } else { "empty" },
        credentials: None,
    })
}

#[tauri::command]
fn clear_credentials(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    username: Option<String>,
) -> Result<serde_json::Value, String> {
    require_window(&window, &state)?;
    let current = window.url().map_err(|_| "无法读取当前页面")?;
    if !matches!(current.path(), "/" | "/login" | "/password") {
        return Err("仅身份页面可清除已保存的账号信息".into());
    }
    let service = credential_service(current.as_str())?;
    let entry = Entry::new(&service, "saved-account").map_err(|_| "安全密码存储不可用")?;
    if let Some(username) = username {
        match entry.get_password() {
            Ok(value) if serde_json::from_str::<SavedCredential>(&value)
                .is_ok_and(|saved| saved.username.eq_ignore_ascii_case(username.trim())) => {}
            Ok(_) | Err(keyring::Error::NoEntry) => return Ok(serde_json::json!({"available":true})),
            Err(_) => return Err("无法读取账号信息".into()),
        }
    }
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(serde_json::json!({"available":true})),
        Err(_) => Err("无法清除账号信息".into()),
    }
}

#[tauri::command]
async fn start_download(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    payload: serde_json::Value,
) -> Result<DownloadView, String> {
    require_window(&window, &state)?;
    let id = payload
        .get("requestId")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_owned();
    if id.len() < 16
        || id.len() > 80
        || !id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
    {
        return Err("下载请求编号无效".into());
    }
    let endpoint = payload
        .get("endpoint")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_owned();
    let token = payload
        .get("token")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_owned();
    let settings = read_settings(&state.settings_path);
    let account = download_account(&state, &settings.server_url, &token).await?;
    require_window(&window, &state)?;
    if settings.server_url != read_settings(&state.settings_path).server_url {
        return Err("服务器已切换，请重新发起下载".into());
    }
    if !allowed_download_endpoint(&endpoint, &account.role) {
        return Err("下载地址无效或当前账号无权限".into());
    }
    let material_id = endpoint
        .strip_prefix("/api/materials/")
        .and_then(|value| value.strip_suffix("/file"))
        .and_then(|value| value.parse().ok());
    let file_name = safe_file_name(
        payload
            .get("fileName")
            .and_then(|v| v.as_str())
            .unwrap_or("学习资料"),
    );
    let downloads_dir = app
        .path()
        .download_dir()
        .map_err(|_| "无法访问系统下载目录")?;
    fs::create_dir_all(&downloads_dir).map_err(|_| "无法创建系统下载目录")?;
    let target_path = reserve_unique_path(&state, &id, &downloads_dir.join(&file_name));
    let temporary_path = downloads_dir.join(format!(
        ".{}.{}.part",
        target_path
            .file_name()
            .and_then(|v| v.to_str())
            .unwrap_or("download"),
        id
    ));
    let (control, _) = watch::channel(None);
    let view = DownloadView {
        request_id: id.clone(),
        file_name,
        loaded: 0,
        total: payload
            .get("fileSize")
            .and_then(|v| v.as_u64())
            .unwrap_or(0),
        state: "starting".into(),
        message: String::new(),
    };
    {
        let mut records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
        if settings.server_url != read_settings(&state.settings_path).server_url {
            return Err("服务器已切换，请重新发起下载".into());
        }
        if records.contains_key(&id) {
            return Err("该文件正在下载".into());
        }
        records.insert(
            id.clone(),
            DownloadRecord {
                view: view.clone(),
                endpoint,
                material_id,
                token,
                account_id: account.id,
                student: account.role == "student",
                target_path,
                temporary_path,
                server_url: settings.server_url,
                validator: String::new(),
                control,
            },
        );
    }
    start_transfer(app, state.inner().clone(), id, false);
    Ok(view)
}

#[tauri::command]
fn pause_download(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    request_id: String,
) -> Result<DownloadView, String> {
    require_window(&window, &state)?;
    let mut records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
    let record = records.get_mut(&request_id).ok_or("下载任务不存在")?;
    if !matches!(
        record.view.state.as_str(),
        "starting" | "preparing" | "downloading"
    ) {
        return Ok(record.view.clone());
    }
    let _ = record.control.send(Some("pause".into()));
    record.view.state = "pausing".into();
    record.view.message = "正在暂停".into();
    let view = record.view.clone();
    let _ = app.emit("download:progress", view.clone());
    Ok(view)
}

#[tauri::command]
async fn resume_download(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    request_id: String,
    token: String,
) -> Result<DownloadView, String> {
    require_window(&window, &state)?;
    let settings = read_settings(&state.settings_path);
    let account = download_account(&state, &settings.server_url, &token).await?;
    require_window(&window, &state)?;
    let view = {
        let mut records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
        let record = records.get_mut(&request_id).ok_or("下载任务不存在")?;
        if record.server_url != settings.server_url
            || record.account_id != account.id
            || !allowed_download_endpoint(&record.endpoint, &account.role)
        {
            return Err("请使用发起下载的账号和服务器继续".into());
        }
        if record.view.state != "paused" {
            return Ok(record.view.clone());
        }
        record.token = token;
        record.view.state = "preparing".into();
        record.view.message = "正在恢复下载…".into();
        record.view.clone()
    };
    start_transfer(app, state.inner().clone(), request_id, true);
    Ok(view)
}

#[tauri::command]
fn cancel_download(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    request_id: String,
) -> Result<DownloadView, String> {
    require_window(&window, &state)?;
    let view = {
        let mut records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
        let record = records.get_mut(&request_id).ok_or("下载任务不存在")?;
        if matches!(
            record.view.state.as_str(),
            "completed" | "failed" | "cancelled"
        ) {
            return Ok(record.view.clone());
        }
        if record.view.state == "paused" {
            fs::remove_file(&record.temporary_path)
                .or_else(|error| {
                    if error.kind() == std::io::ErrorKind::NotFound {
                        Ok(())
                    } else {
                        Err(error)
                    }
                })
                .map_err(|_| "无法清理下载临时文件")?;
            record.view.state = "cancelled".into();
            record.view.message = "下载已取消".into();
        } else {
            let _ = record.control.send(Some("cancel".into()));
            record.view.state = "cancelling".into();
            record.view.message = "正在取消".into();
        }
        record.view.clone()
    };
    let _ = app.emit("download:progress", view.clone());
    if view.state == "cancelled" {
        cleanup_later(app, state.inner().clone(), request_id, true);
    }
    Ok(view)
}

#[tauri::command]
fn list_downloads(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<Vec<DownloadView>, String> {
    require_window(&window, &state)?;
    let records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
    Ok(records.values().map(|record| record.view.clone()).collect())
}

fn save_completed_download(state: &DesktopState, record: CompletedDownload) -> Result<(), String> {
    let _guard = state.history_lock.lock().map_err(|_| "下载记录暂不可用")?;
    download_history::append(&state.settings_path.with_file_name("downloads.json"), record)
        .map_err(|_| "无法保存下载记录".into())
}

async fn account_download_history(
    window: &WebviewWindow,
    state: &DesktopState,
    token: &str,
) -> Result<Vec<CompletedDownload>, String> {
    require_window(window, state)?;
    let server = read_settings(&state.settings_path).server_url;
    let account = download_account(state, &server, token).await?;
    require_window(window, state)?;
    if server != read_settings(&state.settings_path).server_url {
        return Err("服务器已切换，请重新查看下载记录".into());
    }
    let _guard = state.history_lock.lock().map_err(|_| "下载记录暂不可用")?;
    let mut history = download_history::read(&state.settings_path.with_file_name("downloads.json"))
        .map_err(|_| "无法读取下载记录")?;
    history.retain(|record| record.belongs_to(&server, account.id));
    Ok(history)
}

#[tauri::command]
async fn list_completed_downloads(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    token: String,
) -> Result<Vec<serde_json::Value>, String> {
    let history = account_download_history(&window, &state, &token).await?;
    Ok(history
        .into_iter()
        .rev()
        .map(|record| serde_json::json!({
            "requestId": record.request_id,
            "fileName": record.path.file_name().unwrap_or_default().to_string_lossy(),
            "completedAt": record.completed_at,
            "status": download_history::file_status(&record.path),
        }))
        .collect())
}

#[tauri::command]
async fn open_completed_download_folder(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    token: String,
    request_id: String,
) -> Result<serde_json::Value, String> {
    let history = account_download_history(&window, &state, &token).await?;
    let record = history.iter().find(|record| record.request_id == request_id)
        .ok_or("下载记录不存在")?;
    let status = download_history::file_status(&record.path);
    let location = if status == FileStatus::Available {
        Some(download_location::reveal(&record.path)?)
    } else {
        None
    };
    Ok(serde_json::json!({ "status": status, "location": location }))
}

#[tauri::command]
fn dismiss_download(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    request_id: String,
) -> Result<serde_json::Value, String> {
    require_window(&window, &state)?;
    let mut records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
    if records.get(&request_id).is_some_and(|record| {
        matches!(
            record.view.state.as_str(),
            "completed" | "failed" | "cancelled"
        )
    }) {
        if let Some(record) = records.remove(&request_id) {
            let _ = fs::remove_file(record.temporary_path);
        }
        return Ok(serde_json::json!({"dismissed":true}));
    }
    Ok(serde_json::json!({"dismissed":false}))
}

#[tauri::command]
fn open_download_folder(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    request_id: String,
) -> Result<serde_json::Value, String> {
    require_window(&window, &state)?;
    let file = {
        let records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
        let record = records.get(&request_id).ok_or("下载任务不存在")?;
        if record.view.state != "completed" {
            return Err("下载尚未完成".into());
        }
        record.target_path.clone()
    };
    let location = match download_history::file_status(&file) {
        FileStatus::Available => download_location::reveal(&file)?,
        FileStatus::Missing => return Err("文件已移动或删除".into()),
        FileStatus::Unavailable => return Err("暂时无法访问保存位置".into()),
    };
    Ok(serde_json::json!({ "opened": true, "location": location }))
}

#[tauri::command]
fn open_downloads_folder(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<serde_json::Value, String> {
    require_window(&window, &state)?;
    let folder = app
        .path()
        .download_dir()
        .map_err(|_| "无法访问系统下载目录")?;
    fs::create_dir_all(&folder).map_err(|_| "无法创建系统下载目录")?;
    #[cfg(target_os = "windows")]
    Command::new("explorer.exe")
        .arg(folder)
        .spawn()
        .map_err(|_| "无法打开下载文件夹")?;
    Ok(serde_json::json!({"opened":true}))
}

#[tauri::command]
async fn check_for_updates(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<UpdateInfo, String> {
    require_window(&window, &state)?;
    let update = app
        .updater()
        .map_err(|_| "更新服务暂不可用")?
        .check()
        .await
        .map_err(|_| "检查更新失败，请检查网络和更新服务器")?;
    Ok(match update {
        Some(update) => UpdateInfo {
            available: true,
            version: Some(update.version),
            notes: update.body,
        },
        None => UpdateInfo {
            available: false,
            version: None,
            notes: None,
        },
    })
}

#[tauri::command]
async fn install_update(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<(), String> {
    require_window(&window, &state)?;
    let active = state
        .downloads
        .lock()
        .map_err(|_| "下载任务暂不可用")?
        .values()
        .any(|record| {
            !matches!(
                record.view.state.as_str(),
                "completed" | "failed" | "cancelled"
            )
        });
    if active {
        return Err("请先完成或取消资料下载，再安装更新".into());
    }
    let update = app
        .updater()
        .map_err(|_| "更新服务暂不可用")?
        .check()
        .await
        .map_err(|_| "检查更新失败，请检查网络和更新服务器")?
        .ok_or("当前已是最新版本")?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|_| "更新下载或安装失败")?;
    app.restart();
}

#[tauri::command]
fn open_external(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    url: String,
) -> Result<(), String> {
    require_window(&window, &state)?;
    let parsed = Url::parse(&url).map_err(|_| "链接地址无效")?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("只允许打开 HTTP 或 HTTPS 链接".into());
    }
    #[cfg(target_os = "windows")]
    Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", parsed.as_str()])
        .spawn()
        .map_err(|_| "无法打开浏览器")?;
    Ok(())
}

fn request_setup_window(app: &AppHandle) {
    // WebView2 creation must not block the Windows menu or window event loop.
    static OPENING: Mutex<()> = Mutex::new(());
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(_guard) = OPENING.try_lock() else { return };
        if let Err(error) = create_setup_window(&app, app.state::<DesktopState>().inner()) {
            eprintln!("无法打开服务器设置: {error}");
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.eval("alert('无法打开服务器设置，请重试。')");
            }
        }
    });
}

fn create_setup_window(app: &AppHandle, settings: &DesktopState) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("setup") {
        window.unminimize()?;
        window.show()?;
        return window.set_focus();
    }
    WebviewWindowBuilder::new(app, "setup", WebviewUrl::App("setup.html".into()))
        .title(format!("{}－服务器设置", settings.product_name))
        .inner_size(620.0, 570.0)
        .min_inner_size(620.0, 570.0)
        .resizable(false)
        .center()
        .build()?;
    Ok(())
}

fn create_main_window(app: &AppHandle, state: &DesktopState, server: &str) -> tauri::Result<()> {
    let url = Url::parse(server).map_err(tauri::Error::InvalidUrl)?;
    if let Some(window) = app.get_webview_window("main") {
        let current_origin = window
            .url()
            .ok()
            .and_then(|current| origin(current.as_str()).ok());
        if current_origin.as_deref() != origin(server).ok().as_deref() {
            window.navigate(url)?;
        }
        let _ = window.set_focus();
        return Ok(());
    }
    let bridge = BRIDGE.replace("__COURSE_ASSISTANT_VERSION__", VERSION);
    let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
        .title(&state.product_name)
        .inner_size(1280.0, 820.0)
        .min_inner_size(900.0, 620.0)
        .initialization_script(&bridge)
        .on_navigation({
            let settings_path = state.settings_path.clone();
            move |url| {
                let expected = read_settings(&settings_path).server_url;
                origin(url.as_str())
                    .is_ok_and(|actual| origin(&expected).is_ok_and(|expected| actual == expected))
            }
        })
        .build()?;
    let open_setup_app = app.clone();
    let reload_app = app.clone();
    let exit_app = app.clone();
    let open_server_app = app.clone();
    window.set_menu(build_menu(app, state)?)?;
    app.on_menu_event(move |_app, event| match event.id().as_ref() {
        "reload" => { if let Some(window) = reload_app.get_webview_window("main") { let _ = window.eval("location.reload()"); } }
        "settings" => request_setup_window(&open_setup_app),
        "open-server" => { if let Some(window) = open_server_app.get_webview_window("main") { let _ = window.eval("window.mohenDesktop?.openServerInBrowser?.()"); } }
        "about" => {
            if let Some(window) = open_server_app.get_webview_window("main") {
                let _ = window.eval(format!("alert('课程助手\\n版本 {VERSION}')"));
            }
        }
        "quit" => exit_app.exit(0),
        _ => {}
    });
    Ok(())
}

fn build_menu(app: &AppHandle, state: &DesktopState) -> tauri::Result<Menu<tauri::Wry>> {
    let server_menu = Submenu::with_items(
        app,
        "服务器",
        true,
        &[
            &MenuItem::with_id(app, "reload", "重新加载", true, Some("F5"))?,
            &MenuItem::with_id(app, "settings", "修改服务器地址", true, None::<&str>)?,
            &MenuItem::with_id(app, "open-server", "在浏览器中打开", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?,
        ],
    )?;
    let help_menu = Submenu::with_items(
        app,
        "帮助",
        true,
        &[
            &MenuItem::with_id(
                app,
                "about",
                format!("关于{}", state.product_name),
                true,
                None::<&str>,
            )?,
        ],
    )?;
    Menu::with_items(app, &[&server_menu, &help_menu])
}

fn main() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if args.iter().any(|arg| arg == "--connection-settings") {
                request_setup_window(app);
                return;
            }
            if let Some(window) = app
                .get_webview_window("main")
                .or_else(|| app.get_webview_window("setup"))
            {
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            let product_name = app.config().product_name.clone().unwrap_or_else(|| "课程助手".into());
            let settings_path = app.path().app_config_dir()?.join("settings.json");
            let state = DesktopState {
                product_name,
                settings_path,
                downloads: Arc::new(Mutex::new(HashMap::new())),
                history_lock: Arc::new(Mutex::new(())),
                client: reqwest::Client::builder()
                    .connect_timeout(Duration::from_secs(15))
                    .redirect(reqwest::redirect::Policy::none())
                    .build()?,
            };
            app.manage(state.clone());
            if std::env::args().any(|arg| arg == "--connection-settings") {
                create_setup_window(app.handle(), &state)?;
                return Ok(());
            }
            let settings = read_settings(&state.settings_path);
            create_main_window(app.handle(), &state, &settings.server_url)?;
            let startup_app = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if check_server_url(&settings.server_url, &state, VERSION).await.is_err()
                    && read_settings(&state.settings_path).server_url == settings.server_url
                {
                    request_setup_window(&startup_app);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            test_server,
            save_server,
            get_saved_credentials,
            login_with_saved_password,
            save_credentials,
            clear_credentials,
            start_download,
            pause_download,
            resume_download,
            cancel_download,
            open_download_folder,
            open_downloads_folder,
            dismiss_download,
            list_downloads,
            list_completed_downloads,
            open_completed_download_folder,
            check_for_updates,
            install_update,
            open_external,
        ]);
    builder
        .run(tauri::generate_context!())
        .expect("failed to run Tauri application");
}

#[cfg(test)]
mod tests {
    use super::{allowed_download_endpoint, credential_service, normalize_server_url, safe_file_name};

    #[test]
    fn credential_service_uses_only_the_configured_origin() {
        let shared_key = credential_service("http://nas.example:12345").unwrap();
        assert_eq!(shared_key, "com.kexu.courseassistant.http://nas.example:12345");
        for source in [
            "https://nas.example:12345",
            "http://other.example:12345",
            "http://nas.example:34568",
        ] {
            assert_ne!(credential_service(source).unwrap(), shared_key);
        }
        for role in ["teacher", "student"] {
            let page = format!("http://nas.example:12345/?desktop={role}");
            assert_eq!(credential_service(&page).unwrap(), shared_key);
        }
    }

    #[test]
    fn server_address_is_normalized_and_rejects_embedded_credentials() {
        assert!(normalize_server_url("nas.example:12345/?ignored=1#section").is_err());
        assert!(normalize_server_url("http://nas.example/course").is_err());
        assert_eq!(normalize_server_url(" nas.example:12345/ ").unwrap(), "http://nas.example:12345");
        assert!(normalize_server_url("https://nas.example/").is_err());
        assert!(normalize_server_url("HTTPS://nas.example/").is_err());
        assert_eq!(super::DEFAULT_SERVER.trim(), "http://nas.local:12345");
        assert!(normalize_server_url("http://user:password@nas.example").is_err());
        assert!(normalize_server_url("ftp://nas.example").is_err());
    }

    #[test]
    fn download_names_cannot_escape_the_download_directory() {
        assert_eq!(safe_file_name("../report?.pdf"), ".._report_.pdf");
        assert_eq!(safe_file_name("..."), "学习资料");
    }

    #[test]
    fn download_endpoints_are_limited_by_role_and_route() {
        let summary = "/api/courses/12/summary/export";
        assert!(allowed_download_endpoint(summary, "teacher"));
        for endpoint in ["/api/assignments/1/package?ids=1,2", "/api/courses/12/summary/export?detail=1"] {
            assert!(allowed_download_endpoint(endpoint, "teacher"));
            assert!(!allowed_download_endpoint(endpoint, "student"));
        }
        assert!(!allowed_download_endpoint("/api/assignments/1/package?ids=", "teacher"));
        assert!(!allowed_download_endpoint("/api/assignments/1/package?ids=3&other=1", "teacher"));
        assert!(!allowed_download_endpoint(summary, "student"));
        assert!(!allowed_download_endpoint("/api/courses/12/summary", "teacher"));
        assert!(allowed_download_endpoint(
            "/api/materials/12/file",
            "student"
        ));
        assert!(!allowed_download_endpoint(
            "/api/submissions/12/package",
            "student"
        ));
        assert!(allowed_download_endpoint(
            "/api/submissions/12/file?history_id=4",
            "teacher"
        ));
        assert!(allowed_download_endpoint(
            "/api/submissions/12/receipts/receipt_abc-123/file",
            "teacher"
        ));
        assert!(!allowed_download_endpoint(
            "https://example.org/file",
            "teacher"
        ));
        assert!(!allowed_download_endpoint(
            "/api/materials/not-a-number/file",
            "student"
        ));
    }
}
