#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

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

const VERSION: &str = "1.8.6";
const BRIDGE: &str = include_str!("bridge.js");

#[derive(Clone)]
struct DesktopState {
    role: String,
    role_name: String,
    product_name: String,
    settings_path: PathBuf,
    downloads: Arc<Mutex<HashMap<String, DownloadRecord>>>,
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
    target_path: PathBuf,
    temporary_path: PathBuf,
    server_url: String,
    validator: String,
    control: watch::Sender<Option<String>>,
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
    credentials: Option<SavedCredential>,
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
        .and_then(|contents| serde_json::from_slice(&contents).ok())
        .unwrap_or_default()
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
    let mut url = Url::parse(&input).map_err(|_| "服务器地址格式无效")?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("服务器地址必须使用 http 或 https".into());
    }
    if !url.username().is_empty() || url.password().is_some() || url.host().is_none() {
        return Err("服务器地址中不能包含账号或密码".into());
    }
    url.set_query(None);
    url.set_fragment(None);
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
    if window.label() == "setup" {
        return Ok(());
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
            || (url.query().is_none()
                && path.strip_prefix("/api/assignments/").is_some_and(|rest| {
                    rest.strip_suffix("/package")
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
                update_record(&app, &state, &id, "completed", "");
                if state.role == "student" {
                    if let Some(material_id) = material_id {
                        let _ = state
                            .client
                            .post(format!(
                                "{server}/api/materials/{material_id}/download-completed"
                            ))
                            .bearer_auth(token)
                            .json(&serde_json::json!({"download_id": id}))
                            .send()
                            .await;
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
    Ok(format!("com.kexu.homework.desktop.{}", origin(server)?))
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
        .header(
            "User-Agent",
            format!("KexuDesktop/{version} ({})", state.role),
        )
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
    require_window(&window, &state)?;
    let settings = read_settings(&state.settings_path);
    Ok(
        serde_json::json!({"role":state.role,"roleName":state.role_name,"productName":state.product_name,"version":VERSION,"serverUrl":settings.server_url}),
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
    write_settings(
        &state.settings_path,
        &Settings {
            server_url: server_url.clone(),
        },
    )?;
    create_main_window(&app, state.inner(), &server_url).map_err(|error| error.to_string())?;
    let _ = window.close();
    Ok(serde_json::json!({"ok":true,"serverUrl":server_url}))
}

#[tauri::command]
fn get_saved_credentials(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<CredentialResult, String> {
    require_window(&window, &state)?;
    if window.label() != "main" {
        return Err("仅登录页面可访问已保存的账号信息".into());
    }
    let settings = read_settings(&state.settings_path);
    let service = credential_service(&settings.server_url)?;
    let entry = Entry::new(&service, "saved-account").map_err(|_| "安全密码存储不可用")?;
    match entry.get_password() {
        Ok(value) => {
            let credentials = serde_json::from_str::<SavedCredential>(&value).ok();
            Ok(CredentialResult {
                available: true,
                credentials,
            })
        }
        Err(keyring::Error::NoEntry) => Ok(CredentialResult {
            available: true,
            credentials: None,
        }),
        Err(_) => Ok(CredentialResult {
            available: false,
            credentials: None,
        }),
    }
}

#[tauri::command]
fn save_credentials(
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    credentials: SavedCredential,
    remember: Option<bool>,
) -> Result<CredentialResult, String> {
    require_window(&window, &state)?;
    if window.label() != "main" {
        return Err("仅登录页面可访问已保存的账号信息".into());
    }
    if credentials.username.trim().is_empty()
        || credentials.username.len() > 200
        || credentials.password.is_empty()
        || credentials.password.len() > 1000
    {
        return Err("账号或密码格式无效".into());
    }
    let settings = read_settings(&state.settings_path);
    let service = credential_service(&settings.server_url)?;
    let entry = Entry::new(&service, "saved-account").map_err(|_| "安全密码存储不可用")?;
    if remember.unwrap_or(true) {
        entry
            .set_password(&serde_json::to_string(&credentials).map_err(|_| "无法保存账号信息")?)
            .map_err(|_| "无法保存账号信息")?;
    } else {
        let _ = entry.delete_credential();
    }
    Ok(CredentialResult {
        available: true,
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
    if window.label() != "main" {
        return Err("仅登录页面可访问已保存的账号信息".into());
    }
    let settings = read_settings(&state.settings_path);
    let service = credential_service(&settings.server_url)?;
    let entry = Entry::new(&service, "saved-account").map_err(|_| "安全密码存储不可用")?;
    if let Some(username) = username {
        if let Ok(value) = entry.get_password() {
            if serde_json::from_str::<SavedCredential>(&value)
                .is_ok_and(|saved| saved.username.eq_ignore_ascii_case(username.trim()))
            {
                let _ = entry.delete_credential();
            }
        }
    } else {
        let _ = entry.delete_credential();
    }
    Ok(serde_json::json!({"available":true}))
}

#[tauri::command]
fn start_download(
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
    if !allowed_download_endpoint(&endpoint, &state.role) {
        return Err("下载地址无效".into());
    }
    let token = payload
        .get("token")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_owned();
    if token.is_empty() {
        return Err("登录状态已失效，请重新登录".into());
    }
    let settings = read_settings(&state.settings_path);
    if settings.server_url.is_empty() {
        return Err("尚未设置服务器地址".into());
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
fn resume_download(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
    request_id: String,
    token: String,
) -> Result<DownloadView, String> {
    require_window(&window, &state)?;
    if token.is_empty() {
        return Err("登录状态已失效，请重新登录".into());
    }
    let view = {
        let mut records = state.downloads.lock().map_err(|_| "下载任务暂不可用")?;
        let record = records.get_mut(&request_id).ok_or("下载任务不存在")?;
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
        if record.view.state != "completed" || !record.target_path.exists() {
            return Err("下载文件不存在".into());
        }
        record.target_path.clone()
    };
    #[cfg(target_os = "windows")]
    Command::new("explorer.exe")
        .arg(format!("/select,{}", file.display()))
        .spawn()
        .map_err(|_| "无法打开下载文件夹")?;
    #[cfg(not(target_os = "windows"))]
    Command::new("xdg-open")
        .arg(file.parent().unwrap_or(Path::new(".")))
        .spawn()
        .map_err(|_| "无法打开下载文件夹")?;
    Ok(serde_json::json!({"opened":true}))
}

#[tauri::command]
fn open_downloads_folder(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, DesktopState>,
) -> Result<serde_json::Value, String> {
    require_window(&window, &state)?;
    if state.role != "student" {
        return Err("此功能仅供学生端使用".into());
    }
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

fn create_setup_window(app: &AppHandle, settings: &DesktopState) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("setup") {
        let _ = window.set_focus();
        return Ok(());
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
    let url = Url::parse(&format!("{server}/?desktop={}", state.role))
        .map_err(tauri::Error::InvalidUrl)?;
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
    let bridge = BRIDGE.replace("__MOHEN_ROLE__", &state.role);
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
    let open_setup_state = state.clone();
    let reload_app = app.clone();
    let exit_app = app.clone();
    let open_server_app = app.clone();
    window.set_menu(build_menu(app, state)?)?;
    app.on_menu_event(move |_app, event| match event.id().as_ref() {
        "reload" => { if let Some(window) = reload_app.get_webview_window("main") { let _ = window.eval("location.reload()"); } }
        "settings" => { let _ = create_setup_window(&open_setup_app, &open_setup_state); }
        "open-server" => { if let Some(window) = open_server_app.get_webview_window("main") { let _ = window.eval("window.mohenDesktop?.openServerInBrowser?.()"); } }
        "check-updates" => { if let Some(window) = open_server_app.get_webview_window("main") { let _ = window.eval("window.mohenDesktop?.checkForUpdates?.()"); } }
        "about" => { if let Some(window) = open_server_app.get_webview_window("main") { let _ = window.eval("alert('墨痕高校作业管理桌面端\\n版本 1.8.6\\n页面与数据由您的 NAS 服务提供。')"); } }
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
            &MenuItem::with_id(app, "settings", "设置服务器地址", true, None::<&str>)?,
            &MenuItem::with_id(app, "open-server", "在浏览器中打开", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?,
        ],
    )?;
    let edit_menu = Submenu::with_items(
        app,
        "编辑",
        true,
        &[
            &PredefinedMenuItem::undo(app, Some("撤销"))?,
            &PredefinedMenuItem::redo(app, Some("重做"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, Some("剪切"))?,
            &PredefinedMenuItem::copy(app, Some("复制"))?,
            &PredefinedMenuItem::paste(app, Some("粘贴"))?,
            &PredefinedMenuItem::select_all(app, Some("全选"))?,
        ],
    )?;
    let help_menu = Submenu::with_items(
        app,
        "帮助",
        true,
        &[
            &MenuItem::with_id(app, "check-updates", "检查更新", true, None::<&str>)?,
            &MenuItem::with_id(
                app,
                "about",
                format!("关于{}", state.product_name),
                true,
                None::<&str>,
            )?,
        ],
    )?;
    Menu::with_items(app, &[&server_menu, &edit_menu, &help_menu])
}

fn main() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app
                .get_webview_window("main")
                .or_else(|| app.get_webview_window("setup"))
            {
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            let role = if app.config().identifier.ends_with(".student") {
                "student"
            } else {
                "teacher"
            }
            .to_owned();
            let role_name = if role == "teacher" {
                "教师端"
            } else {
                "学生端"
            }
            .to_owned();
            let product_name = format!("墨痕{role_name}");
            let settings_path = app.path().app_config_dir()?.join("settings.json");
            let state = DesktopState {
                role,
                role_name,
                product_name,
                settings_path,
                downloads: Arc::new(Mutex::new(HashMap::new())),
                client: reqwest::Client::builder()
                    .connect_timeout(Duration::from_secs(15))
                    .build()?,
            };
            app.manage(state.clone());
            app.set_menu(build_menu(app.handle(), &state)?)?;
            let settings = read_settings(&state.settings_path);
            if settings.server_url.is_empty() {
                create_setup_window(app.handle(), &state)?;
            } else {
                create_main_window(app.handle(), &state, &settings.server_url)?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            test_server,
            save_server,
            get_saved_credentials,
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
    use super::{allowed_download_endpoint, normalize_server_url, safe_file_name};

    #[test]
    fn server_address_is_normalized_and_rejects_embedded_credentials() {
        assert_eq!(
            normalize_server_url("  nas.example:34567/?ignored=1#section ").unwrap(),
            "http://nas.example:34567"
        );
        assert_eq!(
            normalize_server_url("https://nas.example/").unwrap(),
            "https://nas.example"
        );
        assert_eq!(
            normalize_server_url("HTTPS://nas.example/").unwrap(),
            "https://nas.example"
        );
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
