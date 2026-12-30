import { useEffect, useRef, useState } from "react";
import { api, send, why, type Group, type GroupWeek, type Layer, type Overrides, type Slot, type User } from "./api";
import { Failed, Icon, Key, useLoad, WeekBar, WeekGrid, ZoneNote, type Say } from "./parts";
import { changedBy, CHANGES, differs, emptyGrid, hours, listed, ownHours, runs, session, sessionList, sessionParts, sessionTime, toGrid, toLayers, toSlots, weekLabel, type Grid, type Part, type Scope } from "./schedule";

interface Loaded { grid: Grid; /** the hours that come back every week */ usual: Grid; /** what this week would be without its own changes */ base: Grid; overrides: Overrides; layers: ReturnType<typeof toLayers>; people: GroupWeek | null; finished: boolean }
const NO: Overrides = { biweekly: [], specificWeek: [] };

/** Your own hours, or, for the owner of a group, its sessions. */
export default function EditPage({ user, groups, target, setTarget, week, setWeek, guard, fromQuest, say }: {
  user: User; groups: Group[]; /** the id of a group, or "" for your own schedule */ target: string; setTarget: (id: string) => void; week: string; setWeek: (week: string) => void;
  /** asked before anything takes you away from hours that are not saved */ guard: React.MutableRefObject<() => boolean>; fromQuest: boolean; say: Say;
}) {
  const [scope, setScope] = useState<Scope>("week"), [draft, setDraft] = useState<Grid | null>(null), [busy, setBusy] = useState(false);
  const owned = groups.filter(group => group.owner.id === user.id), group = owned.find(item => item.id === target), at = group ? `/api/schedule/group/${group.id}` : "/api/schedule";
  const { data, fresh, loading, error, again } = useLoad<Loaded>(async () => {
    if (target) {
      const [standard, now, people] = await Promise.all([
        api<{ slots: Slot[] }>(`${at}/standard`),
        scope === "weekly" ? null : scope === "biweekly" ? api<{ groups: Layer[] }>(`/api/schedule/biweekly/${week}`).then(r => ({ slots: r.groups.find(layer => layer.id === target)?.slots ?? [] })) : api<{ slots: Slot[] }>(`${at}/custom/${week}`),
        api<GroupWeek>(`/api/groups/${target}/schedule/${week}`)
      ]);
      const usual = toGrid(standard.slots);
      return { grid: now ? toGrid(now.slots) : usual, usual, base: usual, overrides: NO, layers: [], people, finished: false };
    }
    const [standard, done] = await Promise.all([api<{ slots: Slot[]; groups: Layer[] }>("/api/schedule/standard"), scope === "week" ? api<{ finished: boolean }>(`/api/schedule/finished/${week}`) : { finished: false }]), usual = toGrid(standard.slots);
    if (scope === "weekly") return { grid: usual, usual, base: usual, overrides: NO, layers: toLayers(standard.groups), people: null, finished: false };
    if (scope === "biweekly") { const r = await api<{ everyone: Slot[]; groups: Layer[] }>(`/api/schedule/biweekly/${week}`); return { grid: toGrid(r.everyone), usual, base: usual, overrides: NO, layers: toLayers(r.groups), people: null, finished: false }; }
    const [r, more] = await Promise.all([api<{ slots: Slot[]; baseSlots: Slot[] }>(`/api/schedule/custom/${week}`), api<{ overrides: Overrides; groups: Layer[] }>(`/api/schedule/layers/${week}`)]);
    return { grid: toGrid(r.slots), usual, base: toGrid(r.baseSlots), overrides: more.overrides, layers: toLayers(more.groups), people: null, finished: done.finished };
  }, [user.id, target, scope, week], e => say(why(e), true));
  const [finished, setFinished] = useState(false);
  useEffect(() => { if (data) { setDraft(null); setFinished(data.finished); } }, [data]);
  const grid = draft ?? data?.grid ?? emptyGrid(), drawn = !!draft && !!data && fresh && draft.some((row, day) => row.some((value, slot) => value !== data.grid[day][slot]));
  /** only your own hours of one week can be finished */
  const own = !target && scope === "week", switched = own && !!data && fresh && finished !== data.finished, dirty = drawn || switched;
  const state = useRef({ dirty, busy }); state.current = { dirty, busy };
  const leave = () => !state.current.busy && (!state.current.dirty || window.confirm("Your changes are not saved. Leave them?"));
  useEffect(() => { guard.current = leave; const stay = (event: BeforeUnloadEvent) => { if (state.current.dirty) event.preventDefault(); }; window.addEventListener("beforeunload", stay); return () => { guard.current = () => true; window.removeEventListener("beforeunload", stay); }; }, []);
  const move = (change: () => void) => { if (!leave()) return; setDraft(null); if (data) setFinished(data.finished); change(); };
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); } catch (e) { say(why(e), true); } setBusy(false); };
  const store = async () => {
    const slots = toSlots(grid);
    if (!drawn) { /* only the switch */ }
    else if (scope === "weekly") await send("PUT", `${at}/standard`, { slots });
    else if (scope === "biweekly") await (group ? send("PUT", `${at}/biweekly/${week}`, { slots }) : send("PUT", `/api/schedule/biweekly/${week}`, { everyone: slots, groups: [] }));
    else await send("PUT", `${at}/custom/${week}`, { slots });
    if (switched) await send("PUT", `/api/schedule/finished/${week}`, { finished });
  };
  const save = () => run(async () => { await store(); again(); say(!group ? (fromQuest && own && finished ? "Saved. You can go back to the quest." : "Saved.") : group.quest ? "Planned. The quest in Urchin shows it too." : "Planned."); });
  const clear = () => {
    const what = scope === "biweekly" ? "all changes to every other week" : `the changes to ${weekLabel(week)}`;
    if (!window.confirm(`Undo ${what}${group ? ` for ${group.name}` : ""}? The hours of every week count again.`)) return;
    void run(async () => { if (scope === "biweekly") await send("DELETE", `/api/schedule/biweekly/${week}`, group ? { groupId: group.id } : {}); else await send("DELETE", `${at}/custom/${week}`); setDraft(null); again(); say("Undone."); });
  };
  const change = (day: number, row: boolean[]) => setDraft(old => (old ?? grid).map((x, i) => i === day ? row : x));

  const cell = (day: number, slot: number) => data?.people?.slots[day * 96 + slot], other = (day: number, slot: number) => cell(day, slot)?.scheduledGroups.find(item => item.id !== target);
  const look = (day: number): Part[] => {
    if (!group) return [...ownHours(grid, day, scope === "weekly" || !data ? {} : scope === "biweekly" ? { biweekly: differs(grid, data.usual) } : { week: differs(grid, data.base), biweekly: changedBy(data.overrides).biweekly }), ...sessionParts(data?.layers ?? [], day)];
    return [...groupHours(data?.people ?? null, day, group.id), ...runs(96, slot => grid[day][slot]).map(({ from, to }) => session(group, from, to))];
  };
  const planned = group ? sessionList([{ ...group, grid }]) : [];
  return <>
    <div className="head"><h1>{group ? `Plan ${group.name}` : "When can you?"}</h1></div>
    <div className="set">
      {owned.length > 0 && <label>Schedule<select className="f" value={group?.id ?? ""} disabled={busy} onChange={event => { const id = event.target.value; move(() => { setTarget(id); setScope("week"); }); }}><option value="">Your own schedule</option>{owned.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      <div><span id="scope">{group ? "Plan it for" : "Change"}</span><div className="seg" role="group" aria-labelledby="scope">{([["weekly", "Every week"], ["biweekly", "Every other week"], ["week", "Only this week"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={scope === value} disabled={busy} onClick={() => { if (scope !== value) move(() => setScope(value)); }}>{label}</button>)}</div></div>
    </div>
    {group || scope !== "weekly" ? <WeekBar week={week} disabled={busy} setWeek={next => move(() => setWeek(next))} /> : <div className="wk"><ZoneNote week={week} /></div>}
    {scope === "biweekly" && <p className="hint">These hours come back every other week, counted from this week.</p>}
    {group && <p className="hint">Drag over the hours to plan a session. Drag over a session to remove it.</p>}
    {error ? <Failed again={again} /> : <>
      <WeekGrid week={week} dated={!!group || scope !== "weekly"} loading={loading} finished={own && finished} free={day => group ? Array.from({ length: 96 }, (_, slot) => cell(day, slot)).filter(item => item && !item.cannot.length).length / 4 : hours(grid[day])} parts={look}
        edit={fresh && !busy ? { grid, change, blocked: group ? (day, slot) => !!other(day, slot) : undefined } : undefined} />
      {group ? <Key items={GROUP_KEY} color={{ color: group.color, label: "Your session" }} /> : <Key items={[["can", "You can"], ["", "You cannot"], ...CHANGES.filter(([kind]) => scope === "week" || (scope === "biweekly" && kind.startsWith("biweekly")))]} />}
      {group && data?.people && <div className="verdict">{planned.length ? planned.map(s => {
        const cannot = [...new Set(Array.from({ length: s.to - s.from }, (_, i) => data.people!.slots[s.from + i]?.cannot ?? []).flat())];
        return <p key={s.from}><b>{sessionTime(week, s.from, s.to)}, Dutch time.</b> {cannot.length ? `${listed(cannot)} cannot make all of it.` : "Everyone can."}</p>;
      }) : <p>Nothing planned this week. White hours suit everyone.</p>}<Unfinished people={data.people} /></div>}
      <div className="foot"><p>{dirty ? <b>Not saved yet.</b> : fresh ? "Everything is saved." : ""}</p>
        {scope !== "weekly" && <button type="button" className="lk" disabled={busy || !fresh} onClick={clear}>{scope === "biweekly" ? "Undo all changes to every other week" : "Undo all changes to this week"}</button>}
        <button type="button" className={`b ${group ? "gold" : "solid"}`} disabled={busy || !dirty} onClick={() => void save()}>{group ? "Plan it" : "Save"}</button>
        {own && <button type="button" className="b fin" role="switch" aria-checked={finished} aria-label="Finished" title={finished ? "Click when this week is not finished after all" : "Click when your hours for this week are right"} disabled={busy || !fresh} onClick={() => setFinished(!finished)}>{finished ? <><Icon n="check" />Finished</> : <><span className="bx" />Unfinished</>}</button>}</div>
    </>}
  </>;
}

export const GROUP_KEY: [string, string][] = [["can", "Everyone can"], ["most", "One cannot"], ["", "More cannot"]];
/** When a group can, with the sessions its people have in other groups than this one. */
export function groupHours(people: GroupWeek | null, day: number, own: string): Part[] {
  if (!people) return [];
  const at = (slot: number) => people.slots[day * 96 + slot];
  const cannot = runs(96, slot => { const l = at(slot)?.cannot; return !l ? "" : l.length ? `-${l.join(", ")}` : "all"; }).map(({ from, to, value }): Part => {
    const names = value === "all" ? [] : value.slice(1).split(", ");
    return { from, to, className: !names.length ? "can" : names.length === 1 && people.members.length > 1 ? "most" : "none", title: names.length ? `${listed(names)} cannot` : "Everyone can" };
  });
  const others = new Map(people.slots.flatMap(slot => slot.scheduledGroups).filter(item => item.id !== own).map(item => [item.id, item]));
  return cannot.concat([...others.values()].flatMap(item => runs(96, slot => !!at(slot)?.scheduledGroups.some(x => x.id === item.id)).map(({ from, to }) => session(item, from, to, true))));
}
export const Unfinished = ({ people }: { people: GroupWeek }) => { const late = people.members.filter(name => !people.finishedMembers.includes(name)); return late.length ? <p className="small">{listed(late)} {late.length === 1 ? "has" : "have"} not finished this week yet, so this may still change.</p> : null; };
