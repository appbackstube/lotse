use crate::{agent_id, copy_task_asset, repository_path, run_blocking, task_timestamp, AppState};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    ffi::{c_char, c_int, c_void, CStr, CString}, fs, io::ErrorKind,
    os::unix::{ffi::OsStrExt, fs::DirBuilderExt}, path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

const AUDIO_FILE: &str = "recording.m4a";
const CAPTURE_FILE: &str = "capture.mov";
const INFO_FILE: &str = "recording.json";
const TRANSCRIPT_FILE: &str = "transcript.json";
const CHANGE_EVENT: &str = "audio-recordings-changed";
static CAPTURE: Mutex<Option<Capture>> = Mutex::new(None);
#[cfg(target_arch = "aarch64")]
static SUMMARIZING: Mutex<()> = Mutex::new(());
#[cfg(not(target_arch = "aarch64"))]
const UNSUPPORTED: &str = "Local transcription requires Apple Silicon and macOS 26 or later.";

type SampleCallback = unsafe extern "C" fn(usize, *const c_void, c_int, f64);

extern "C" {
    fn lotse_audio_start(path: *const c_char, transcription: usize, sample: Option<SampleCallback>) -> *const c_char;
    fn lotse_audio_stop(interrupted: *mut c_int) -> *const c_char;
    fn lotse_audio_export(source: *const c_char, target: *const c_char, offset: f64, length: f64, duration: *mut f64) -> *const c_char;
}

#[cfg(target_arch = "aarch64")]
extern "C" {
    fn lotse_transcription_locales(output: *mut *mut c_char) -> *mut c_char;
    fn lotse_transcription_start(language: *const c_char, output: *mut usize) -> *mut c_char;
    fn lotse_transcription_sample(handle: usize, sample: *const c_void, microphone: c_int, offset: f64);
    fn lotse_transcription_read(handle: usize, finish: c_int, output: *mut *mut c_char) -> *mut c_char;
    fn lotse_transcription_summarize(transcript: *const c_char, language: *const c_char, output: *mut *mut c_char) -> *mut c_char;
}

#[cfg(target_arch = "aarch64")]
const SAMPLE: Option<SampleCallback> = Some(lotse_transcription_sample);
#[cfg(not(target_arch = "aarch64"))]
const SAMPLE: Option<SampleCallback> = None;

struct Capture {
    owner: String,
    directory: PathBuf,
    id: String,
    started_at: u64,
    transcription: usize,
    language: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Segment {
    start_ms: u64,
    source: String,
    text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    provisional: Option<bool>,
}

#[derive(Default, Deserialize, Serialize)]
pub(crate) struct Transcript {
    segments: Vec<Segment>,
    warning: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Recording {
    id: String,
    title: String,
    started_at: u64,
    duration_ms: u64,
    summary: Option<String>,
    #[serde(default)]
    language: Option<String>,
    #[serde(default)]
    has_transcript: bool,
    #[serde(default)]
    interrupted: bool,
    #[serde(default)]
    needs_export: bool,
}

#[cfg(target_arch = "aarch64")]
fn owned_native(pointer: *mut c_char) -> Option<String> {
    if pointer.is_null() { return None; }
    let text = unsafe { CStr::from_ptr(pointer) }.to_string_lossy().into_owned();
    unsafe { libc::free(pointer.cast()) };
    Some(text)
}

#[cfg(target_arch = "aarch64")]
fn native_text(call: impl FnOnce(*mut *mut c_char) -> *mut c_char) -> Result<String, String> {
    let mut output = std::ptr::null_mut();
    let error = owned_native(call(&mut output));
    let text = owned_native(output);
    if let Some(error) = error { return Err(error); }
    text.ok_or_else(|| "Apple's local model did not return a result.".into())
}

fn local_transcription<T: for<'de> Deserialize<'de>>(handle: Option<(usize, bool)>) -> Result<T, String> {
    #[cfg(target_arch = "aarch64")]
    {
        let text = native_text(|output| unsafe {
            match handle {
                Some((handle, finish)) => lotse_transcription_read(handle, c_int::from(finish), output),
                None => lotse_transcription_locales(output),
            }
        })?;
        serde_json::from_str(&text).map_err(|error| error.to_string())
    }
    #[cfg(not(target_arch = "aarch64"))]
    { let _ = handle; Err(UNSUPPORTED.into()) }
}

fn start_transcription(language: &str) -> Result<usize, String> {
    #[cfg(target_arch = "aarch64")]
    {
        let language = CString::new(language).map_err(|_| "Invalid transcription language.")?;
        let mut handle = 0;
        if let Some(error) = owned_native(unsafe { lotse_transcription_start(language.as_ptr(), &mut handle) }) { return Err(error); }
        Ok(handle)
    }
    #[cfg(not(target_arch = "aarch64"))]
    { let _ = language; Err(UNSUPPORTED.into()) }
}

#[tauri::command]
pub(crate) async fn audio_recording_languages() -> Result<Vec<String>, String> {
    run_blocking(|| local_transcription(None)).await
}

#[tauri::command]
pub(crate) async fn live_audio_transcript(window: WebviewWindow) -> Result<Transcript, String> {
    let owner = window.label().to_owned();
    run_blocking(move || {
        let active = capture_lock()?;
        let capture = active.as_ref().filter(|capture| capture.owner == owner).ok_or("No audio recording is running in this window.")?;
        local_transcription(Some((capture.transcription, false)))
    }).await
}

fn recording_directory(app: &AppHandle, root: &Path) -> Result<PathBuf, String> {
    let repository = format!("{:x}", Sha256::digest(root.as_os_str().as_bytes()));
    Ok(app.path().app_data_dir().map_err(|error| error.to_string())?.join("audio-recordings").join(repository))
}

fn valid_id(id: &str) -> bool {
    let mut parts = id.split('-');
    parts.next() == Some("agent") && parts.clone().count() == 3
        && parts.all(|part| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit()))
}

fn capture_lock() -> Result<MutexGuard<'static, Option<Capture>>, String> {
    CAPTURE.try_lock().map_err(|_| "An audio recording is being prepared or finalized.".into())
}

fn check_native(error: *const c_char) -> Result<(), String> {
    if error.is_null() { return Ok(()); }
    Err(unsafe { CStr::from_ptr(error) }.to_string_lossy().into_owned())
}

fn native_path(path: &Path) -> Result<CString, String> {
    CString::new(path.as_os_str().as_bytes()).map_err(|_| "Invalid recording path.".into())
}

fn export(source: &Path, target: &Path, offset: f64, length: f64) -> Result<f64, String> {
    let source = native_path(source)?;
    let target = native_path(target)?;
    let mut duration = 0.0;
    check_native(unsafe { lotse_audio_export(source.as_ptr(), target.as_ptr(), offset, length, &mut duration) })?;
    Ok(duration)
}

fn read_recording(directory: &Path) -> Result<Recording, String> {
    let info = fs::read(directory.join(INFO_FILE)).map_err(|error| format!("Could not read the recording: {error}"))?;
    serde_json::from_slice(&info).map_err(|error| format!("Invalid recording information: {error}"))
}

fn write_recording(directory: &Path, recording: &Recording) -> Result<(), String> {
    let data = serde_json::to_vec(recording).map_err(|error| error.to_string())?;
    let pending = directory.join("recording.json.tmp");
    fs::write(&pending, data).and_then(|_| fs::rename(pending, directory.join(INFO_FILE)))
        .map_err(|error| format!("Could not save recording information: {error}"))
}

fn stored_recording(directory: PathBuf, id: &str) -> Result<PathBuf, String> {
    if !valid_id(id) { return Err("Invalid recording ID.".into()); }
    let path = directory.join(id);
    if !path.join(INFO_FILE).is_file() { return Err("Recording not found.".into()); }
    Ok(path)
}

#[tauri::command]
pub(crate) async fn list_audio_recordings(app: AppHandle, window: WebviewWindow, state: State<'_, AppState>) -> Result<Vec<Recording>, String> {
    let directory = recording_directory(&app, &repository_path(&state, &window)?)?;
    run_blocking(move || {
        let entries = match fs::read_dir(directory) {
            Ok(entries) => entries,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(format!("Could not list audio recordings: {error}")),
        };
        let mut recordings = Vec::new();
        for entry in entries {
            let entry = entry.map_err(|error| error.to_string())?;
            if entry.file_name().to_str().is_some_and(valid_id) {
                match read_recording(&entry.path()) {
                    Ok(recording) => recordings.push(recording),
                    Err(error) if entry.path().join(INFO_FILE).is_file() => return Err(error),
                    Err(_) => {},
                }
            }
        }
        recordings.sort_by_key(|recording| std::cmp::Reverse(recording.started_at));
        Ok(recordings)
    }).await
}

#[tauri::command]
pub(crate) async fn start_audio_recording(language: String, app: AppHandle, window: WebviewWindow, state: State<'_, AppState>) -> Result<u64, String> {
    let directory = recording_directory(&app, &repository_path(&state, &window)?)?;
    let owner = window.label().to_owned();
    run_blocking(move || {
        let mut capture = capture_lock()?;
        if capture.is_some() { return Err("An audio recording is already running.".into()); }
        let id = agent_id()?;
        let pending = directory.join(format!(".{id}"));
        let source = native_path(&pending.join(CAPTURE_FILE))?;
        let started_at = task_timestamp()?;
        let transcription = start_transcription(&language)?;
        if let Err(error) = fs::DirBuilder::new().recursive(true).mode(0o700).create(&pending) {
            let _ = local_transcription::<Transcript>(Some((transcription, true)));
            return Err(error.to_string());
        }
        if let Err(error) = check_native(unsafe { lotse_audio_start(source.as_ptr(), transcription, SAMPLE) }) {
            let _ = local_transcription::<Transcript>(Some((transcription, true)));
            let _ = fs::remove_dir_all(&pending);
            return Err(error);
        }
        let started_at = task_timestamp().unwrap_or(started_at);
        *capture = Some(Capture { owner, directory, id, started_at, transcription, language: Some(language) });
        Ok(started_at)
    }).await
}

fn stop_capture(capture: &Capture) -> Result<bool, String> {
    let mut interrupted = 0;
    if let Err(error) = check_native(unsafe { lotse_audio_stop(&mut interrupted) }) {
        let _ = local_transcription::<Transcript>(Some((capture.transcription, true)));
        let _ = fs::remove_dir_all(capture.directory.join(format!(".{}", capture.id)));
        return Err(error);
    }
    Ok(interrupted != 0)
}

fn finish_transcript(capture: &Capture) -> Transcript {
    local_transcription(Some((capture.transcription, true)))
        .unwrap_or_else(|warning| Transcript { warning: Some(warning), ..Transcript::default() })
}

fn finish_capture(capture: &Capture, interrupted: bool, transcript: Transcript) -> Result<(PathBuf, Recording), String> {
    let pending = capture.directory.join(format!(".{}", capture.id));
    let data = serde_json::to_vec(&transcript).map_err(|error| error.to_string())?;
    fs::write(pending.join(TRANSCRIPT_FILE), data).map_err(|error| format!("Could not save the transcript: {error}"))?;
    let duration = export(&pending.join(CAPTURE_FILE), &pending.join(AUDIO_FILE), 0.0, 0.0).ok();
    publish_capture(capture, interrupted, pending, duration)
}

fn publish_capture(capture: &Capture, interrupted: bool, pending: PathBuf, duration: Option<f64>) -> Result<(PathBuf, Recording), String> {
    let recording = Recording {
        id: capture.id.clone(), title: "Audio recording".into(), started_at: capture.started_at,
        duration_ms: duration.map_or(0, |seconds| (seconds * 1000.0).ceil() as u64),
        summary: None, language: capture.language.clone(), has_transcript: pending.join(TRANSCRIPT_FILE).is_file(),
        interrupted, needs_export: duration.is_none(),
    };
    if recording.needs_export { let _ = fs::remove_file(pending.join(AUDIO_FILE)); }
    write_recording(&pending, &recording)?;
    let destination = capture.directory.join(&capture.id);
    fs::rename(pending, &destination).map_err(|error| format!("Could not save the audio file: {error}"))?;
    if !recording.needs_export { let _ = fs::remove_file(destination.join(CAPTURE_FILE)); }
    Ok((destination, recording))
}

fn read_transcript(directory: &Path) -> Result<Transcript, String> {
    let data = fs::read(directory.join(TRANSCRIPT_FILE)).map_err(|error| format!("Could not read the transcript: {error}"))?;
    serde_json::from_slice(&data).map_err(|error| format!("Invalid saved transcript: {error}"))
}

#[tauri::command]
pub(crate) async fn get_audio_transcript(id: String, app: AppHandle, window: WebviewWindow, state: State<'_, AppState>) -> Result<Transcript, String> {
    let root = recording_directory(&app, &repository_path(&state, &window)?)?;
    run_blocking(move || read_transcript(&stored_recording(root, &id)?)).await
}

fn generate_summary(app: &AppHandle, directory: &Path) -> Result<(), String> {
    #[cfg(target_arch = "aarch64")]
    {
        use std::fmt::Write;
        let _guard = SUMMARIZING.try_lock().map_err(|_| "A recording summary is already being generated. Try again when it finishes.")?;
        let mut recording = read_recording(directory)?;
        let transcript = read_transcript(directory)?;
        if transcript.segments.is_empty() { return Err("No speech was found in the recording.".into()); }
        let mut text = String::new();
        for segment in transcript.segments {
            let _ = writeln!(text, "[{}] {}", segment.source, segment.text);
        }
        let text = CString::new(text.replace('\0', "")).map_err(|_| "Invalid transcript.")?;
        let language = CString::new(recording.language.as_deref().ok_or("No transcript language was saved.")?)
            .map_err(|_| "Invalid transcript language.")?;
        let summary = native_text(|output| unsafe { lotse_transcription_summarize(text.as_ptr(), language.as_ptr(), output) })?;
        recording.summary = Some(summary);
        write_recording(directory, &recording)?;
        let _ = app.emit(CHANGE_EVENT, ());
        Ok(())
    }
    #[cfg(not(target_arch = "aarch64"))]
    { let _ = (app, directory); Err(UNSUPPORTED.into()) }
}

#[tauri::command]
pub(crate) async fn regenerate_audio_summary(id: String, app: AppHandle, window: WebviewWindow, state: State<'_, AppState>) -> Result<(), String> {
    let root = recording_directory(&app, &repository_path(&state, &window)?)?;
    run_blocking(move || generate_summary(&app, &stored_recording(root, &id)?)).await
}

#[tauri::command]
pub(crate) async fn stop_audio_recording(app: AppHandle, window: WebviewWindow) -> Result<bool, String> {
    let owner = window.label().to_owned();
    run_blocking(move || {
        let mut active = CAPTURE.lock().map_err(|_| "Audio recording state is unavailable.")?;
        if active.as_ref().is_none_or(|capture| capture.owner != owner) { return Err("No audio recording is running in this window.".into()); }
        let capture = active.take().ok_or("No audio recording is running.")?;
        let interrupted = stop_capture(&capture)?;
        let transcript = finish_transcript(&capture);
        drop(active);
        let (directory, recording) = finish_capture(&capture, interrupted, transcript)?;
        let _ = app.emit(CHANGE_EVENT, ());
        let summary = generate_summary(&app, &directory);
        if !directory.is_dir() { return Ok(interrupted); }
        if recording.needs_export { return Err("The audio export failed. Open the saved recording and choose Download audio to retry.".into()); }
        summary.map_err(|error| format!("Recording and transcript saved, but no summary was generated: {error}"))?;
        Ok(interrupted)
    }).await
}

pub(crate) fn close_window(app: &AppHandle, owner: &str) {
    let app = app.clone();
    let owner = owner.to_owned();
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(mut active) = CAPTURE.lock() else { return; };
        if active.as_ref().is_none_or(|capture| capture.owner != owner) { return; }
        let Some(capture) = active.take() else { return; };
        let Ok(interrupted) = stop_capture(&capture) else { return; };
        let transcript = finish_transcript(&capture);
        drop(active);
        let Ok((directory, _)) = finish_capture(&capture, interrupted, transcript) else { return; };
        let _ = app.emit(CHANGE_EVENT, ());
        let _ = generate_summary(&app, &directory);
    });
}

#[tauri::command]
pub(crate) async fn download_audio_recording(id: String, app: AppHandle, window: WebviewWindow, state: State<'_, AppState>) -> Result<(), String> {
    let root = recording_directory(&app, &repository_path(&state, &window)?)?;
    run_blocking(move || {
        let directory = stored_recording(root, &id)?;
        let Some(destination) = app.dialog().file().set_parent(&window).set_file_name(AUDIO_FILE).add_filter("M4A audio", &["m4a"]).blocking_save_file() else { return Ok(()); };
        let destination = destination.into_path().map_err(|error| error.to_string())?;
        if !read_recording(&directory)?.needs_export { return copy_task_asset(&directory.join(AUDIO_FILE), &destination); }
        let retry = directory.join(format!(".export-{}.m4a", agent_id()?));
        let result = export(&directory.join(CAPTURE_FILE), &retry, 0.0, 0.0)
            .and_then(|_| copy_task_asset(&retry, &destination));
        let _ = fs::remove_file(retry);
        result
    }).await
}

#[tauri::command]
pub(crate) async fn delete_audio_recording(id: String, app: AppHandle, window: WebviewWindow, state: State<'_, AppState>) -> Result<(), String> {
    let root = recording_directory(&app, &repository_path(&state, &window)?)?;
    run_blocking(move || {
        let directory = stored_recording(root, &id)?;
        let deleted = directory.with_file_name(format!(".deleted-{id}"));
        fs::rename(&directory, &deleted).map_err(|error| format!("Could not remove the recording: {error}"))?;
        let _ = app.emit(CHANGE_EVENT, ());
        fs::remove_dir_all(deleted).map_err(|error| format!("Could not delete the recording files: {error}"))
    }).await
}

#[cfg(test)]
mod tests {
    use super::{agent_id, fs, publish_capture, read_recording, read_transcript, stored_recording, valid_id, Capture, AUDIO_FILE, CAPTURE_FILE, TRANSCRIPT_FILE};

    #[test]
    fn recording_ids_cannot_address_files_outside_the_repository_folder() {
        assert!(valid_id("agent-123-456-7"));
        for id in ["../agent-123-456-7", "agent-123-456-7/..", ".agent-123-456-7", "agent-123-456-", "agent-123-456-7-8"] {
            assert!(!valid_id(id), "accepted invalid ID {id}");
        }
    }

    #[test]
    fn failed_export_keeps_the_source_accessible_in_recording_history() {
        let id = agent_id().unwrap();
        let directory = std::env::temp_dir().join(format!("lotse-audio-test-{id}"));
        let pending = directory.join(format!(".{id}"));
        fs::create_dir_all(&pending).unwrap();
        let capture = Capture { owner: String::new(), directory: directory.clone(), id, started_at: 1, transcription: 0, language: None };
        fs::write(pending.join(CAPTURE_FILE), b"two tracks").unwrap();
        fs::write(pending.join(AUDIO_FILE), b"incomplete export").unwrap();
        fs::write(pending.join(TRANSCRIPT_FILE), br#"{"segments":[{"startMs":900,"source":"Microphone","text":"Hello"},{"startMs":1800,"source":"System audio","text":"Hi"}]}"#).unwrap();

        let result = publish_capture(&capture, true, pending, None).and_then(|_| {
            let stored = stored_recording(directory.clone(), &capture.id)?;
            let recording = read_recording(&stored)?;
            let source = fs::read(stored.join(CAPTURE_FILE)).map_err(|error| error.to_string())?;
            let transcript = read_transcript(&stored)?;
            assert!(recording.has_transcript);
            assert_eq!(transcript.segments.iter().map(|segment| (segment.start_ms, segment.source.as_str())).collect::<Vec<_>>(), [(900, "Microphone"), (1800, "System audio")]);
            Ok((recording.needs_export, recording.interrupted, source, stored.join(AUDIO_FILE).exists()))
        });
        fs::remove_dir_all(directory).unwrap();

        assert_eq!(result.unwrap(), (true, true, b"two tracks".to_vec(), false));
    }

    #[test]
    fn recordings_without_a_saved_transcript_remain_readable() {
        let recording: super::Recording = serde_json::from_str(r#"{"id":"agent-1-2-3","title":"Audio recording","startedAt":1,"durationMs":2000,"summary":"Existing summary"}"#).unwrap();
        assert_eq!(recording.summary.as_deref(), Some("Existing summary"));
        assert!(!recording.has_transcript);
    }
}
