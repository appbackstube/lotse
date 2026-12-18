import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Clock3, Pause, Pencil, Play, RefreshCw, Trash2, X } from "lucide-react";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "./ui/popover";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { ScrollArea } from "./ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import {
  localScheduleTime,
  scheduleChanges,
  scheduleDue,
  scheduleInterval,
  weekdays,
  weeklyDraft,
  type PromptSchedule,
  type WeeklySchedule,
} from "../promptSchedules";
import type { PromptSchedulerController } from "../usePromptScheduler";
import type { RepositoryTask } from "../types";

export function PromptScheduler({
  scheduler,
  tasks,
  onOpenTask,
}: {
  scheduler: PromptSchedulerController;
  tasks: RepositoryTask[];
  onOpenTask: (task: RepositoryTask) => void;
}) {
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState(false);
  const [taskFilter, setTaskFilter] = useState("all");
  const [editing, setEditing] = useState<{ schedule: PromptSchedule; full: boolean } | null>(null);
  const count = scheduler.schedules.filter((s) => s.enabled).length;
  const entries = [...scheduler.schedules].sort(
    (a, b) => (a.nextRunAt ?? Infinity) - (b.nextRunAt ?? Infinity),
  );
  const openTask = (task: RepositoryTask) => {
    setOpen(false);
    setModal(false);
    onOpenTask(task);
  };
  const edit = (schedule: PromptSchedule, full: boolean) => {
    scheduler.dismissActionError?.();
    setOpen(false);
    setModal(false);
    setEditing({ schedule, full });
  };
  const closeEditor = () => {
    scheduler.dismissActionError?.();
    setEditing(null);
    if (editing?.full) setModal(true);
    else setOpen(true);
  };
  const errorNotice = scheduler.error && (
    <div className="github-inbox-error flex items-start gap-2">
      <p role="alert" className="min-w-0 flex-1">
        {scheduler.error}
      </p>
      {scheduler.dismissActionError && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          onClick={scheduler.dismissActionError}
          aria-label="Dismiss schedule action error"
        >
          <X size={14} />
        </Button>
      )}
    </div>
  );

  const rows = (items: PromptSchedule[], full: boolean) =>
    items.length ? (
      <ScrollArea className={`github-inbox-list ${full ? "scheduler-modal-list" : ""}`}>
        <div>
          {items.map((schedule) => {
            const task = tasks.find((task) => task.id === schedule.taskId);
            const running = schedule.latestRun?.status === "running";
            const invalidTarget = !task || task.completed;
            const waiting = scheduler.blockReason(task);
            const due = scheduleDue(schedule, Date.now());
            const status = running
              ? "Running"
              : schedule.runNowRequested
                ? (waiting ?? "Starting…")
                : !schedule.enabled
                  ? (schedule.pauseReason ?? (schedule.nextRunAt === null ? "Finished" : "Paused"))
                  : due
                    ? (waiting ?? "Starting…")
                    : "Scheduled";
            return (
              <article key={schedule.id} className="github-inbox-row" aria-label={schedule.title}>
                <Clock3 size={16} className="github-inbox-item-icon" aria-hidden="true" />
                <div className="min-w-0">
                  <Button
                    variant="ghost"
                    className="github-inbox-title"
                    disabled={!task}
                    title={`Open task: ${task?.title ?? "Deleted task"}`}
                    onClick={() => {
                      if (task) openTask(task);
                    }}
                  >
                    <span>{schedule.title}</span>
                  </Button>
                  <div className="github-inbox-meta scheduler-task-name">
                    {task?.title ?? "Deleted task"}
                  </div>
                  <div className="github-inbox-meta">
                    <span>
                      {schedule.nextRunAt === null
                        ? "No next run"
                        : new Date(schedule.nextRunAt).toLocaleString()}
                    </span>
                    <span>
                      {schedule.weekly ? "Weekly" : scheduleInterval(schedule.intervalMinutes)}
                    </span>
                  </div>
                  <div className="github-inbox-row-footer">
                    <span className="github-inbox-meta" role="status">
                      {status}
                    </span>
                    <div className="github-inbox-actions">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={scheduler.actionBusy || !scheduler.ready}
                        aria-label={`Edit ${schedule.title}`}
                        title="Edit schedule"
                        onClick={() => edit(schedule, full)}
                      >
                        <Pencil size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={
                          scheduler.actionBusy ||
                          !scheduler.ready ||
                          (!schedule.enabled && (invalidTarget || schedule.nextRunAt === null))
                        }
                        aria-label={`${schedule.enabled ? "Pause" : "Resume"} ${schedule.title}`}
                        title={schedule.enabled ? "Pause schedule" : "Resume schedule"}
                        onClick={() => void scheduler.toggle(schedule)}
                      >
                        {schedule.enabled ? <Pause size={14} /> : <Play size={14} />}
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon-sm"
                        disabled={
                          scheduler.actionBusy ||
                          !scheduler.ready ||
                          invalidTarget ||
                          running ||
                          schedule.runNowRequested
                        }
                        aria-label={`Run ${schedule.title} now`}
                        title="Run now (waits until the task is idle)"
                        onClick={() => void scheduler.runNow(schedule)}
                      >
                        <Clock3 size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={scheduler.actionBusy || !scheduler.ready}
                        aria-label={`Delete ${schedule.title}`}
                        title="Delete schedule"
                        onClick={() => void scheduler.remove(schedule)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </div>
                  {schedule.latestRun && (
                    <p className="github-inbox-meta">
                      Last run: {schedule.latestRun.status}
                      {schedule.latestRun.finishedAt
                        ? ` · ${new Date(schedule.latestRun.finishedAt).toLocaleString()}`
                        : ""}
                    </p>
                  )}
                  {schedule.latestRun?.error && (
                    <p className="github-inbox-item-error">{schedule.latestRun.error}</p>
                  )}
                  {full && <p className="scheduler-prompt">{schedule.prompt}</p>}
                </div>
              </article>
            );
          })}
        </div>
      </ScrollArea>
    ) : (
      <div className="github-inbox-empty" role="status">
        <Clock3 size={26} />
        <p>
          {scheduler.ready
            ? "No scheduled prompts. Ask an agent to schedule a task prompt."
            : "Open a repository to see scheduled task prompts."}
        </p>
      </div>
    );

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          className="top-button github-inbox-trigger"
          aria-label={`Scheduled prompts (${count})`}
          title="Scheduled prompts"
        >
          <Clock3 size={15} />
          {count > 0 && (
            <span className="github-inbox-count" aria-hidden="true">
              {count.toLocaleString()}
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={8} className="github-inbox-popover">
          <header className="github-inbox-header">
            <PopoverTitle className="github-inbox-heading">Scheduled prompts</PopoverTitle>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!scheduler.ready || scheduler.actionBusy}
              aria-label="Refresh scheduled prompts"
              onClick={() => void scheduler.refresh()}
            >
              <RefreshCw size={14} />
            </Button>
          </header>
          {errorNotice}
          {rows(entries, false)}
          <footer className="github-inbox-footer">
            <span>Runs while this repository is open</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false);
                setTaskFilter("all");
                setModal(true);
              }}
            >
              View all
            </Button>
          </footer>
        </PopoverContent>
      </Popover>
      <Dialog open={modal} onOpenChange={setModal}>
        <DialogContent className="scheduler-modal sm:max-w-2xl">
          <header className="github-inbox-header pr-12">
            <div>
              <DialogTitle className="github-inbox-heading">Scheduled prompts</DialogTitle>
              <DialogDescription className="github-inbox-repository">
                Agents create schedules. Manage them here; missed runs catch up once.
              </DialogDescription>
            </div>
          </header>
          <div className="px-[18px] pb-3">
            <Select
              value={taskFilter}
              onValueChange={(value) => {
                if (value) setTaskFilter(value);
              }}
            >
              <SelectTrigger aria-label="Filter schedules by task" className="w-full">
                <SelectValue>
                  {(value) =>
                    value === "all"
                      ? "All tasks"
                      : (tasks.find((task) => task.id === value)?.title ?? "Deleted task")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All tasks</SelectItem>
                {tasks
                  .filter((task) => entries.some((s) => s.taskId === task.id))
                  .map((task) => (
                    <SelectItem key={task.id} value={task.id}>
                      {task.title}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          {errorNotice}
          {rows(
            entries.filter((s) => taskFilter === "all" || s.taskId === taskFilter),
            true,
          )}
          <footer className="github-inbox-footer">
            Pausing or deleting a schedule leaves its running agent active. Fixed days are 24 hours.
          </footer>
        </DialogContent>
      </Dialog>
      {editing && (
        <ScheduleEditor schedule={editing.schedule} scheduler={scheduler} onClose={closeEditor} />
      )}
    </>
  );
}

type RepeatMode = "once" | "interval" | "weekly";
const repeatLabels = { once: "One-time", interval: "Fixed interval", weekly: "Weekly" };

function WeeklyPreview({ weekly }: { weekly: WeeklySchedule }) {
  const [preview, setPreview] = useState<{ rule: WeeklySchedule; runs: number[]; error: string }>();
  const complete = weekly.days.length > 0 && weekly.times.length > 0 && !!weekly.timeZone;
  useEffect(() => {
    if (!complete) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void invoke<number[]>("scheduler_weekly_preview", { weekly }).then(
        (runs) => {
          if (active) setPreview({ rule: weekly, runs, error: "" });
        },
        (error: unknown) => {
          if (active) setPreview({ rule: weekly, runs: [], error: String(error) });
        },
      );
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [weekly, complete]);

  return (
    <div className="rounded-lg bg-muted/50 p-3 text-sm" aria-live="polite">
      <p className="font-medium">Next three runs</p>
      {!complete ? (
        <p className="text-muted-foreground">Choose days, times and a time zone.</p>
      ) : preview?.rule !== weekly ? (
        <p className="text-muted-foreground">Calculating…</p>
      ) : preview.error ? (
        <p className="github-inbox-item-error">{preview.error}</p>
      ) : (
        <ol className="mt-1 grid gap-1" aria-label="Next three runs">
          {preview.runs.map((run) => (
            <li key={run}>{formatWeeklyRun(run, weekly.timeZone)}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

function formatWeeklyRun(timestamp: number, timeZone: string) {
  const date = new Date(timestamp);
  try {
    return date.toLocaleString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
      timeZoneName: "short",
    });
  } catch {
    return date.toISOString();
  }
}

function ScheduleEditor({
  schedule,
  scheduler,
  onClose,
}: {
  schedule: PromptSchedule;
  scheduler: PromptSchedulerController;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(schedule.title);
  const [prompt, setPrompt] = useState(schedule.prompt);
  const [nextRun, setNextRun] = useState(() => localScheduleTime(schedule.nextRunAt));
  const [interval, setInterval] = useState(() => schedule.intervalMinutes?.toString() ?? "");
  const [repeat, setRepeat] = useState<RepeatMode>(
    schedule.weekly ? "weekly" : schedule.intervalMinutes === null ? "once" : "interval",
  );
  const [days, setDays] = useState(schedule.weekly?.days ?? [1, 2, 3, 4, 5]);
  const [times, setTimes] = useState(() => schedule.weekly?.times.join(", ") ?? "09:00");
  const [timeZone, setTimeZone] = useState(
    () => schedule.weekly?.timeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"),
  );
  const weekly = useMemo(() => weeklyDraft(days, times, timeZone), [days, times, timeZone]);
  const [error, setError] = useState("");
  const selectedDays = new Set(days);
  const current = scheduler.schedules.find((entry) => entry.id === schedule.id);
  const running = current?.latestRun?.status === "running";

  const save = async () => {
    scheduler.dismissActionError?.();
    setError("");
    if (!current || !scheduler.ready || scheduler.actionBusy) return;
    try {
      const changes = scheduleChanges(
        schedule,
        {
          title,
          prompt,
          nextRun,
          interval: repeat === "interval" ? interval : "",
          weekly: repeat === "weekly" ? weekly : undefined,
        },
        Date.now(),
      );
      if (
        running &&
        (changes.prompt !== undefined ||
          changes.runAt !== undefined ||
          changes.intervalMinutes !== undefined ||
          changes.weekly !== undefined)
      ) {
        setError("Wait for the current run to finish before changing the prompt or timing.");
      } else if (!Object.keys(changes).length || (await scheduler.update(schedule, changes))) {
        onClose();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        if (open) return;
        if (scheduler.actionBusy) details.cancel();
        else onClose();
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
        <DialogTitle>Edit scheduled prompt</DialogTitle>
        <DialogDescription>Saving keeps the schedule’s current pause state.</DialogDescription>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="grid gap-1.5">
            Title
            <Input
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              disabled={scheduler.actionBusy}
            />
          </label>
          <label className="grid gap-1.5">
            Prompt
            <Textarea
              required
              rows={4}
              className="max-h-48 field-sizing-fixed"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              disabled={scheduler.actionBusy || running}
            />
          </label>
          <div className="grid gap-1.5">
            <span>Repeat</span>
            <Select<RepeatMode>
              value={repeat}
              onValueChange={(value) => {
                if (value) setRepeat(value);
              }}
              disabled={scheduler.actionBusy || running}
            >
              <SelectTrigger aria-label="Repeat" className="w-full">
                <SelectValue>{repeatLabels[repeat]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(repeatLabels) as RepeatMode[]).map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {repeatLabels[mode]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {repeat !== "weekly" && (
            <label className="grid gap-1.5">
              Next run (local time)
              <Input
                type="datetime-local"
                value={nextRun}
                onChange={(event) => setNextRun(event.target.value)}
                disabled={scheduler.actionBusy || running}
              />
            </label>
          )}
          {repeat === "interval" && (
            <label className="grid gap-1.5">
              Repeat every (minutes)
              <Input
                type="number"
                required
                min={1}
                max={525600000}
                step={1}
                value={interval}
                onChange={(event) => setInterval(event.target.value)}
                disabled={scheduler.actionBusy || running}
              />
            </label>
          )}
          {repeat === "weekly" && (
            <>
              <fieldset disabled={scheduler.actionBusy || running} className="grid gap-1.5">
                <legend>Days</legend>
                <div className="flex flex-wrap gap-1">
                  {weekdays.map((day, index) => {
                    const number = index + 1;
                    const pressed = selectedDays.has(number);
                    return (
                      <Button
                        key={day}
                        type="button"
                        size="sm"
                        variant={pressed ? "default" : "outline"}
                        aria-pressed={pressed}
                        onClick={() =>
                          setDays(
                            pressed ? days.filter((value) => value !== number) : [...days, number],
                          )
                        }
                      >
                        {day}
                      </Button>
                    );
                  })}
                </div>
              </fieldset>
              <label className="grid gap-1.5">
                Times (24-hour, separated by commas)
                <Input
                  required
                  placeholder="09:00, 15:30"
                  value={times}
                  onChange={(event) => setTimes(event.target.value)}
                  disabled={scheduler.actionBusy || running}
                />
              </label>
              <label className="grid gap-1.5">
                Time zone
                <Input
                  required
                  placeholder="Europe/Vienna"
                  value={timeZone}
                  onChange={(event) => setTimeZone(event.target.value)}
                  disabled={scheduler.actionBusy || running}
                />
              </label>
              <WeeklyPreview weekly={weekly} />
            </>
          )}
          {running && (
            <p className="text-muted-foreground">
              The prompt and timing can be changed when the current run finishes.
            </p>
          )}
          {(!current || error || scheduler.actionError) && (
            <p className="github-inbox-item-error" role="alert">
              {!current ? "This schedule is no longer available." : error || scheduler.actionError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={scheduler.actionBusy}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!current || !scheduler.ready || scheduler.actionBusy}>
              Save changes
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
