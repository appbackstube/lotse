import { normalizeTaskDate, taskDateDay, taskDateFromDay } from "./taskSchedule";
import { taskColors } from "./tasks";
import type { RepositoryTask, TaskColor } from "./types";

export type CalendarEvent = { id: string; title: string; start: string; end: string; color?: TaskColor };

export const calendarStorageKey = (repositoryRoot: string) => `chaoticreview.calendar:${repositoryRoot}`;

export const calendarEventColor = (value: unknown) => taskColors.find((item) => item.value === value)?.value ?? "clear";

export function calendarEventAppearance(color: TaskColor | undefined) {
  const accent = taskColors.find((item) => item.value === color && item.value !== "clear")?.color;
  return accent ? { backgroundColor: `${accent}40`, borderColor: accent } : {};
}

export function taskCalendarEvents(tasks: readonly Pick<RepositoryTask, "id" | "title" | "startDate" | "deadline" | "color">[]) {
  return tasks.flatMap((task) => {
    const deadline = normalizeTaskDate(task.deadline);
    if (!deadline) return [];
    const startDate = normalizeTaskDate(task.startDate);
    const start = startDate && startDate <= deadline ? startDate : deadline;
    const end = deadline === "9999-12-31" ? new Date(10000, 0, 1) : taskDateFromDay(taskDateDay(deadline) + 1);
    return [{
      id: `task:${task.id}`,
      title: task.title,
      start,
      end,
      allDay: true,
      editable: false,
      interactive: true,
      classNames: ["calendar-task-event"],
      ...calendarEventAppearance(task.color),
      extendedProps: { taskId: task.id, taskDeadline: deadline, taskStart: start === startDate ? startDate : null },
    }];
  });
}

export function readCalendarEvents(raw: string | null): CalendarEvent[] {
  try {
    const records: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(records)) return [];
    return records.filter((event): event is CalendarEvent => !!event && typeof event.id === "string"
      && typeof event.title === "string" && typeof event.start === "string" && typeof event.end === "string"
      && Number.isFinite(Date.parse(event.start)) && Date.parse(event.end) > Date.parse(event.start))
      .map(({ id, title, start, end, color }) => ({ id, title, start, end, color: calendarEventColor(color) }));
  } catch { return []; }
}

const pad = (value: number) => String(value).padStart(2, "0");

export const calendarDate = (date: Date) => `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const calendarTime = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

export function calendarEventDates(date: string, startTime: string, endTime: string) {
  const start = new Date(`${date}T${startTime}:00`);
  const end = new Date(`${date}T${endTime}:00`);
  if (endTime === "00:00" && startTime !== "00:00") end.setDate(end.getDate() + 1);
  if (!(end > start) || calendarDate(start) !== date || calendarTime(start) !== startTime || calendarTime(end) !== endTime) return null;
  return { start: start.toISOString(), end: end.toISOString() };
}

export const isSingleCalendarDay = (start: Date, end: Date) => end > start
  && calendarDate(start) === calendarDate(new Date(end.getTime() - 1));
