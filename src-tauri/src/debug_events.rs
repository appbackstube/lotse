use serde::{Deserialize, Serialize};
use std::{
    net::{Ipv4Addr, Ipv6Addr, SocketAddr},
    sync::{OnceLock, atomic::{AtomicBool, Ordering}},
    time::Duration,
};
use tauri::{AppHandle, Manager};

pub const ENABLED_KEY: &str = "chaoticreview.debug-events";
const ENDPOINT: &str = "http://localhost:3001/api/events";

#[derive(Default)]
pub struct DebugEvents(AtomicBool);

impl DebugEvents {
    pub fn set_enabled(&self, value: Option<&str>) {
        self.0.store(value == Some("true"), Ordering::Relaxed);
    }
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    User,
    System,
    Agent,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MessageEvent<'a> {
    timestamp: String,
    session_id: &'a str,
    event_name: &'static str,
    role: Role,
    message: &'a str,
}

impl<'a> MessageEvent<'a> {
    fn new(session_id: &'a str, role: Role, message: &'a str) -> Self {
        Self { timestamp: jiff::Timestamp::now().to_string(), session_id, event_name: "chat_message", role, message }
    }
}

#[derive(Serialize)]
#[serde(tag = "eventName")]
pub enum Lifecycle<'a> {
    #[serde(rename = "chat_thread_created")]
    ThreadCreated,
    #[serde(rename = "chat_thread_resumed")]
    ThreadResumed,
    #[serde(rename = "chat_turn_started")]
    TurnStarted { #[serde(rename = "requestId")] request_id: &'a str },
    #[serde(rename = "chat_turn_finished", rename_all = "camelCase")]
    TurnFinished {
        request_id: &'a str,
        duration_ms: u64,
        #[serde(flatten)]
        outcome: TurnOutcome,
    },
}

#[derive(Serialize)]
#[serde(tag = "outcome", rename_all = "lowercase", rename_all_fields = "camelCase")]
pub enum TurnOutcome {
    Completed,
    Cancelled,
    Failed { error_kind: &'static str },
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum JevSource {
    Task,
    Workspace,
    Preview,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JevContext {
    pub source: JevSource,
    pub thread_id: Option<String>,
    request_id: Option<String>,
    threshold: f64,
    round: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
pub enum JevErrorKind {
    InvalidContext,
    Credentials,
    MissingKey,
    ClientSetup,
    Timeout,
    Transport,
    HttpStatus,
    ResponseRead,
    ResponseTooLarge,
    InvalidJson,
    InvalidVerdict,
    BackgroundTask,
}

#[derive(Serialize)]
#[serde(tag = "outcome", rename_all = "lowercase", rename_all_fields = "camelCase")]
pub enum JevOutcome<'a> {
    Received { choice: &'a str, confidence: Option<f64> },
    Failed { error_kind: JevErrorKind },
}

#[derive(Serialize)]
#[serde(tag = "eventName")]
pub enum JevEvent<'a> {
    #[serde(rename = "jev_check_started")]
    Started,
    #[serde(rename = "jev_check_finished", rename_all = "camelCase")]
    Finished {
        duration_ms: u64,
        #[serde(skip_serializing_if = "Option::is_none")]
        http_status: Option<u16>,
        #[serde(flatten)]
        outcome: JevOutcome<'a>,
    },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JevEnvelope<'a> {
    timestamp: String,
    session_id: &'a str,
    check_id: &'a str,
    source: &'a JevSource,
    #[serde(skip_serializing_if = "Option::is_none")]
    request_id: Option<&'a str>,
    model: &'static str,
    threshold: f64,
    round: u32,
    #[serde(flatten)]
    event: JevEvent<'a>,
}

impl<'a> JevEnvelope<'a> {
    fn new(session_id: &'a str, check_id: &'a str, model: &'static str, context: &'a JevContext, event: JevEvent<'a>) -> Self {
        Self {
            timestamp: jiff::Timestamp::now().to_string(),
            session_id,
            check_id,
            source: &context.source,
            request_id: context.request_id.as_deref(),
            model,
            threshold: context.threshold,
            round: context.round,
            event,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LifecycleEvent<'a> {
    timestamp: String,
    session_id: &'a str,
    #[serde(flatten)]
    event: Lifecycle<'a>,
}

impl<'a> LifecycleEvent<'a> {
    fn new(session_id: &'a str, event: Lifecycle<'a>) -> Self {
        Self { timestamp: jiff::Timestamp::now().to_string(), session_id, event }
    }
}

pub fn report(app: &AppHandle, thread_id: &str, role: Role, message: &str) {
    send(app, thread_id, || MessageEvent::new(thread_id, role, message));
}

pub fn report_lifecycle(app: &AppHandle, thread_id: &str, event: Lifecycle<'_>) {
    send(app, thread_id, || LifecycleEvent::new(thread_id, event));
}

pub fn report_jev(app: &AppHandle, check_id: &str, model: &'static str, context: &JevContext, event: JevEvent<'_>) {
    let session_id = jev_session_id(context, check_id);
    send(app, session_id, || JevEnvelope::new(session_id, check_id, model, context, event));
}

fn jev_session_id<'a>(context: &'a JevContext, check_id: &'a str) -> &'a str {
    context.thread_id.as_deref().filter(|id| !id.is_empty()).unwrap_or(check_id)
}

fn send<Event: Serialize>(app: &AppHandle, thread_id: &str, event: impl FnOnce() -> Event) {
    if thread_id.is_empty() || !app.try_state::<DebugEvents>().is_some_and(|settings| settings.0.load(Ordering::Relaxed)) {
        return;
    }
    let Ok(payload) = serde_json::to_vec(&event()) else { return };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if !app.state::<DebugEvents>().0.load(Ordering::Relaxed) { return; }
        static CLIENT: OnceLock<Option<reqwest::Client>> = OnceLock::new();
        let client = CLIENT.get_or_init(|| reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .retry(reqwest::retry::never())
            .resolve_to_addrs("localhost", &[
                SocketAddr::from((Ipv4Addr::LOCALHOST, 3001)),
                SocketAddr::from((Ipv6Addr::LOCALHOST, 3001)),
            ])
            .timeout(Duration::from_secs(2))
            .build().ok());
        if let Some(client) = client {
            let _ = client.post(ENDPOINT).header(reqwest::header::CONTENT_TYPE, "application/json").body(payload).send().await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn jev_events_match_the_metadata_only_collector_contract() {
        let context: JevContext = serde_json::from_value(json!({
            "source": "task", "threadId": "thread-123", "requestId": "turn-123",
            "threshold": 0.8, "round": 1,
        })).unwrap();
        let preview: JevContext = serde_json::from_value(json!({
            "source": "preview", "threshold": 0.8, "round": 0,
        })).unwrap();
        let check_id = "jev-123";
        let model = "typesafe/jev-1.16";
        let payload = |context, event| {
            let session_id = jev_session_id(context, check_id);
            let mut value = serde_json::to_value(JevEnvelope::new(session_id, check_id, model, context, event)).unwrap();
            let timestamp = value.as_object_mut().unwrap().remove("timestamp").unwrap();
            assert!(timestamp.as_str().unwrap().parse::<jiff::Timestamp>().is_ok());
            value
        };
        let started = payload(&context, JevEvent::Started);
        assert_eq!(started, json!({
            "eventName": "jev_check_started", "sessionId": "thread-123", "checkId": check_id,
            "requestId": "turn-123", "source": "task", "model": model, "threshold": 0.8, "round": 1,
        }));
        let finished = payload(&context, JevEvent::Finished {
            duration_ms: 142, http_status: Some(200),
            outcome: JevOutcome::Received { choice: "continue", confidence: Some(0.9) },
        });
        assert_eq!(finished, json!({
            "eventName": "jev_check_finished", "sessionId": "thread-123", "checkId": check_id,
            "requestId": "turn-123", "source": "task", "model": model, "threshold": 0.8, "round": 1,
            "durationMs": 142, "httpStatus": 200, "outcome": "received", "choice": "continue", "confidence": 0.9,
        }));
        assert_eq!(payload(&preview, JevEvent::Finished {
            duration_ms: 0, http_status: None,
            outcome: JevOutcome::Failed { error_kind: JevErrorKind::MissingKey },
        }), json!({
            "eventName": "jev_check_finished", "sessionId": check_id, "checkId": check_id,
            "source": "preview", "model": model, "threshold": 0.8, "round": 0,
            "durationMs": 0, "outcome": "failed", "errorKind": "missing_key",
        }));
    }

    #[test]
    fn debug_events_require_explicit_opt_in() {
        let settings = DebugEvents::default();
        assert!(!settings.0.load(Ordering::Relaxed));
        settings.set_enabled(Some("true"));
        assert!(settings.0.load(Ordering::Relaxed));
        settings.set_enabled(Some("false"));
        assert!(!settings.0.load(Ordering::Relaxed));
    }

    #[test]
    fn chat_messages_match_the_collector_contract() {
        for (role, expected) in [(Role::User, "user"), (Role::System, "system"), (Role::Agent, "agent")] {
            let payload = serde_json::to_value(MessageEvent::new("thread-123", role, "Example\nmessage")).unwrap();
            assert!(payload["timestamp"].as_str().unwrap().parse::<jiff::Timestamp>().is_ok());
            assert_eq!(payload["sessionId"], "thread-123");
            assert_eq!(payload["eventName"], "chat_message");
            assert_eq!(payload["role"], expected);
            assert_eq!(payload["message"], "Example\nmessage");
            assert_eq!(payload.as_object().unwrap().len(), 5);
        }
    }

    #[test]
    fn chat_lifecycle_events_send_only_metadata() {
        for (event, name, request_id) in [
            (Lifecycle::ThreadCreated, "chat_thread_created", None),
            (Lifecycle::ThreadResumed, "chat_thread_resumed", None),
            (Lifecycle::TurnStarted { request_id: "request-123" }, "chat_turn_started", Some("request-123")),
        ] {
            let mut payload = serde_json::to_value(LifecycleEvent::new("thread-123", event)).unwrap();
            let fields = payload.as_object_mut().unwrap();
            assert!(fields.remove("timestamp").unwrap().as_str().unwrap().parse::<jiff::Timestamp>().is_ok());
            assert_eq!(fields.remove("sessionId").unwrap(), "thread-123");
            assert_eq!(fields.remove("eventName").unwrap(), name);
            assert_eq!(fields.remove("requestId"), request_id.map(serde_json::Value::from));
            assert!(fields.is_empty());
        }
    }

    #[test]
    fn chat_turn_finished_matches_the_collector_contract() {
        for (outcome, name, error_kind) in [
            (TurnOutcome::Completed, "completed", None),
            (TurnOutcome::Cancelled, "cancelled", None),
            (TurnOutcome::Failed { error_kind: "turn_start" }, "failed", Some("turn_start")),
        ] {
            let mut payload = serde_json::to_value(LifecycleEvent::new("thread-123", Lifecycle::TurnFinished {
                request_id: "request-123", duration_ms: 42, outcome,
            })).unwrap();
            let fields = payload.as_object_mut().unwrap();
            assert!(fields.remove("timestamp").unwrap().as_str().unwrap().parse::<jiff::Timestamp>().is_ok());
            assert_eq!(fields.remove("sessionId").unwrap(), "thread-123");
            assert_eq!(fields.remove("eventName").unwrap(), "chat_turn_finished");
            assert_eq!(fields.remove("requestId").unwrap(), "request-123");
            assert_eq!(fields.remove("durationMs").unwrap(), 42);
            assert_eq!(fields.remove("outcome").unwrap(), name);
            assert_eq!(fields.remove("errorKind"), error_kind.map(serde_json::Value::from));
            assert!(fields.is_empty());
        }
    }
}
