import FullCalendar from "@fullcalendar/react";
import type { EventApi } from "@fullcalendar/core";
import enGbLocale from "@fullcalendar/core/locales/en-gb";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import timeGridPlugin from "@fullcalendar/timegrid";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { calendarDate, calendarEventAppearance, calendarEventColor, calendarEventDates, calendarStorageKey, calendarTime, isSingleCalendarDay, readCalendarEvents, taskCalendarEvents, type CalendarEvent } from "../calendar";
import { fileStore } from "../fileStore";
import { taskColors } from "../tasks";
import type { RepositoryTask, TaskColor } from "../types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import "./CalendarWorkspace.css";

const plugins = [dayGridPlugin, timeGridPlugin, interactionPlugin];
const views = [["Day", "timeGridDay"], ["Week", "timeGridWeek"], ["Month", "dayGridMonth"]] as const;
const timeFormat = { hour: "2-digit", minute: "2-digit", hour12: false } as const;
type EventDraft = { id?: string; title: string; date: string; start: string; end: string; color: TaskColor };

function fromEvent(event: EventApi): CalendarEvent | null {
  const { id, title, start, end } = event;
  if (!start || !end || !isSingleCalendarDay(start, end)) return null;
  return { id, title, start: start.toISOString(), end: end.toISOString(), color: calendarEventColor(event.extendedProps.calendarColor) };
}

export default function CalendarWorkspace({ repositoryRoot, tasks, onOpenTask }: { repositoryRoot: string; tasks: readonly RepositoryTask[]; onOpenTask: (taskId: string) => void }) {
  const storageKey = calendarStorageKey(repositoryRoot);
  const calendarRef = useRef<FullCalendar>(null);
  const [events, setEvents] = useState(() => readCalendarEvents(fileStore.getItem(storageKey)));
  const taskEvents = useMemo(() => taskCalendarEvents(tasks), [tasks]);
  const calendarEvents = useMemo(() => [...events.map(({ color, ...event }) => ({
    ...event,
    ...calendarEventAppearance(color),
    display: color && color !== "clear" ? "block" : "auto",
    extendedProps: { calendarColor: color },
  })), ...taskEvents], [events, taskEvents]);
  const [period, setPeriod] = useState({ title: "", type: "timeGridWeek" });
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey) setEvents(readCalendarEvents(event.newValue));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);

  function changeEvents(change: (current: CalendarEvent[]) => CalendarEvent[]) {
    const next = change(readCalendarEvents(fileStore.getItem(storageKey)));
    fileStore.setItem(storageKey, JSON.stringify(next));
    setEvents(next);
  }

  function saveEvent(event: CalendarEvent) {
    changeEvents((current) => current.some(({ id }) => id === event.id)
      ? current.map((existing) => existing.id === event.id ? event : existing)
      : [...current, event]);
  }

  function openEditor(date: Date, start = "09:00", end = "10:00", event?: EventApi) {
    setError("");
    setDraft({ id: event?.id, title: event?.title ?? "", date: calendarDate(date), start, end, color: calendarEventColor(event?.extendedProps.calendarColor) });
  }

  function closeEditor() {
    calendarRef.current?.getApi().unselect();
    setDraft(null);
  }

  function submitEvent(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    if (!draft) return;
    const title = draft.title.trim();
    const dates = calendarEventDates(draft.date, draft.start, draft.end);
    if (!title || !dates) {
      setError(!title ? "Enter an event title." : "Choose valid times with the end after the start.");
      return;
    }
    saveEvent({ id: draft.id ?? crypto.randomUUID(), title, ...dates, color: draft.color });
    closeEditor();
    calendarRef.current?.getApi().gotoDate(draft.date);
  }

  return <section className="calendar-workspace" aria-label="Calendar workspace">
    <header className="calendar-toolbar">
      <h1 aria-live="polite">{period.title}</h1>
      <div className="task-view-switch" role="group" aria-label="Calendar view">
        {views.map(([label, view]) => <button key={view} type="button" aria-pressed={period.type === view} onClick={() => calendarRef.current?.getApi().changeView(view)}>{label}</button>)}
      </div>
      <div className="calendar-actions" role="group" aria-label="Calendar actions">
        <button type="button" className="quiet-button" aria-label="Previous period" onClick={() => calendarRef.current?.getApi().prev()}><ChevronLeft size={16} /></button>
        <button type="button" className="quiet-button" onClick={() => calendarRef.current?.getApi().today()}>Today</button>
        <button type="button" className="quiet-button" aria-label="Next period" onClick={() => calendarRef.current?.getApi().next()}><ChevronRight size={16} /></button>
        <button type="button" className="accent-button" onClick={() => openEditor(calendarRef.current?.getApi().getDate() ?? new Date())}><Plus size={14} /> Event</button>
      </div>
    </header>
    <div className="calendar-grid" data-view={period.type}>
      <FullCalendar ref={calendarRef} plugins={plugins} locale={enGbLocale} initialView="timeGridWeek" headerToolbar={false} height="100%"
        firstDay={1} nowIndicator allDaySlot={taskEvents.length > 0} allDayText="Tasks" navLinks navLinkDayClick="timeGridDay" dayMaxEvents fixedWeekCount={false}
        scrollTime="08:00:00" slotDuration="00:30:00" slotLabelInterval="01:00:00" slotLabelFormat={timeFormat} eventTimeFormat={timeFormat}
        datesSet={({ view }) => setPeriod({ title: view.title, type: view.type })}
        events={calendarEvents} editable={period.type !== "dayGridMonth"} unselectAuto={false} selectable
        selectAllow={({ start, end, allDay }) => !allDay && isSingleCalendarDay(start, end)}
        select={({ start, end }) => openEditor(start, calendarTime(start), calendarTime(end))}
        dateClick={({ date, allDay, view }) => { if (allDay && view.type === "dayGridMonth") openEditor(date); }}
        eventAllow={({ allDay, start, end }) => !allDay && isSingleCalendarDay(start, end)}
        eventDidMount={({ el, event }) => {
          const { taskStart, taskDeadline } = event.extendedProps;
          if (taskDeadline) el.title = `${event.title}\n${taskStart ? `Start: ${taskStart}\n` : ""}Deadline: ${taskDeadline}`;
        }}
        eventClick={({ event }) => {
          const taskId = event.extendedProps.taskId;
          if (typeof taskId === "string") onOpenTask(taskId);
          else if (!event.allDay && event.start && event.end) openEditor(event.start, calendarTime(event.start), calendarTime(event.end), event);
        }}
        eventChange={({ event, revert }) => { const changed = fromEvent(event); if (changed) saveEvent(changed); else revert(); }}
      />
    </div>
    <Dialog open={draft !== null} onOpenChange={(open) => { if (!open) closeEditor(); }}>
      <DialogContent className="ios-sheet" showCloseButton={false} onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && /^[1-4]$/.test(event.key)) event.stopPropagation();
      }}>
        <DialogTitle>{draft?.id ? "Edit event" : "New event"}</DialogTitle>
        <DialogDescription className="sr-only">Set the title, date, time, and color for this local calendar event.</DialogDescription>
        {draft && <form className="calendar-form" onSubmit={submitEvent}>
          <label>Title<Input autoFocus required maxLength={100} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.currentTarget.value })} /></label>
          <label>Date<Input required type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.currentTarget.value })} /></label>
          <div className="calendar-time-fields">
            <label>Starts<Input required type="time" value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.currentTarget.value })} /></label>
            <label>Ends<Input required type="time" value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.currentTarget.value })} /></label>
          </div>
          <label>Color<select className="calendar-color-select" value={draft.color} onChange={(event) => setDraft({ ...draft, color: calendarEventColor(event.currentTarget.value) })}>
            {taskColors.map(({ value, label }) => <option key={value} value={value}>{value === "clear" ? "No color" : label}</option>)}
          </select></label>
          {error && <p role="alert" className="text-[var(--ios-red-label)]">{error}</p>}
          <div className="calendar-actions justify-end">
            {draft.id && <button type="button" className="quiet-button mr-auto text-[var(--ios-red-label)]" onClick={() => { changeEvents((current) => current.filter(({ id }) => id !== draft.id)); closeEditor(); }}>Delete</button>}
            <button type="button" className="quiet-button" onClick={closeEditor}>Cancel</button>
            <button type="submit" className="accent-button">Save</button>
          </div>
        </form>}
      </DialogContent>
    </Dialog>
  </section>;
}
