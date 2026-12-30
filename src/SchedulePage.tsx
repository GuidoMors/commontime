import { useState } from "react";
import { api, type Layer, type Overrides, type Slot, type User } from "./api";
import { Failed, Icon, Key, Sessions, useLoad, WeekBar, WeekGrid, type Say } from "./parts";
import { changedBy, CHANGES, emptyGrid, hours, ownHours, sessionParts, toGrid, toLayers } from "./schedule";

type Week = { name: string; hours: Slot[]; overrides: Overrides; groups: Layer[]; finished: boolean | null };

export default function SchedulePage({ user, person, setPerson, week, setWeek, edit, fail }: { user: User; /** somebody else, or "" for yourself */ person: string; setPerson: (name: string) => void; week: string; setWeek: (week: string) => void; edit: () => void; fail: Say }) {
  const [find, setFind] = useState("");
  const { data, loading, error, again } = useLoad<Week>(async () => {
    if (person) {
      const r = await api<{ user: { username: string }; custom: Slot[]; overrides: Overrides; groups: Layer[] }>(`/api/users/${encodeURIComponent(person)}/schedule/${week}`);
      return { name: r.user.username, hours: r.custom, overrides: r.overrides, groups: r.groups, finished: null };
    }
    const [r, done] = await Promise.all([api<{ everyone: Slot[]; overrides: Overrides; groups: Layer[] }>(`/api/schedule/layers/${week}`), api<{ finished: boolean }>(`/api/schedule/finished/${week}`)]);
    return { name: "", hours: r.everyone, overrides: r.overrides, groups: r.groups, finished: done.finished };
  }, [user.id, person, week], e => fail(e instanceof Error ? e.message : "This could not be loaded.", true));
  const grid = data ? toGrid(data.hours) : emptyGrid(), changed = data ? changedBy(data.overrides) : {}, layers = data ? toLayers(data.groups) : [];
  const search = (event: React.FormEvent) => { event.preventDefault(); const name = find.trim(); if (name) setPerson(name.toLowerCase() === user.username.toLowerCase() ? "" : name); setFind(""); };
  return <>
    <div className="head"><h1>{person ? `${data?.name || person}’s week` : "Your week"}</h1><form className="find" onSubmit={search}><input type="text" aria-label="Username" placeholder="See someone’s week" maxLength={24} value={find} onChange={event => setFind(event.target.value)} /><button className="b">Show</button></form></div>
    <WeekBar week={week} setWeek={setWeek} />
    {error ? <Failed again={again} /> : <>
      <WeekGrid week={week} loading={loading} finished={!!data?.finished} free={day => hours(grid[day])} parts={day => [...ownHours(grid, day, changed), ...sessionParts(layers, day)]} />
      <Key items={[["can", "Can"], ["", "Cannot"], ...CHANGES]} color={layers[0] && { color: layers[0].color, label: "Session, in the colour of its group" }} />
      <div className="foot">{person ? <p /> : <p className={data?.finished ? "fin-text" : ""}>{data?.finished && <Icon n="check" />} <b>{!data ? "" : data.finished ? "This week is finished." : "This week is not finished yet."}</b> {!data ? "" : data.finished ? "Your groups know they can count on it." : "Your groups cannot tell yet if it is right."}</p>}
        {person ? <button type="button" className="b" onClick={() => setPerson("")}>Your own week</button> : <button type="button" className="b solid" onClick={edit}><Icon n="pencil" />Edit schedule</button>}</div>
      {data && <Sessions week={week} layers={layers} none="No sessions this week." />}
    </>}
  </>;
}
