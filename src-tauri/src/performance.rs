use std::{
    collections::VecDeque,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use opentelemetry::{
    trace::{Span as _, SpanBuilder, Tracer as _, TracerProvider as _},
    Context, KeyValue,
};
use opentelemetry_proto::{
    tonic::trace::v1::TracesData,
    transform::{
        common::tonic::ResourceAttributesWithSchema,
        trace::tonic::group_spans_by_resource_and_scope,
    },
};
use opentelemetry_sdk::{
    error::OTelSdkResult,
    trace::{Sampler, SdkTracer, SdkTracerProvider, Span, SpanData, SpanProcessor},
    Resource,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const WINDOW: Duration = Duration::from_secs(600);
const SAMPLE_INTERVAL: Duration = Duration::from_secs(5);
const SPAN_LIMIT: usize = 2048;
const SAMPLE_LIMIT: usize = 120;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Operation {
    TaskSwitch,
    ChatOpen,
    CodexFirstText,
    CodexNoText,
    CodexStartFailed,
}

impl Operation {
    fn name(self) -> &'static str {
        match self {
            Self::TaskSwitch => "lotse.ui.task_switch.frame",
            Self::ChatOpen => "lotse.ui.task_chat_open.frame",
            Self::CodexFirstText => "lotse.codex.first_text_event",
            Self::CodexNoText => "lotse.codex.finished_without_text",
            Self::CodexStartFailed => "lotse.codex.start_failed",
        }
    }
}

#[derive(Clone, Debug, Default)]
struct LocalSpans(Arc<Mutex<VecDeque<SpanData>>>);

impl SpanProcessor for LocalSpans {
    fn on_start(&self, _: &mut Span, _: &Context) {}

    fn on_end(&self, span: SpanData) {
        if let Ok(mut spans) = self.0.lock() {
            if spans.len() == SPAN_LIMIT {
                spans.pop_front();
            }
            spans.push_back(span);
        }
    }

    fn force_flush(&self) -> OTelSdkResult {
        Ok(())
    }

    fn shutdown_with_timeout(&self, _: Duration) -> OTelSdkResult {
        Ok(())
    }
}

pub struct Performance {
    tracer: SdkTracer,
    resource: Resource,
    spans: LocalSpans,
    samples: Mutex<VecDeque<ProcessSample>>,
}

impl Default for Performance {
    fn default() -> Self {
        let spans = LocalSpans::default();
        let resource = Resource::builder_empty()
            .with_service_name("lotse")
            .with_attribute(KeyValue::new("service.version", env!("CARGO_PKG_VERSION")))
            .build();
        let tracer = SdkTracerProvider::builder()
            .with_sampler(Sampler::AlwaysOn)
            .with_resource(resource.clone())
            .with_span_processor(spans.clone())
            .build()
            .tracer("lotse.performance");
        Self {
            tracer,
            resource,
            spans,
            samples: Mutex::default(),
        }
    }
}

impl Performance {
    pub fn record(&self, operation: Operation, elapsed_ms: f64) {
        let end = SystemTime::now();
        if !(0.0..=86_400_000.0).contains(&elapsed_ms) {
            return;
        }
        let Some(start) = end.checked_sub(Duration::from_secs_f64(elapsed_ms / 1000.0)) else {
            return;
        };
        self.tracer
            .build_with_context(
                SpanBuilder::from_name(operation.name()).with_start_time(start),
                &Context::new(),
            )
            .end_with_timestamp(end);
    }

    pub fn report(&self) -> Result<Report, String> {
        let now = SystemTime::now();
        let cutoff = now.checked_sub(WINDOW).unwrap_or(UNIX_EPOCH);
        let spans = self
            .spans
            .0
            .lock()
            .map_err(|_| "Cannot read performance spans")?
            .iter()
            .filter(|span| span.end_time >= cutoff)
            .cloned()
            .collect();
        let samples = self
            .samples
            .lock()
            .map_err(|_| "Cannot read process samples")?
            .iter()
            .filter(|sample| sample.at_unix_ms >= unix_ms(cutoff))
            .copied()
            .collect();
        Ok(Report {
            schema_version: 1,
            generated_at_unix_ms: unix_ms(now),
            window_seconds: WINDOW.as_secs(),
            trace_capacity: SPAN_LIMIT,
            sample_interval_seconds: SAMPLE_INTERVAL.as_secs(),
            os: std::env::consts::OS,
            arch: std::env::consts::ARCH,
            traces: TracesData {
                resource_spans: group_spans_by_resource_and_scope(
                    spans,
                    &ResourceAttributesWithSchema::from(&self.resource),
                ),
            },
            process_samples: samples,
        })
    }

    fn add_sample(&self, sample: ProcessSample) {
        if let Ok(mut samples) = self.samples.lock() {
            if samples.len() == SAMPLE_LIMIT {
                samples.pop_front();
            }
            samples.push_back(sample);
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    schema_version: u32,
    generated_at_unix_ms: u64,
    window_seconds: u64,
    trace_capacity: usize,
    sample_interval_seconds: u64,
    os: &'static str,
    arch: &'static str,
    traces: TracesData,
    process_samples: Vec<ProcessSample>,
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProcessSample {
    at_unix_ms: u64,
    lotse: Option<ProcessValues>,
    codex: Option<ProcessValues>,
    codex_generation: Option<u64>,
    active_runs: Option<usize>,
}

impl ProcessSample {
    fn local() -> Self {
        Self {
            at_unix_ms: unix_ms(SystemTime::now()),
            lotse: process_values(std::process::id()),
            codex: None,
            codex_generation: None,
            active_runs: None,
        }
    }
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProcessValues {
    resident_bytes: u64,
    cpu_time_nanos: u64,
    threads: i32,
}

fn unix_ms(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[cfg(target_os = "macos")]
fn process_values(pid: u32) -> Option<ProcessValues> {
    let mut info = std::mem::MaybeUninit::<libc::proc_taskinfo>::uninit();
    let size = std::mem::size_of::<libc::proc_taskinfo>() as libc::c_int;
    let read = unsafe {
        libc::proc_pidinfo(
            pid.try_into().ok()?,
            libc::PROC_PIDTASKINFO,
            0,
            info.as_mut_ptr().cast(),
            size,
        )
    };
    if read != size {
        return None;
    }
    let info = unsafe { info.assume_init() };
    Some(ProcessValues {
        resident_bytes: info.pti_resident_size,
        cpu_time_nanos: info.pti_total_user.saturating_add(info.pti_total_system),
        threads: info.pti_threadnum,
    })
}

#[cfg(not(target_os = "macos"))]
fn process_values(_: u32) -> Option<ProcessValues> {
    None
}

pub fn start_sampling(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(SAMPLE_INTERVAL);
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            let mut sample = ProcessSample::local();
            let agent = app.state::<crate::agent_runtime::AgentRuntime>();
            if let Some((server, active_runs)) = agent.performance_state() {
                sample.active_runs = Some(active_runs);
                if let Some((pid, generation)) = server {
                    let codex = process_values(pid);
                    if agent.performance_state().and_then(|state| state.0) == server {
                        sample.codex = codex;
                        sample.codex_generation = Some(generation);
                    }
                }
            }
            app.state::<Performance>().add_sample(sample);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_bounded_otel_spans_with_fixed_metadata() {
        let performance = Performance::default();
        performance.record(Operation::ChatOpen, 25.0);
        for _ in 0..SPAN_LIMIT - 1 {
            performance.record(Operation::TaskSwitch, 50.0);
        }
        performance.record(Operation::CodexFirstText, 125.0);
        performance.record(Operation::CodexNoText, f64::NAN);
        performance.record(Operation::CodexNoText, -1.0);

        let report = performance.report().unwrap();
        let resource = &report.traces.resource_spans[0];
        let attributes = &resource.resource.as_ref().unwrap().attributes;
        assert_eq!(
            attributes
                .iter()
                .map(|attribute| attribute.key.as_str())
                .collect::<std::collections::BTreeSet<_>>(),
            ["service.name", "service.version"].into()
        );
        let spans = &resource.scope_spans[0].spans;
        assert_eq!(spans.len(), SPAN_LIMIT);
        assert_eq!(spans[0].name, Operation::TaskSwitch.name());
        let last = spans.last().unwrap();
        assert_eq!(last.name, Operation::CodexFirstText.name());
        assert_eq!(
            last.end_time_unix_nano - last.start_time_unix_nano,
            125_000_000
        );
        assert!(spans
            .iter()
            .all(|span| span.attributes.is_empty() && span.events.is_empty()));

        let json = serde_json::to_value(report).unwrap();
        let data = &json["traces"]["resourceSpans"][0]["scopeSpans"][0]["spans"][0];
        assert_eq!(data["traceId"].as_str().unwrap().len(), 32);
        assert!(data["startTimeUnixNano"].is_string());
    }

    #[test]
    fn drops_old_spans_and_bounds_recent_process_samples() {
        let performance = Performance::default();
        let old = SystemTime::now() - WINDOW - Duration::from_secs(60);
        performance
            .tracer
            .start(Operation::TaskSwitch.name())
            .end_with_timestamp(old);
        let sample = ProcessSample {
            at_unix_ms: unix_ms(old),
            lotse: None,
            codex: None,
            codex_generation: None,
            active_runs: None,
        };
        performance.add_sample(sample);
        assert!(performance.report().unwrap().process_samples.is_empty());
        for index in 0..=SAMPLE_LIMIT {
            performance.add_sample(ProcessSample {
                at_unix_ms: unix_ms(SystemTime::now()),
                active_runs: Some(index),
                ..sample
            });
        }
        let report = performance.report().unwrap();
        assert!(report.traces.resource_spans.iter().all(|resource| resource
            .scope_spans
            .iter()
            .all(|scope| scope.spans.is_empty())));
        assert_eq!(report.process_samples.len(), SAMPLE_LIMIT);
        assert_eq!(report.process_samples[0].active_runs, Some(1));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn reads_current_process_values() {
        let local = ProcessSample::local();
        let json = serde_json::to_value(local).unwrap();
        assert!(json["activeRuns"].is_null());
        assert!(json["codexGeneration"].is_null());
        assert!(json["codex"].is_null());
        let sample = local.lotse.unwrap();
        assert!(sample.resident_bytes > 0);
        assert!(sample.cpu_time_nanos > 0);
        assert!(sample.threads > 0);
    }
}
