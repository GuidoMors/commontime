import { test } from "node:test";
import assert from "node:assert/strict";
import { changedBy, dutchMoment, dutchNow, emptyGrid, inkOn, ownHours, runs, sessionList, sessionTime, utcOffset, weekLabel } from "./schedule.ts";

const grid = (...ranges) => { const g = emptyGrid(); for (const [day, from, to] of ranges) g[day].fill(true, from * 4, to * 4); return g; };
const short = parts => parts.map(p => [p.from / 4, p.to / 4, p.className]);

test("runs joins what is next to each other", () => {
  assert.deepEqual(runs(6, i => [0, 1, 1, 0, 2, 1][i]).map(r => [r.from, r.to, r.value]), [[1, 3, 1], [4, 5, 2], [5, 6, 1]]);
});
test("changed hours show what was added and removed, and this week goes before every other week", () => {
  const changed = { week: grid([0, 10, 12], [0, 20, 21]), biweekly: grid([0, 11, 14], [0, 22, 23]) };
  assert.deepEqual(short(ownHours(grid([0, 10, 20], [0, 21, 22]), 0, changed)), [[10, 12, "week-added"], [12, 14, "biweekly-added"], [14, 20, "can"], [20, 21, "week-removed"], [21, 22, "can"], [22, 23, "biweekly-removed"]]);
});
test("removed hours are marked too", () => {
  const { week } = changedBy({ biweekly: [], specificWeek: [{ day: 2, slot: 5, available: false }] });
  assert.equal(week[2][5], true);
});
test("a session past midnight is one line", () => {
  const [one, ...more] = sessionList([{ id: "a", name: "A", color: "#fff", grid: grid([4, 20, 24], [5, 0, 1]) }]);
  assert.equal(more.length, 0);
  assert.equal(sessionTime("2027-01-04", one.from, one.to), "Friday 8 January, 20:00 to Saturday 9 January, 01:00");
  assert.equal(sessionTime("2027-01-04", 4 * 96 + 80, 5 * 96), "Friday 8 January, 20:00 to 24:00");
});
test("days and times are those of the Netherlands, whatever the computer is set to", () => {
  assert.deepEqual(dutchNow(Date.parse("2027-01-03T23:30:00Z")), { date: "2027-01-04", time: "00:30", day: 0, slot: 2, week: "2027-01-04" });
  assert.equal(new Date(dutchMoment("2027-07-02", 1200)).toISOString(), "2027-07-02T18:00:00.000Z");
  assert.deepEqual([utcOffset("2027-01-04"), utcOffset("2027-07-05")], ["UTC+1", "UTC+2"]);
  assert.equal(weekLabel("2027-01-04"), "4 Jan to 10 Jan 2027");
});
test("letters stay readable on old dark colours", () => assert.deepEqual([inkOn("#2563eb"), inkOn("#d8cf5e")], ["#ffffff", "#0b0b0c"]));
