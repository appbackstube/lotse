import assert from "node:assert/strict";
import { test } from "node:test";
import { isSingleCalendarDay } from "../src/calendar.ts";

process.env.TZ = "Europe/Vienna";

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
