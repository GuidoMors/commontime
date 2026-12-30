import type { Layer, Overrides, Slot } from "./api";

/** A week of quarters: seven days of 96, from Monday 00:00, in Dutch time. */
export type Grid = boolean[][];
export type Scope = "weekly" | "biweekly" | "week";
/** A part of a day that looks the same. `className` is a pattern; `color` and `name` make it a session. */
export type Part = { from: number; to: number; className?: string; color?: string; name?: string; faded?: boolean; title: string };

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** The same colours as GROUP_COLORS in availability-planner/server/src/index.ts. */
export const PAINT: [string, string][] = [["#d8cf5e", "Yellow"], ["#dd9e62", "Clay"], ["#8fc6ba", "River"], ["#b8a5e3", "Violet"], ["#f08c7f", "Red"], ["#a9b777", "Moss"], ["#8db4e2", "Blue"], ["#e3a5c8", "Pink"], ["#c9aa5e", "Sand"], ["#b3b3b5", "Ash"]];
export const emptyGrid = (): Grid => Array.from({ length: 7 }, () => Array<boolean>(96).fill(false));
export const toGrid = (slots: Slot[]): Grid => { const grid = emptyGrid(); for (const s of slots) if (grid[s.day]) grid[s.day][s.slot] = s.available; return grid; };
export const toSlots = (grid: Grid): Slot[] => grid.flatMap((row, day) => row.map((available, slot) => ({ day, slot, available })));
export const clock = (slot: number) => `${String(Math.floor(slot / 4)).padStart(2, "0")}:${String(slot % 4 * 15).padStart(2, "0")}`;
export const hours = (row: boolean[]) => row.filter(Boolean).length / 4;
export const listed = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
/** Dark letters, or white ones on the darker colours that older groups can have. */
export const inkOn = (color: string) => { const [r, g, b] = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 125 ? "#0b0b0c" : "#ffffff"; };

/** Joins neighbouring quarters with the same value; empty values are left out. */
export function runs<T>(length: number, at: (index: number) => T): { from: number; to: number; value: NonNullable<T> }[] {
  const out: { from: number; to: number; value: NonNullable<T> }[] = [];
  for (let from = 0; from < length;) {
    const value = at(from);
    let to = from + 1;
    while (to < length && at(to) === value) to++;
    if (value) out.push({ from, to, value });
    from = to;
  }
  return out;
}

const LOOKS = { "week-added": "Added this week", "week-removed": "Removed this week", "biweekly-added": "Added every other week", "biweekly-removed": "Removed every other week" };
export type Change = keyof typeof LOOKS;
export const CHANGES = Object.entries(LOOKS) as [Change, string][];
/** Changed hours: `week` for this week only, `biweekly` for every other week. */
export function ownHours(grid: Grid, day: number, changed: { week?: Grid; biweekly?: Grid }): Part[] {
  return runs(96, slot => {
    const can = grid[day][slot], kind = changed.week?.[day][slot] ? "week" : changed.biweekly?.[day][slot] ? "biweekly" : "";
    return kind ? `${kind}-${can ? "added" : "removed"}` : can ? "can" : "";
  }).map(({ from, to, value }) => ({ from, to, className: value, title: `${clock(from)} to ${clock(to)}: ${value === "can" ? "can" : LOOKS[value as Change].toLowerCase()}` }));
}
export const differs = (grid: Grid, base: Grid): Grid => grid.map((row, day) => row.map((value, slot) => value !== base[day][slot]));
export const changedBy = (overrides: Overrides) => {
  const mark = (slots: Slot[]) => toGrid(slots.map(slot => ({ ...slot, available: true })));
  return { week: mark(overrides.specificWeek), biweekly: mark(overrides.biweekly) };
};
export const session = (group: { name: string; color: string }, from: number, to: number, faded = false): Part => ({ from, to, color: group.color, name: group.name, faded, title: `${group.name}, ${clock(from)} to ${clock(to)}` });
export const sessionParts = (layers: { name: string; color: string; grid: Grid }[], day: number) => layers.flatMap(layer => runs(96, slot => layer.grid[day][slot]).map(({ from, to }) => session(layer, from, to)));
export const toLayers = (layers: Layer[]) => layers.map(layer => ({ id: layer.id, name: layer.name, color: layer.color, grid: toGrid(layer.slots) }));

/** The sessions of a week in order. One that goes on after midnight is one session. */
export function sessionList(layers: { id: string; name: string; color: string; grid: Grid }[]) {
  return layers.flatMap(layer => runs(672, i => layer.grid[Math.floor(i / 96)][i % 96]).map(({ from, to }) => ({ id: layer.id, name: layer.name, color: layer.color, from, to }))).sort((a, b) => a.from - b.from);
}

// Dates are YYYY-MM-DD. Whatever the computer is set to, a day is a day in the Netherlands.
export const ZONE = "Europe/Amsterdam";
const DAY = 86_400_000;
const asDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
export const addDays = (date: string, days: number) => new Date(asDate(date).getTime() + days * DAY).toISOString().slice(0, 10);
export const isDate = (text: string | null): text is string => !!text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(asDate(text).getTime());
export const mondayOf = (date: string) => addDays(date, -((asDate(date).getUTCDay() + 6) % 7));
export const show = (date: string, options: Intl.DateTimeFormatOptions) => asDate(date).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
const parts = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const wall = (at: number) => { const p = Object.fromEntries(parts.formatToParts(at).map(x => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
/** What the Dutch clock and calendar show at a moment. */
export function dutchNow(at = Date.now()) {
  const now = new Date(wall(at)), date = now.toISOString().slice(0, 10);
  return { date, time: now.toISOString().slice(11, 16), day: (now.getUTCDay() + 6) % 7, slot: (now.getUTCHours() * 60 + now.getUTCMinutes()) / 15, week: mondayOf(date) };
}
export function dutchMoment(date: string, minutes: number): number {
  const wanted = asDate(date).getTime() + minutes * 60_000, first = wanted - (wall(wanted) - wanted);
  return wanted - (wall(first) - first);
}
/** UTC+1 in winter, UTC+2 in summer. */
export const utcOffset = (date: string) => { const at = dutchMoment(date, 720); return `UTC+${Math.round((wall(at) - at) / 3_600_000)}`; };
export const weekLabel = (week: string) => `${show(week, { day: "numeric", month: "short" })} to ${show(addDays(week, 6), { day: "numeric", month: "short", year: "numeric" })}`;
export const longDay = (date: string) => show(date, { weekday: "long", day: "numeric", month: "long" });
/** A session from quarter to quarter of a week, such as "Friday 8 January, 20:00 to 24:00". */
export function sessionTime(week: string, from: number, to: number) {
  const day = Math.floor(from / 96), last = Math.floor((to - 1) / 96);
  return `${longDay(addDays(week, day))}, ${clock(from % 96)} to ${last > day ? `${longDay(addDays(week, last))}, ` : ""}${clock(to - last * 96)}`;
}
