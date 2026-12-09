import { test } from "node:test";
import assert from "node:assert/strict";
import { groupEditorSlot, scheduleBackground } from "./schedule-colors.ts";

test("scheduled group colours share the bottom half evenly", () => {
  assert.equal(scheduleBackground("green", ["red"]), "linear-gradient(to bottom, green 0% 50%, red 50% 100%)");
  assert.equal(scheduleBackground("green", ["red", "blue"]), "linear-gradient(to bottom, green 0% 50%, red 50% 75%, blue 75% 100%)");
  assert.equal(scheduleBackground("green", ["red", "blue", "purple"]), "linear-gradient(to bottom, green 0% 50%, red 50% 66.66666666666667%, blue 66.66666666666667% 83.33333333333334%, purple 83.33333333333334% 100%)");
});

test("unsplit colour bands can cover the whole slot", () => {
  assert.equal(scheduleBackground("green", ["red"], false), "red");
  assert.equal(scheduleBackground("green", ["red", "blue"], false), "linear-gradient(to bottom, red 0% 50%, blue 50% 100%)");
});

test("group editor keeps availability visible and shows overlapping reservations", () => {
  const group = { id: "a", name: "Alpha", color: "red" };
  const slot = { status: "yellow", unavailable: ["Sam"], scheduledGroups: [
    { ...group, players: ["Sam"] },
    { id: "b", name: "Beta", color: "blue", players: ["Sam"] }
  ] };
  assert.deepEqual(groupEditorSlot(slot, group, true), {
    background: "linear-gradient(to bottom, #f2c94c 0% 50%, red 50% 75%, blue 75% 100%)",
    label: "Unavailable: Sam; Scheduled: Alpha: Sam; Beta: Sam"
  });
  assert.deepEqual(groupEditorSlot(slot, group, false), {
    background: "linear-gradient(to bottom, #f2c94c 0% 50%, blue 50% 100%)",
    label: "Unavailable: Sam; Scheduled: Beta: Sam"
  });
  assert.equal(groupEditorSlot({ status: "red", unavailable: ["Sam", "Alex"], scheduledGroups: [] }, group, false).background, "var(--personal-unavailable)");
  assert.equal(groupEditorSlot({ status: "green", unavailable: [], scheduledGroups: [] }, group, false).background, "#38bd8a");
  assert.equal(groupEditorSlot({ status: "green", unavailable: [], scheduledGroups: [] }, { ...group, players: ["Alex", "Sam"] }, true).label, "Everyone available; Scheduled: Alpha: Alex, Sam");
});
