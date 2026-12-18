import { invoke } from "@tauri-apps/api/core";
import type { RepositoryTask } from "./types";
import type { QueuedChatMessage } from "./chatQueue";

export type ScheduledRun = {
  id: string;
  scheduledAt: number;
  startedAt: number;
  finishedAt: number | null;
  status: "running" | "completed" | "failed" | "cancelled" | "interrupted";
  error: string | null;
};
export type WeeklySchedule = { days: number[]; times: string[]; timeZone: string };
export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export type PromptSchedule = {
  id: string;
  repositoryRoot: string;
  taskId: string;
  title: string;
  prompt: string;
  runAt: number;
  intervalMinutes: number | null;
  enabled: boolean;
  nextRunAt: number | null;
  runNowRequested: boolean;
  pauseReason: string | null;
  latestRun: ScheduledRun | null;
  weekly?: WeeklySchedule | null;
};

export type PromptScheduleChanges = Partial<
  Pick<PromptSchedule, "title" | "prompt" | "runAt" | "intervalMinutes" | "weekly">
>;

export function localScheduleTime(timestamp: number | null): string {
  if (timestamp === null) return "";
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function weeklyDraft(days: number[], times: string, timeZone: string): WeeklySchedule {
  return {
    days: [...new Set(days)].sort((left, right) => left - right),
    times: [
      ...new Set(
        times
          .split(",")
          .map((time) => time.trim())
          .filter(Boolean),
      ),
    ].sort(),
    timeZone: timeZone.trim(),
  };
}

export function scheduleChanges(
  schedule: PromptSchedule,
  draft: {
    title: string;
    prompt: string;
    nextRun: string;
    interval: string;
    weekly?: WeeklySchedule;
  },
  now: number,
): PromptScheduleChanges {
  const title = draft.title.trim(),
    prompt = draft.prompt.trim();
  const encoder = new TextEncoder();
  if (
    !title ||
    !prompt ||
    encoder.encode(title).length > 200 ||
    encoder.encode(prompt).length > 20_000
  ) {
    throw new Error("Provide a title (up to 200 bytes) and prompt (up to 20,000 bytes).");
  }
  const changes: PromptScheduleChanges = {};
  if (title !== schedule.title) changes.title = title;
  if (prompt !== schedule.prompt) changes.prompt = prompt;
  if (draft.weekly) {
    const savedWeekly =
      schedule.weekly &&
      weeklyDraft(schedule.weekly.days, schedule.weekly.times.join(","), schedule.weekly.timeZone);
    if (JSON.stringify(draft.weekly) !== JSON.stringify(savedWeekly)) changes.weekly = draft.weekly;
    if (schedule.intervalMinutes !== null) changes.intervalMinutes = null;
    return changes;
  }
  if (schedule.weekly) changes.weekly = null;
  const intervalMinutes = draft.interval === "" ? null : Number(draft.interval);
  if (
    intervalMinutes !== null &&
    (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 525_600_000)
  ) {
    throw new Error("Enter a positive whole number of minutes for the repeat interval.");
  }
  if (intervalMinutes !== schedule.intervalMinutes) changes.intervalMinutes = intervalMinutes;
  if (schedule.weekly || draft.nextRun !== localScheduleTime(schedule.nextRunAt)) {
    const runAt = new Date(draft.nextRun).getTime();
    if (!Number.isFinite(runAt) || runAt <= now || localScheduleTime(runAt) !== draft.nextRun) {
      throw new Error("Choose a valid future date and time for the next run.");
    }
    changes.runAt = runAt;
  }
  return changes;
}

export function scheduleDue(schedule: PromptSchedule, now: number): boolean {
  return (
    schedule.latestRun?.status !== "running" &&
    (schedule.runNowRequested ||
      (schedule.enabled && schedule.nextRunAt !== null && schedule.nextRunAt <= now))
  );
}

export function scheduleBlockReason(
  task: RepositoryTask | undefined,
  busy: boolean,
  queued: boolean,
): string | null {
  if (!task) return "Task no longer exists in this repository.";
  if (task.completed) return "Task is Done. Reopen it before resuming its schedules.";
  if (queued) return "Waiting for queued messages";
  if (busy) return "Waiting for the task to become idle";
  return null;
}

export function scheduledMessage(
  schedule: PromptSchedule,
  task: RepositoryTask,
): QueuedChatMessage {
  if (!schedule.latestRun || schedule.latestRun.status !== "running")
    throw new Error("Schedule has not been claimed");
  return {
    id: schedule.latestRun.id,
    body: schedule.prompt,
    context: { mode: "auto", attachments: [] },
    selection: null,
    mode: task.chatMode,
    model: task.chatModel,
    effort: task.chatEffort,
  };
}

export async function finishSchedule(
  schedule: Pick<PromptSchedule, "id" | "latestRun">,
  status: Exclude<ScheduledRun["status"], "running">,
  error: string | null = null,
): Promise<void> {
  if (schedule.latestRun)
    await invoke("scheduler_finish", {
      id: schedule.id,
      occurrenceId: schedule.latestRun.id,
      status,
      error,
    });
}

export function scheduleInterval(minutes: number | null): string {
  if (minutes === null) return "One-time";
  const unit = minutes % 1440 === 0 ? "day" : minutes % 60 === 0 ? "hour" : "minute";
  const count = minutes / (unit === "day" ? 1440 : unit === "hour" ? 60 : 1);
  return `Every ${count} ${unit}${count === 1 ? "" : "s"}`;
}
