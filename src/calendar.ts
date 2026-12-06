export type CalendarEvent = { id: string; title: string; start: string; end: string };

export const calendarStorageKey = (repositoryRoot: string) => `chaoticreview.calendar:${repositoryRoot}`;

export function readCalendarEvents(raw: string | null): CalendarEvent[] {
  try {
    const records: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(records)) return [];
    return records.filter((event): event is CalendarEvent => !!event && typeof event.id === "string"
      && typeof event.title === "string" && typeof event.start === "string" && typeof event.end === "string"
      && Number.isFinite(Date.parse(event.start)) && Date.parse(event.end) > Date.parse(event.start));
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
