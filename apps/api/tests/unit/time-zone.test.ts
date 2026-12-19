import assert from "node:assert/strict";
import test from "node:test";
import { dayRangeInTimeZone } from "../../src/utils/time-zone";

test("Asia/Shanghai uses the local calendar day before UTC 16:00", () => {
  const range = dayRangeInTimeZone(new Date("2026-12-15T15:59:00.000Z"), "Asia/Shanghai");

  assert.equal(range.start.toISOString(), "2026-12-14T16:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-15T16:00:00.000Z");
});

test("Asia/Shanghai moves to the next business day at UTC 16:00", () => {
  const range = dayRangeInTimeZone(new Date("2026-12-15T16:01:00.000Z"), "Asia/Shanghai");

  assert.equal(range.start.toISOString(), "2026-12-15T16:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-16T16:00:00.000Z");
});

test("day range follows daylight-saving transitions", () => {
  const range = dayRangeInTimeZone(new Date("2026-03-08T12:00:00.000Z"), "America/Los_Angeles");

  assert.equal(range.start.toISOString(), "2026-03-08T08:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-03-09T07:00:00.000Z");
  assert.equal(range.end.getTime() - range.start.getTime(), 23 * 60 * 60 * 1000);
});
