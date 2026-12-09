import assert from "node:assert/strict";
import { test } from "node:test";
import { isSingleCalendarDay, taskCalendarEvents } from "../src/calendar.ts";

process.env.TZ = "Europe/Vienna";

test("renders scheduled tasks as read-only all-day events through the deadline across a clock change", () => {
  const [event] = taskCalendarEvents([{ id: "scheduled", title: "Scheduled", startDate: "2026-03-27", deadline: "2026-03-29" }]);
  assert.equal(event.id, "task:scheduled");
  assert.equal(event.start, "2026-03-27");
  assert.equal(event.end, "2026-03-30");
  assert.equal(event.allDay, true);
  assert.equal(event.editable, false);
});

test("uses the deadline alone for missing or reversed starts and skips tasks without a valid deadline", () => {
  const events = taskCalendarEvents([
    { id: "deadline", title: "Deadline only", startDate: null, deadline: "2026-12-31" },
    { id: "reversed", title: "Reversed", startDate: "2027-01-03", deadline: "2026-12-31" },
    { id: "start", title: "Start only", startDate: "2026-12-30", deadline: null },
    { id: "invalid", title: "Invalid deadline", startDate: null, deadline: "2026-02-31" },
  ]);
  assert.deepEqual(events.map(({ id, start, end }) => [id, start, end]), [
    ["task:deadline", "2026-12-31", "2027-01-01"],
    ["task:reversed", "2026-12-31", "2027-01-01"],
  ]);
});

test("rejects a range reversed by the spring clock change", () => {
  const start = new Date(2026, 2, 29, 2, 30);
  const end = new Date(2026, 2, 29, 3);
  assert.ok(start > end);
  assert.equal(isSingleCalendarDay(start, end), false);
});

test("rejects a range collapsed by the spring clock change", () => {
  const start = new Date(2026, 2, 29, 2);
  const end = new Date(2026, 2, 29, 3);
  assert.equal(start.getTime(), end.getTime());
  assert.equal(isSingleCalendarDay(start, end), false);
});

test("accepts a range ending at midnight but not after midnight", () => {
  const start = new Date(2026, 2, 29, 23, 30);
  assert.equal(isSingleCalendarDay(start, new Date(2026, 2, 30)), true);
  assert.equal(isSingleCalendarDay(start, new Date(2026, 2, 30, 0, 30)), false);
});
