use super::{
    frontend_storage_file, read_repository_tasks, repository_path_for_label, AppState,
    FRONTEND_STORAGE_LOCK,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::Path,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

mod weekly;
use weekly::WeeklySchedule;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledRun {
    pub id: String,
    pub window_label: String,
    pub scheduled_at: u64,
    pub started_at: u64,
    pub finished_at: Option<u64>,
    pub status: String,
    pub error: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PromptSchedule {
    pub id: String,
    pub repository_root: String,
    pub task_id: String,
    pub title: String,
    pub prompt: String,
    pub run_at: u64,
    pub interval_minutes: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weekly: Option<WeeklySchedule>,
    pub enabled: bool,
    pub next_run_at: Option<u64>,
    pub run_now_requested: bool,
    pub pause_reason: Option<String>,
    pub latest_run: Option<ScheduledRun>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct CreateInput {
    task_id: String,
    title: String,
    prompt: String,
    run_at: Option<u64>,
    interval_minutes: Option<u64>,
    weekly: Option<WeeklySchedule>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct UpdateInput {
    id: String,
    title: Option<String>,
    prompt: Option<String>,
    run_at: Option<u64>,
    // null switches a recurring schedule back to one-time.
    #[serde(default, deserialize_with = "optional_update")]
    interval_minutes: Option<Option<u64>>,
    #[serde(default, deserialize_with = "optional_update")]
    weekly: Option<Option<WeeklySchedule>>,
    enabled: Option<bool>,
}

fn optional_update<'de, D: serde::Deserializer<'de>, T: Deserialize<'de>>(
    d: D,
) -> Result<Option<Option<T>>, D::Error> {
    Option::<T>::deserialize(d).map(Some)
}

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn validate_text(title: &str, prompt: &str) -> Result<(), String> {
    if title.trim().is_empty()
        || title.len() > 200
        || prompt.trim().is_empty()
        || prompt.len() > 20_000
    {
        return Err("Provide a title (up to 200 bytes) and prompt (up to 20,000 bytes).".into());
    }
    Ok(())
}

fn validate_time(run_at: u64, interval: Option<u64>, timestamp: u64) -> Result<(), String> {
    if run_at <= timestamp
        || run_at > 8_640_000_000_000_000
        || interval.is_some_and(|v| v == 0 || v > 525_600_000)
    {
        return Err("runAt must be a future Unix timestamp in milliseconds; intervalMinutes must be a positive whole number (at most 525600000).".into());
    }
    Ok(())
}

impl PromptSchedule {
    fn recurring(&self) -> bool {
        self.interval_minutes.is_some() || self.weekly.is_some()
    }

    fn running(&self) -> bool {
        self.latest_run
            .as_ref()
            .is_some_and(|r| r.status == "running")
    }

    fn claim(&mut self, timestamp: u64, window_label: &str) -> Option<ScheduledRun> {
        if self.running()
            || (!self.run_now_requested
                && (!self.enabled || self.next_run_at.is_none_or(|at| at > timestamp)))
        {
            return None;
        }
        let scheduled_at = self.next_run_at.unwrap_or(timestamp);
        let run = ScheduledRun {
            id: format!("schedule-{}-{}", self.id, super::mcp_bearer_token()),
            window_label: window_label.into(),
            scheduled_at,
            started_at: timestamp,
            finished_at: None,
            status: "running".into(),
            error: None,
        };
        self.latest_run = Some(run.clone());
        self.run_now_requested = false;
        self.pause_reason = None;
        Some(run)
    }

    fn finish(
        &mut self,
        occurrence_id: &str,
        status: &str,
        error: Option<String>,
        timestamp: u64,
    ) -> Result<(), String> {
        if !matches!(status, "completed" | "failed" | "cancelled" | "interrupted") {
            return Err("Invalid scheduled run status".into());
        }
        let recurring = self.recurring();
        let Some(run) = self
            .latest_run
            .as_mut()
            .filter(|r| r.id == occurrence_id && r.status == "running")
        else {
            return Ok(());
        };
        run.status = status.into();
        run.finished_at = Some(timestamp);
        run.error = error;
        if status == "completed" || (status == "interrupted" && recurring) {
            let advance_from = if status == "interrupted" { run.started_at } else { timestamp };
            self.next_run_at = if let Some(weekly) = &self.weekly {
                weekly.next_run(advance_from.max(run.started_at)).ok()
            } else { self.interval_minutes.and_then(|minutes| {
                let interval = minutes.checked_mul(60_000)?;
                let steps = if status == "interrupted" && advance_from < run.scheduled_at {
                    0
                } else {
                    advance_from.saturating_sub(run.scheduled_at) / interval + 1
                };
                run.scheduled_at
                    .checked_add(steps.checked_mul(interval)?)
                    .filter(|at| *at <= 8_640_000_000_000_000)
            }) };
            if self.next_run_at.is_none() {
                self.enabled = false;
            }
        } else {
            self.enabled = false;
            self.pause_reason = Some(format!("Run {status}. Inspect the task before retrying."));
        }
        Ok(())
    }

    fn interrupt(&mut self, occurrence_id: &str, reason: &str, timestamp: u64) -> Result<(), String> {
        let detail = if self.recurring() {
            " This occurrence will not be replayed automatically."
        } else {
            " Inspect the task before retrying."
        };
        self.finish(occurrence_id, "interrupted", Some(format!("{reason}{detail}")), timestamp)
    }
}

#[derive(Default)]
pub struct Scheduler(Mutex<Option<Vec<PromptSchedule>>>);

impl Scheduler {
    fn access<T>(
        &self,
        path: &Path,
        mutate: bool,
        f: impl FnOnce(&mut Vec<PromptSchedule>) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut saved = self.0.lock().map_err(|_| "Scheduler is unavailable")?;
        if saved.is_none() {
            let mut schedules: Vec<PromptSchedule> = match fs::read(path) {
                Ok(bytes) => serde_json::from_slice(&bytes)
                    .map_err(|e| format!("Schedule storage is invalid: {e}"))?,
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => vec![],
                Err(e) => return Err(format!("Cannot read schedules: {e}")),
            };
            let mut ids = std::collections::HashSet::new();
            for schedule in &schedules {
                validate_text(&schedule.title, &schedule.prompt)?;
                if !ids.insert(&schedule.id)
                    || schedule.id.is_empty()
                    || !super::valid_task_id(&schedule.task_id)
                    || schedule.run_at == 0
                    || schedule.run_at > 8_640_000_000_000_000
                    || schedule
                        .next_run_at
                        .is_some_and(|at| at == 0 || at > 8_640_000_000_000_000)
                    || schedule
                        .interval_minutes
                        .is_some_and(|v| v == 0 || v > 525_600_000)
                    || schedule.weekly.as_ref().is_some_and(|weekly| schedule.interval_minutes.is_some() || weekly.next_run(schedule.run_at).is_err())
                    || schedule.latest_run.as_ref().is_some_and(|run| {
                        !matches!(
                            run.status.as_str(),
                            "running" | "completed" | "failed" | "cancelled" | "interrupted"
                        )
                    })
                {
                    return Err("Schedule storage is invalid. The file was kept unchanged.".into());
                }
            }
            let mut recovered = false;
            for schedule in &mut schedules {
                if let Some(run) = schedule
                    .latest_run
                    .clone()
                    .filter(|r| r.status == "running")
                {
                    schedule.interrupt(&run.id, "The app closed before this run finished.", now())?;
                    recovered = true;
                }
            }
            if recovered {
                write(path, &schedules)?;
            }
            *saved = Some(schedules);
        }
        let mut next = saved.as_ref().unwrap().clone();
        let result = f(&mut next)?;
        if mutate && saved.as_ref() != Some(&next) {
            write(path, &next)?;
            *saved = Some(next);
        }
        Ok(result)
    }
}

fn write(path: &Path, schedules: &[PromptSchedule]) -> Result<(), String> {
    fs::create_dir_all(path.parent().ok_or("Invalid schedule path")?).map_err(|e| e.to_string())?;
    let temporary = path.with_extension("json.tmp");
    fs::write(
        &temporary,
        serde_json::to_vec_pretty(schedules).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("Cannot save schedules: {e}"))?;
    fs::rename(temporary, path).map_err(|e| format!("Cannot finish saving schedules: {e}"))
}

fn access<T>(
    app: &AppHandle,
    mutate: bool,
    f: impl FnOnce(&mut Vec<PromptSchedule>) -> Result<T, String>,
) -> Result<T, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("prompt-schedules.json");
    let result = app.state::<Scheduler>().access(&path, mutate, f)?;
    if mutate {
        let _ = app.emit("prompt-schedules-changed", ());
    }
    Ok(result)
}

fn root(app: &AppHandle, label: &str) -> Result<String, String> {
    Ok(repository_path_for_label(&app.state::<AppState>(), label)?
        .to_string_lossy()
        .into_owned())
}

fn tasks(app: &AppHandle, root: &str) -> Result<HashMap<String, bool>, String> {
    let _guard = FRONTEND_STORAGE_LOCK.lock().map_err(|e| e.to_string())?;
    let value: Value = serde_json::from_str(
        read_repository_tasks(&frontend_storage_file(app)?, root)?.as_deref().unwrap_or("[]"),
    ).map_err(|e| format!("Task storage is invalid: {e}"))?;
    let items = &value;
    items
        .as_array()
        .ok_or("Task storage is invalid")?
        .iter()
        .map(|task| {
            Ok((
                task.get("id")
                    .and_then(Value::as_str)
                    .ok_or("Invalid task ID")?
                    .to_owned(),
                task.get("completed")
                    .and_then(Value::as_bool)
                    .ok_or("Invalid task completion state")?,
            ))
        })
        .collect()
}

fn eligible(tasks: &HashMap<String, bool>, task_id: &str) -> Result<(), String> {
    match tasks.get(task_id) {
        Some(false) => Ok(()),
        Some(true) => Err("Task is Done. Reopen it before resuming its schedules.".into()),
        None => Err("Task no longer exists in this repository.".into()),
    }
}

fn find<'a>(
    schedules: &'a mut [PromptSchedule],
    root: &str,
    id: &str,
) -> Result<&'a mut PromptSchedule, String> {
    schedules
        .iter_mut()
        .find(|s| s.repository_root == root && s.id == id)
        .ok_or_else(|| "Schedule not found in this repository".into())
}

fn reconcile(schedules: &mut [PromptSchedule], root: &str, tasks: &HashMap<String, bool>) {
    for schedule in schedules.iter_mut().filter(|s| s.repository_root == root) {
        if let Err(reason) = eligible(tasks, &schedule.task_id) {
            schedule.enabled = false;
            schedule.run_now_requested = false;
            schedule.pause_reason = Some(reason);
        } else if schedule
            .pause_reason
            .as_ref()
            .is_some_and(|reason| reason.starts_with("Task "))
        {
            schedule.pause_reason = Some("Paused. Resume to continue.".into());
        }
    }
}

pub fn call(app: &AppHandle, label: &str, name: &str, arguments: Value) -> Result<Value, String> {
    let root = root(app, label)?;
    let tasks = tasks(app, &root)?;
    access(app, true, |schedules| {
        apply(schedules, &root, &tasks, name, arguments)
    })
}

fn apply(
    schedules: &mut Vec<PromptSchedule>,
    root: &str,
    tasks: &HashMap<String, bool>,
    name: &str,
    arguments: Value,
) -> Result<Value, String> {
    reconcile(schedules, root, tasks);
    match name {
        "list_prompt_schedules" => Ok(json!(schedules
            .iter()
            .filter(|s| s.repository_root == root)
            .collect::<Vec<_>>())),
        "create_prompt_schedule" => {
            let input: CreateInput =
                serde_json::from_value(arguments).map_err(|e| format!("Invalid schedule: {e}"))?;
            eligible(tasks, &input.task_id)?;
            validate_text(&input.title, &input.prompt)?;
            let timestamp = now();
            let run_at = if let Some(weekly) = &input.weekly {
                if input.run_at.is_some() || input.interval_minutes.is_some() {
                    return Err("Weekly schedules do not use runAt or intervalMinutes.".into());
                }
                weekly.next_run(timestamp)?
            } else {
                let run_at = input.run_at.ok_or("A one-time or interval schedule requires runAt.")?;
                validate_time(run_at, input.interval_minutes, timestamp)?;
                run_at
            };
            let schedule = PromptSchedule {
                id: super::mcp_bearer_token(),
                repository_root: root.to_owned(),
                task_id: input.task_id,
                title: input.title.trim().into(),
                prompt: input.prompt.trim().into(),
                run_at,
                interval_minutes: input.interval_minutes,
                weekly: input.weekly,
                enabled: true,
                next_run_at: Some(run_at),
                run_now_requested: false,
                pause_reason: None,
                latest_run: None,
            };
            schedules.push(schedule.clone());
            Ok(json!(schedule))
        }
        "update_prompt_schedule" => {
            let input: UpdateInput = serde_json::from_value(arguments)
                .map_err(|e| format!("Invalid schedule update: {e}"))?;
            let schedule = find(schedules, root, &input.id)?;
            if schedule.running()
                && (input.run_at.is_some()
                    || input.interval_minutes.is_some()
                    || input.weekly.is_some()
                    || input.prompt.is_some())
            {
                return Err(
                    "Wait for the current scheduled run before changing its prompt or timing."
                        .into(),
                );
            }
            if let Some(title) = input.title {
                schedule.title = title.trim().into();
            }
            if let Some(prompt) = input.prompt {
                schedule.prompt = prompt.trim().into();
            }
            let was_weekly = schedule.weekly.is_some();
            if let Some(interval) = input.interval_minutes {
                schedule.interval_minutes = interval;
            }
            if let Some(weekly) = input.weekly {
                if weekly.is_some() && input.interval_minutes.is_none() {
                    schedule.interval_minutes = None;
                }
                if let Some(rule) = &weekly {
                    if schedule.weekly.as_ref() != Some(rule) {
                        let next_run_at = rule.next_run(now())?;
                        schedule.run_at = next_run_at;
                        schedule.next_run_at = Some(next_run_at);
                    }
                }
                schedule.weekly = weekly;
            }
            if schedule.weekly.is_some() && (input.run_at.is_some() || schedule.interval_minutes.is_some()) {
                return Err("Weekly schedules do not use runAt or intervalMinutes.".into());
            }
            if was_weekly && schedule.weekly.is_none() && input.run_at.is_none() {
                return Err("Choose a future runAt when switching away from a weekly schedule.".into());
            }
            if let Some(run_at) = input.run_at {
                validate_time(run_at, schedule.interval_minutes, now())?;
                schedule.run_at = run_at;
                schedule.next_run_at = Some(run_at);
            }
            validate_text(&schedule.title, &schedule.prompt)?;
            if schedule
                .interval_minutes
                .is_some_and(|v| v == 0 || v > 525_600_000)
            {
                return Err("Invalid intervalMinutes".into());
            }
            if let Some(enabled) = input.enabled {
                if enabled {
                    eligible(tasks, &schedule.task_id)?;
                    if schedule.next_run_at.is_none() {
                        return Err("This one-time schedule has finished. Set a future runAt or use Run now.".into());
                    }
                }
                schedule.enabled = enabled;
                schedule.run_now_requested = false;
                schedule.pause_reason = if enabled { None } else { Some("Paused".into()) };
            }
            Ok(json!(schedule))
        }
        "delete_prompt_schedule" => {
            let id = arguments
                .get("id")
                .and_then(Value::as_str)
                .ok_or("Provide a schedule id")?;
            if schedules
                .iter()
                .any(|schedule| schedule.id == id && schedule.repository_root != root)
            {
                return Err("Schedule not found in this repository".into());
            }
            let deleted = schedules
                .iter()
                .any(|schedule| schedule.repository_root == root && schedule.id == id);
            schedules.retain(|s| s.repository_root != root || s.id != id);
            Ok(json!({"deleted": deleted}))
        }
        _ => Err("Unknown scheduler tool".into()),
    }
}

#[tauri::command]
pub fn scheduler_list(
    app: AppHandle,
    window: WebviewWindow,
) -> Result<Vec<PromptSchedule>, String> {
    let root = root(&app, window.label())?;
    let tasks = tasks(&app, &root)?;
    // Only emit after explicit actions; polling reconciliation must not trigger another poll.
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("prompt-schedules.json");
    app.state::<Scheduler>().access(&path, true, |schedules| {
        reconcile(schedules, &root, &tasks);
        Ok(schedules
            .iter()
            .filter(|s| s.repository_root == root)
            .cloned()
            .collect())
    })
}

#[tauri::command]
pub fn scheduler_weekly_preview(weekly: WeeklySchedule) -> Result<Vec<u64>, String> {
    weekly.next_runs(now(), 3)
}

#[tauri::command]
pub fn scheduler_update(
    app: AppHandle,
    window: WebviewWindow,
    arguments: Value,
) -> Result<Value, String> {
    call(&app, window.label(), "update_prompt_schedule", arguments)
}

#[tauri::command]
pub fn scheduler_delete(
    app: AppHandle,
    window: WebviewWindow,
    id: String,
) -> Result<Value, String> {
    call(
        &app,
        window.label(),
        "delete_prompt_schedule",
        json!({"id": id}),
    )
}

#[tauri::command]
pub fn scheduler_run_now(app: AppHandle, window: WebviewWindow, id: String) -> Result<(), String> {
    let root = root(&app, window.label())?;
    let tasks = tasks(&app, &root)?;
    access(&app, true, |schedules| {
        let schedule = find(schedules, &root, &id)?;
        eligible(&tasks, &schedule.task_id)?;
        if schedule.running() {
            return Err("This schedule is already running.".into());
        }
        schedule.run_now_requested = true;
        schedule.pause_reason = None;
        Ok(())
    })
}

#[tauri::command]
pub fn scheduler_claim(
    app: AppHandle,
    window: WebviewWindow,
    id: String,
) -> Result<Option<PromptSchedule>, String> {
    let root = root(&app, window.label())?;
    let tasks = tasks(&app, &root)?;
    access(&app, true, |schedules| {
        let schedule = find(schedules, &root, &id)?;
        eligible(&tasks, &schedule.task_id)?;
        Ok(schedule
            .claim(now(), window.label())
            .map(|_| schedule.clone()))
    })
}

#[tauri::command]
pub fn scheduler_finish(
    app: AppHandle,
    window: WebviewWindow,
    id: String,
    occurrence_id: String,
    status: String,
    error: Option<String>,
) -> Result<(), String> {
    access(&app, true, |schedules| {
        if let Some(schedule) = schedules.iter_mut().find(|s| {
            s.id == id
                && s.latest_run
                    .as_ref()
                    .is_some_and(|r| r.window_label == window.label())
        }) {
            schedule.finish(&occurrence_id, &status, error, now())?;
        }
        Ok(())
    })
}

pub fn interrupt_window(app: &AppHandle, label: &str) {
    let _ = access(app, true, |schedules| {
        for schedule in schedules {
            if let Some(run) = schedule
                .latest_run
                .clone()
                .filter(|r| r.window_label == label && r.status == "running")
            {
                schedule.interrupt(&run.id, "The repository window closed or changed before the run finished.", now())?;
            }
        }
        Ok(())
    });
}

pub fn tools() -> Vec<Value> {
    let id = json!({"type":"string", "description":"Schedule ID from list_prompt_schedules"});
    let weekly = json!({"type":"object","properties":{"days":{"type":"array","minItems":1,"maxItems":7,"items":{"type":"integer","minimum":1,"maximum":7},"description":"ISO weekdays, Monday = 1"},"times":{"type":"array","minItems":1,"maxItems":1440,"items":{"type":"string","pattern":"^([01][0-9]|2[0-3]):[0-5][0-9]$"}},"timeZone":{"type":"string","description":"IANA time zone, e.g. Europe/Vienna"}},"required":["days","times","timeZone"],"additionalProperties":false});
    let weekly_update = json!({"anyOf":[weekly,{"type":"null"}]});
    let mut tools = vec![];
    for (name, description, properties, required) in [
        ("create_prompt_schedule", "Schedule a task prompt while its repository is open. Set weekly for local weekdays and times, or runAt with an optional fixed interval. Missed runs catch up once. Done tasks and failed runs pause.", json!({"taskId":{"type":"string"},"title":{"type":"string"},"prompt":{"type":"string"},"runAt":{"type":"integer","description":"Future Unix milliseconds; omit for weekly schedules"},"intervalMinutes":{"type":"integer","minimum":1},"weekly":weekly}), vec!["taskId","title","prompt"]),
        ("list_prompt_schedules", "List task prompt schedules for the current repository.", json!({}), vec![]),
        ("update_prompt_schedule", "Edit or pause/resume a task prompt schedule. Set weekly for calendar recurrence, or clear weekly with null and provide a future runAt to switch to a one-time or interval schedule. Clear intervalMinutes with null for one-time. Reopen Done tasks before resuming.", json!({"id":id,"title":{"type":"string"},"prompt":{"type":"string"},"runAt":{"type":"integer"},"intervalMinutes":{"type":["integer","null"],"minimum":1},"weekly":weekly_update,"enabled":{"type":"boolean"}}), vec!["id"]),
        ("delete_prompt_schedule", "Delete a schedule without cancelling a running agent.", json!({"id":id}), vec!["id"]),
    ] {
        tools.push(json!({"name":name,"description":description,"inputSchema":{"type":"object","properties":properties,"required":required,"additionalProperties":false}}));
    }
    tools
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    fn schedule() -> PromptSchedule {
        PromptSchedule {
            id: "example".into(),
            repository_root: "/repo".into(),
            task_id: "12345678-1234-1234-1234-123456789abc".into(),
            title: "Check build".into(),
            prompt: "Check the build again".into(),
            run_at: 100_000,
            interval_minutes: Some(1),
            weekly: None,
            enabled: true,
            next_run_at: Some(100_000),
            run_now_requested: false,
            pause_reason: None,
            latest_run: None,
        }
    }

    fn timestamp(value: &str) -> u64 {
        value.parse::<jiff::Timestamp>().unwrap().as_millisecond().try_into().unwrap()
    }

    fn vienna_weekly() -> WeeklySchedule {
        serde_json::from_value(json!({"days":[1,2,3,4,5],"times":["15:30","09:00","09:00"],"timeZone":"Europe/Vienna"})).unwrap()
    }

    #[test]
    fn weekly_preview_skips_weekends_and_keeps_wall_time_across_dst() {
        assert_eq!(vienna_weekly().next_runs(timestamp("2026-03-27T09:00:00Z"), 3).unwrap(), [
            timestamp("2026-03-27T14:30:00Z"),
            timestamp("2026-03-30T07:00:00Z"),
            timestamp("2026-03-30T13:30:00Z"),
        ]);
    }

    #[test]
    fn weekly_preview_skips_dst_gaps_and_never_repeats_a_fold() {
        let weekly: WeeklySchedule = serde_json::from_value(json!({"days":[7],"times":["02:30"],"timeZone":"Europe/Vienna"})).unwrap();
        assert_eq!(weekly.next_run(timestamp("2026-03-28T00:00:00Z")).unwrap(), timestamp("2026-04-05T00:30:00Z"));
        let runs = weekly.next_runs(timestamp("2026-10-24T00:00:00Z"), 2).unwrap();
        assert_eq!(runs, [timestamp("2026-10-25T00:30:00Z"), timestamp("2026-11-01T01:30:00Z")]);
        assert_eq!(weekly.next_run(runs[0]).unwrap(), runs[1]);
    }

    #[test]
    fn weekly_catch_up_and_early_manual_runs_do_not_shift_the_calendar() {
        let mut schedule = PromptSchedule {
            weekly: Some(vienna_weekly()), interval_minutes: None,
            next_run_at: Some(timestamp("2026-03-27T08:00:00Z")), ..schedule()
        };
        let caught_up_at = timestamp("2026-03-30T12:00:00Z");
        let run = schedule.claim(caught_up_at, "main").unwrap();
        schedule.finish(&run.id, "completed", None, caught_up_at).unwrap();
        assert_eq!(schedule.next_run_at, Some(timestamp("2026-03-30T13:30:00Z")));
        assert!(schedule.claim(caught_up_at, "main").is_none());

        schedule.run_now_requested = true;
        let manual = schedule.claim(caught_up_at, "main").unwrap();
        schedule.finish(&manual.id, "completed", None, caught_up_at).unwrap();
        assert_eq!(schedule.next_run_at, Some(timestamp("2026-03-30T13:30:00Z")));
        let started_at = timestamp("2026-03-30T13:30:00Z");
        let run = schedule.claim(started_at, "main").unwrap();
        schedule.interrupt(&run.id, "closed", started_at + 1000).unwrap();
        assert_eq!(schedule.next_run_at, Some(timestamp("2026-03-31T07:00:00Z")));
        assert!(schedule.enabled);
    }

    #[test]
    fn weekly_rules_can_be_created_edited_and_cleared() {
        let mut entries = vec![];
        let task = schedule().task_id;
        let tasks = HashMap::from([(task.clone(), false)]);
        for invalid in [
            json!({"days":[],"times":["09:00"],"timeZone":"Europe/Vienna"}),
            json!({"days":[1],"times":["24:00"],"timeZone":"Europe/Vienna"}),
            json!({"days":[1],"times":["09:00"],"timeZone":"Unknown/Zone"}),
        ] {
            assert!(apply(&mut entries, "/repo", &tasks, "create_prompt_schedule", json!({"taskId":task,"title":"Weekly","prompt":"Check","weekly":invalid})).is_err());
        }
        apply(&mut entries, "/repo", &tasks, "create_prompt_schedule", json!({"taskId":task,"title":"Weekly","prompt":"Check","weekly":vienna_weekly()})).unwrap();
        let id = entries[0].id.clone();
        let start = entries[0].next_run_at;
        apply(&mut entries, "/repo", &tasks, "update_prompt_schedule", json!({"id":id,"title":"New title","enabled":false})).unwrap();
        assert_eq!(entries[0].next_run_at, start);
        let run_at = now() + 60_000;
        apply(&mut entries, "/repo", &tasks, "update_prompt_schedule", json!({"id":id,"weekly":null,"runAt":run_at,"intervalMinutes":60})).unwrap();
        assert_eq!(entries[0].next_run_at, Some(run_at));
        assert_eq!(entries[0].interval_minutes, Some(60));
        assert!(entries[0].weekly.is_none() && !entries[0].enabled);
        apply(&mut entries, "/repo", &tasks, "update_prompt_schedule", json!({"id":id,"weekly":vienna_weekly()})).unwrap();
        assert!(entries[0].weekly.is_some() && entries[0].interval_minutes.is_none() && !entries[0].enabled);
    }

    fn temp() -> std::path::PathBuf {
        std::env::temp_dir()
            .join(format!(
                "lotse-schedules-{}",
                super::super::mcp_bearer_token()
            ))
            .join("schedules.json")
    }

    #[test]
    fn validates_inputs_and_nullable_interval_update() {
        assert!(validate_text("", "prompt").is_err());
        assert!(validate_text("title", " ").is_err());
        assert!(validate_text("title", &"x".repeat(20_001)).is_err());
        for (at, interval) in [
            (100, None),
            (99, None),
            (101, Some(0)),
            (101, Some(u64::MAX)),
            (u64::MAX, None),
        ] {
            assert!(validate_time(at, interval, 100).is_err());
        }
        assert!(validate_time(101, Some(1), 100).is_ok());
        assert!(serde_json::from_value::<CreateInput>(
            json!({"taskId":"id","title":"t","prompt":"p","runAt":100,"intervalMinutes":1.5})
        )
        .is_err());
        assert!(serde_json::from_value::<CreateInput>(
            json!({"taskId":"id","title":"t","prompt":"p","runAt":-1})
        )
        .is_err());
        let missing: UpdateInput = serde_json::from_value(json!({"id":"id"})).unwrap();
        let cleared: UpdateInput =
            serde_json::from_value(json!({"id":"id","intervalMinutes":null})).unwrap();
        assert_eq!(missing.interval_minutes, None);
        assert_eq!(cleared.interval_minutes, Some(None));
        let names: Vec<_> = tools()
            .iter()
            .map(|tool| tool["name"].as_str().unwrap().to_owned())
            .collect();
        assert_eq!(names.len(), 4);
        assert!(names.contains(&"create_prompt_schedule".to_owned()));
    }

    #[test]
    fn agent_crud_is_scoped_validated_and_transactional() {
        let path = temp();
        let runtime = Scheduler::default();
        let tasks = HashMap::from([(schedule().task_id, false)]);
        let arguments = json!({"taskId":schedule().task_id,"title":"Build","prompt":"Check it","runAt":now()+60_000,"intervalMinutes":60});
        let created = runtime
            .access(&path, true, |entries| {
                apply(
                    entries,
                    "/repo",
                    &tasks,
                    "create_prompt_schedule",
                    arguments,
                )
            })
            .unwrap();
        let id = created["id"].as_str().unwrap();
        assert!(runtime
            .access(&path, true, |entries| apply(
                entries,
                "/other",
                &tasks,
                "delete_prompt_schedule",
                json!({"id":id})
            ))
            .is_err());
        assert!(runtime
            .access(&path, true, |entries| apply(
                entries,
                "/repo",
                &tasks,
                "update_prompt_schedule",
                json!({"id":id,"title":"Changed","prompt":""})
            ))
            .is_err());
        let listed = runtime
            .access(&path, false, |entries| {
                apply(entries, "/repo", &tasks, "list_prompt_schedules", json!({}))
            })
            .unwrap();
        assert_eq!(
            listed[0]["title"], "Build",
            "failed edits must not partially update storage"
        );
        let updated = runtime
            .access(&path, true, |entries| {
                apply(
                    entries,
                    "/repo",
                    &tasks,
                    "update_prompt_schedule",
                    json!({"id":id,"intervalMinutes":null,"enabled":false}),
                )
            })
            .unwrap();
        assert_eq!(updated["intervalMinutes"], Value::Null);
        assert_eq!(updated["enabled"], false);
        let done = HashMap::from([(schedule().task_id, true)]);
        assert!(runtime
            .access(&path, true, |entries| apply(
                entries,
                "/repo",
                &done,
                "update_prompt_schedule",
                json!({"id":id,"enabled":true})
            ))
            .is_err());
        runtime
            .access(&path, true, |entries| {
                apply(
                    entries,
                    "/repo",
                    &tasks,
                    "delete_prompt_schedule",
                    json!({"id":id}),
                )
            })
            .unwrap();
        assert!(runtime
            .access(&path, false, |entries| Ok(entries.is_empty()))
            .unwrap());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn coalesces_overdue_runs_and_preserves_cadence() {
        let mut schedule = schedule();
        assert!(schedule.claim(99_999, "main").is_none());
        let run = schedule.claim(310_000, "main").unwrap();
        assert_eq!(run.scheduled_at, 100_000);
        assert!(schedule.claim(310_001, "other").is_none());
        schedule
            .finish("stale-id", "completed", None, 320_000)
            .unwrap();
        assert!(schedule.running());
        schedule
            .finish(&run.id, "completed", None, 320_000)
            .unwrap();
        assert_eq!(schedule.next_run_at, Some(340_000));
        assert!(schedule.claim(339_999, "main").is_none());
        assert!(schedule.claim(340_000, "main").is_some());
    }

    #[test]
    fn interrupted_run_preserves_manual_pause_and_one_time_review() {
        let mut recurring = schedule();
        recurring.run_now_requested = true;
        let early = recurring.claim(95_000, "main").unwrap();
        recurring.interrupt(&early.id, "Window closed.", 96_000).unwrap();
        assert!(recurring.enabled);
        assert_eq!(recurring.next_run_at, Some(100_000));

        let run = recurring.claim(100_000, "main").unwrap();
        recurring.enabled = false;
        recurring.pause_reason = Some("Paused".into());
        recurring.interrupt(&run.id, "Window closed.", 101_000).unwrap();
        recurring.finish(&run.id, "cancelled", None, 102_000).unwrap();
        assert_eq!(recurring.latest_run.unwrap().status, "interrupted");
        assert!(!recurring.enabled);
        assert_eq!(recurring.pause_reason.as_deref(), Some("Paused"));
        assert_eq!(recurring.next_run_at, Some(160_000));

        let mut one_time = schedule();
        one_time.interval_minutes = None;
        let run = one_time.claim(100_000, "main").unwrap();
        one_time.interrupt(&run.id, "App closed.", 101_000).unwrap();
        assert!(!one_time.enabled);
        assert!(one_time.pause_reason.unwrap().contains("Inspect"));
    }

    #[test]
    fn one_time_failure_cancellation_and_manual_run() {
        let mut schedule = schedule();
        schedule.interval_minutes = None;
        let first = schedule.claim(100_000, "main").unwrap();
        schedule
            .finish(&first.id, "failed", Some("Login required".into()), 110_000)
            .unwrap();
        assert!(!schedule.enabled);
        assert_eq!(schedule.next_run_at, Some(100_000));
        assert!(schedule.claim(200_000, "main").is_none());
        schedule.run_now_requested = true;
        let retry = schedule.claim(200_000, "main").unwrap();
        assert_ne!(first.id, retry.id);
        schedule
            .finish(&retry.id, "completed", None, 201_000)
            .unwrap();
        assert_eq!(schedule.next_run_at, None);
        assert!(!schedule.enabled);
        schedule.run_now_requested = true;
        let retry = schedule.claim(202_000, "main").unwrap();
        schedule
            .finish(&retry.id, "cancelled", None, 203_000)
            .unwrap();
        assert_eq!(schedule.latest_run.unwrap().status, "cancelled");
    }

    #[test]
    fn run_now_while_paused_consumes_next_occurrence_without_resuming() {
        let mut schedule = schedule();
        schedule.enabled = false;
        schedule.run_now_requested = true;
        let run = schedule.claim(50_000, "main").unwrap();
        schedule.finish(&run.id, "completed", None, 51_000).unwrap();
        assert_eq!(schedule.next_run_at, Some(160_000));
        assert!(!schedule.enabled);
        assert!(!schedule.run_now_requested);
    }

    #[test]
    fn isolates_repositories_and_pauses_done_or_missing_targets() {
        let mut entries = vec![
            schedule(),
            PromptSchedule {
                id: "other".into(),
                repository_root: "/other".into(),
                ..schedule()
            },
        ];
        assert!(find(&mut entries, "/other", "example").is_err());
        let tasks = HashMap::from([(schedule().task_id, true)]);
        reconcile(&mut entries, "/repo", &tasks);
        assert!(!entries[0].enabled);
        assert!(entries[1].enabled);
        assert!(entries[0].pause_reason.as_ref().unwrap().contains("Done"));
        assert!(eligible(&tasks, &entries[0].task_id).is_err());
        reconcile(&mut entries, "/repo", &HashMap::new());
        assert!(entries[0]
            .pause_reason
            .as_ref()
            .unwrap()
            .contains("no longer exists"));
        reconcile(
            &mut entries,
            "/repo",
            &HashMap::from([(schedule().task_id, false)]),
        );
        assert!(
            !entries[0].enabled,
            "reopening a task must not silently resume a schedule"
        );
    }

    #[test]
    fn deleting_orphaned_and_missing_schedules_is_scoped_and_repeatable() {
        let mut entries = vec![
            schedule(),
            PromptSchedule {
                id: "other".into(),
                repository_root: "/other".into(),
                ..schedule()
            },
        ];
        let tasks = HashMap::new();
        let listed = apply(
            &mut entries,
            "/repo",
            &tasks,
            "list_prompt_schedules",
            json!({}),
        )
        .unwrap();
        assert_eq!(listed.as_array().unwrap().len(), 1);
        assert_eq!(listed[0]["enabled"], false);
        assert!(apply(
            &mut entries,
            "/repo",
            &tasks,
            "update_prompt_schedule",
            json!({"id":"example", "enabled":true})
        )
        .is_err());
        assert!(apply(
            &mut entries,
            "/repo",
            &tasks,
            "delete_prompt_schedule",
            json!({"id":"other"})
        )
        .is_err());
        assert_eq!(
            apply(
                &mut entries,
                "/repo",
                &tasks,
                "delete_prompt_schedule",
                json!({"id":"example"})
            )
            .unwrap()["deleted"],
            true
        );
        assert_eq!(
            apply(
                &mut entries,
                "/repo",
                &tasks,
                "delete_prompt_schedule",
                json!({"id":"example"})
            )
            .unwrap()["deleted"],
            false
        );
        assert_eq!(entries.len(), 1);
        assert!(entries[0].enabled);
    }

    #[test]
    fn persists_recovers_and_serializes_simultaneous_claims() {
        let path = temp();
        let runtime = Arc::new(Scheduler::default());
        runtime
            .access(&path, true, |schedules| {
                schedules.push(schedule());
                Ok(())
            })
            .unwrap();
        let handles: Vec<_> = (0..8)
            .map(|_| {
                let runtime = runtime.clone();
                let path = path.clone();
                std::thread::spawn(move || {
                    runtime
                        .access(&path, true, |schedules| {
                            Ok(schedules[0].claim(100_000, "main").is_some())
                        })
                        .unwrap()
                })
            })
            .collect();
        assert_eq!(
            handles
                .into_iter()
                .filter_map(|h| h.join().unwrap().then_some(()))
                .count(),
            1
        );
        let restarted = Scheduler::default();
        let recovered = restarted
            .access(&path, false, |schedules| Ok(schedules[0].clone()))
            .unwrap();
        assert!(recovered.enabled);
        assert_eq!(recovered.pause_reason, None);
        assert_eq!(recovered.next_run_at, Some(160_000));
        assert_eq!(recovered.latest_run.unwrap().status, "interrupted");
        let persisted: Vec<PromptSchedule> =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(
            persisted[0].latest_run.as_ref().unwrap().status,
            "interrupted"
        );
        restarted.access(&path, true, |entries| {
            let recurring = &mut entries[0];
            assert!(recurring.claim(159_999, "main").is_none());
            let catch_up = recurring.claim(310_000, "main").unwrap();
            assert_eq!(catch_up.scheduled_at, 160_000);
            recurring.finish(&catch_up.id, "completed", None, 320_000)?;
            assert_eq!(recurring.next_run_at, Some(340_000));
            Ok(())
        }).unwrap();
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn corrupt_storage_and_failed_writes_preserve_existing_data() {
        let path = temp();
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, "broken").unwrap();
        assert!(Scheduler::default()
            .access(&path, true, |_| Ok(()))
            .is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "broken");
        write(&path, &[schedule()]).unwrap();
        let runtime = Scheduler::default();
        runtime.access(&path, false, |_| Ok(())).unwrap();
        fs::create_dir(path.with_extension("json.tmp")).unwrap();
        assert!(runtime
            .access(&path, true, |schedules| {
                schedules[0].claim(100_000, "main");
                Ok(())
            })
            .is_err());
        assert!(!runtime
            .access(&path, false, |schedules| Ok(schedules[0].running()))
            .unwrap());
        let persisted: Vec<PromptSchedule> =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert!(!persisted[0].running());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }
}
