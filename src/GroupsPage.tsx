import { useState } from "react";
import { api, send, why, type Folder, type Group, type GroupWeek, type User } from "./api";
import { GROUP_KEY, groupHours } from "./EditPage";
import { Failed, Icon, Key, paint, Sessions, useLoad, WeekBar, WeekGrid, type Say } from "./parts";
import { listed, PAINT, runs, session, toGrid } from "./schedule";

const people = (group: Group) => [group.owner, ...group.members.filter(member => member.id !== group.owner.id)];

export default function GroupsPage({ user, groups, folders, selected, select, reload, week, setWeek, plan, see, say }: {
  user: User; groups: Group[]; folders: Folder[]; selected: string; select: (id: string) => void; reload: () => Promise<void>; week: string; setWeek: (week: string) => void; plan: (id: string) => void; see: (username: string) => void; say: Say;
}) {
  const [shut, setShut] = useState<Record<string, boolean>>({}), [making, setMaking] = useState<"" | "group" | "folder">(""), [name, setName] = useState(""), [folder, setFolder] = useState(""), [busy, setBusy] = useState(false), [held, setHeld] = useState(""), [over, setOver] = useState<string | null>(null);
  const group = groups.find(item => item.id === selected) ?? groups[0];
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); await reload(); } catch (e) { say(why(e), true); } setBusy(false); };
  const make = (event: React.FormEvent) => { event.preventDefault(); void run(async () => {
    if (making === "folder") await send("POST", "/api/folders", { name });
    else { const r = await send<{ group: { id: string } }>("POST", "/api/groups", { name, folderId: folder || null }); select(r.group.id); }
    say(making === "folder" ? "Folder made." : "Group made. Add people to it under Settings."); setMaking(""); setName(""); setFolder("");
  }); };
  // An admin drags a group to another folder. The folder of quests fills itself.
  const letGo = () => { setHeld(""); setOver(null); };
  const put = (id: string, to: { id: string; name: string }) => { const moved = groups.find(x => x.id === id); if (moved && (moved.folderId ?? "") !== to.id) void run(async () => { await send("PUT", `/api/groups/${id}/folder`, { folderId: to.id || null }); setShut(old => ({ ...old, [to.id]: false })); say(to.id ? `${moved.name} is in ${to.name} now.` : `${moved.name} is not in a folder now.`); }); };
  const drop = (item: { id: string; name: string; quests: boolean }) => !held || item.quests ? {} : {
    onDragOver: (event: React.DragEvent) => { event.preventDefault(); setOver(item.id); },
    onDragLeave: (event: React.DragEvent) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); },
    onDrop: (event: React.DragEvent) => { event.preventDefault(); put(held, item); letGo(); },
  };
  const remove = (item: { id: string; name: string; empty: boolean }) => { if (item.empty || window.confirm(`Remove the folder ${item.name}? Its groups stay.`)) void run(async () => { await send("DELETE", `/api/folders/${item.id}`); if (folder === item.id) setFolder(""); say(`The folder ${item.name} is removed.`); }); };
  const list = [...folders, { id: "", name: "Not in a folder", quests: false, empty: true }].map(item => ({ ...item, groups: groups.filter(x => (x.folderId ?? "") === item.id) })).filter(item => item.groups.length || (user.isAdmin && (item.id || held)));
  return <div className="two"><div><h1>Groups</h1>
    {user.isAdmin && <div className="new"><div className="row">{(["group", "folder"] as const).map(kind => <button key={kind} type="button" className="b" aria-expanded={making === kind} onClick={() => { setMaking(making === kind ? "" : kind); setName(""); }}>New {kind}</button>)}</div>
      {making && <form onSubmit={make}><input key={making} type="text" autoFocus required maxLength={making === "group" ? 60 : 40} aria-label={`Name of the ${making}`} placeholder={`Name of the ${making}`} value={name} onChange={event => setName(event.target.value)} />
        {making === "group" && <select className="f" aria-label="Folder" value={folder} onChange={event => setFolder(event.target.value)}><option value="">No folder</option>{folders.filter(item => !item.quests).map(item => <option key={item.id} value={item.id}>In {item.name}</option>)}</select>}
        <button className="b solid" disabled={busy}>Make the {making}</button></form>}</div>}
    {list.map(item => <section className={`fold ${user.isAdmin ? "adm" : ""} ${over === item.id ? "over" : ""}`} key={item.id} {...drop(item)}><button type="button" aria-expanded={!shut[item.id]} onClick={() => setShut({ ...shut, [item.id]: !shut[item.id] })}><Icon n="caret-right" className="car" />{item.name}<span className="n">{item.groups.length}</span></button>
      {user.isAdmin && item.id && !item.quests && <button type="button" className="bin" disabled={busy} aria-label={`Remove the folder ${item.name}`} title="Remove the folder; its groups stay" onClick={() => remove(item)}><Icon n="trash" /></button>}
      {!shut[item.id] && (item.groups.length ? item.groups.map(x => <button key={x.id} type="button" className="g" draggable={!!user.isAdmin && !x.quest && !busy} onDragStart={event => { event.dataTransfer.setData("text/plain", x.name); event.dataTransfer.effectAllowed = "move"; setHeld(x.id); }} onDragEnd={letGo} aria-current={x.id === group?.id || undefined} onClick={() => select(x.id)}><i style={paint(x.color)} /><span><b>{x.name}</b><small>{people(x).length} {people(x).length === 1 ? "person" : "people"}, {x.owner.id === user.id ? (x.quest ? "you are the GM" : "you own it") : `${x.quest ? "GM" : "owner"} ${x.owner.username}`}</small></span></button>) : <p className="small none">{!item.empty ? "None of your groups" : user.isAdmin && !item.quests ? "Empty. Drag a group here." : "Empty"}</p>)}</section>)}
    {!groups.length && <p>You are not in a group yet. {user.isAdmin ? "" : "An admin can make one, and its owner adds you."}</p>}
  </div>{group && <Detail key={group.id} {...{ user, group, week, setWeek, plan, see, say, run, busy }} />}</div>;
}

function Detail({ user, group, week, setWeek, plan, see, say, run, busy }: { user: User; group: Group; week: string; setWeek: (week: string) => void; plan: (id: string) => void; see: (username: string) => void; say: Say; run: (work: () => Promise<void>) => Promise<void>; busy: boolean }) {
  const [tab, setTab] = useState<"calendar" | "settings">("calendar"), own = group.owner.id === user.id, members = people(group);
  const { data, loading, error, again } = useLoad(() => api<GroupWeek>(`/api/groups/${group.id}/schedule/${week}`), [group.id, week, members.map(member => member.id)], e => say(why(e), true));
  const grid = toGrid((data?.slots ?? []).map(slot => ({ day: slot.day, slot: slot.slot, available: slot.scheduledGroups.some(item => item.id === group.id) })));
  const leave = () => { if (window.confirm(`Leave ${group.name}?`)) void run(async () => { await send("DELETE", `/api/groups/${group.id}/members/${user.id}`); say(`You left ${group.name}.`); }); };
  return <div><div className="head"><div>{group.quest && <p className="kind">A quest in Urchin</p>}<h2 className="big">{group.name}</h2></div>
    <div className="row">{group.quest?.link && <a className="b" href={group.quest.link}>Open the quest</a>}{!own && !group.quest && <button type="button" className="lk" disabled={busy} onClick={leave}>Leave this group</button>}{own && <button type="button" className="b gold" onClick={() => plan(group.id)}>Plan a session</button>}</div></div>
    {own && <div className="tabs" role="tablist" aria-label={group.name}>{([["calendar", "Calendar"], ["settings", "Settings"]] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{label}</button>)}</div>}
    {own && tab === "settings" ? <Settings {...{ user, group, members, run, busy, say }} /> : <>
      <WeekBar week={week} setWeek={setWeek} />
      <ul className="who" aria-label="Who has finished this week">{members.map(member => { const done = !!data?.finishedMembers.includes(member.username); return <li key={member.id} className={done ? "" : "no"}>{done ? <Icon n="check" /> : <span className="bx" {...(data && { role: "img", title: "Week not finished", "aria-label": "Week not finished" })} />}<button type="button" className="lk" title={`See the week of ${member.username}`} onClick={() => see(member.username)}>{member.username}</button></li>; })}</ul>
      {error ? <Failed again={again} /> : <><WeekGrid week={week} loading={loading} free={day => data ? data.slots.filter(slot => slot.day === day && !slot.cannot.length).length / 4 : 0} parts={day => [...groupHours(data, day, group.id), ...runs(96, slot => grid[day][slot]).map(({ from, to }) => session(group, from, to))]} />
        <Key items={GROUP_KEY} color={{ color: group.color, label: "Session of this group" }} />
        {data && <Sessions week={week} layers={[{ ...group, grid }]} none={own ? "Nothing planned this week." : `Nothing planned this week. ${group.owner.username} plans the sessions.`} />}</>}
    </>}</div>;
}

function Settings({ user, group, members, run, busy, say }: { user: User; group: Group; members: User[]; run: (work: () => Promise<void>) => Promise<void>; busy: boolean; say: Say }) {
  const [name, setName] = useState(""), [heir, setHeir] = useState(""), others = members.filter(member => member.id !== user.id), at = `/api/groups/${group.id}`;
  const colours = PAINT.some(([color]) => color === group.color.toLowerCase()) ? PAINT : [[group.color.toLowerCase(), "The colour it has now"] as [string, string], ...PAINT];
  const add = (event: React.FormEvent) => { event.preventDefault(); void run(async () => { await send("POST", `${at}/members`, { username: name.trim() }); setName(""); }); };
  return <><div className="sect"><h3>Colour</h3><div className="sw">{colours.map(([color, label]) => <button key={color} type="button" style={paint(color)} title={label} aria-label={label} aria-pressed={group.color.toLowerCase() === color} disabled={busy} onClick={() => void run(async () => { await send("PATCH", at, { color }); })} />)}</div></div>
    {group.quest ? <div className="sect"><h3>Members</h3><p>{listed(members.map(member => member.username))}</p><p>This group belongs to a quest. Who is in it, and when it ends, is decided in Urchin.</p></div> : <>
      <div className="sect"><h3>Members</h3>{others.length ? <ul className="members">{others.map(member => <li key={member.id}><b>{member.username}</b><button type="button" className="lk" disabled={busy} onClick={() => { if (window.confirm(`Remove ${member.username} from ${group.name}?`)) void run(async () => { await send("DELETE", `${at}/members/${member.id}`); }); }}>Remove</button></li>)}</ul> : <p>Only you so far.</p>}
        <form className="find" onSubmit={add}><input type="text" required maxLength={24} aria-label="Username" placeholder="Username" value={name} onChange={event => setName(event.target.value)} /><button className="b" disabled={busy}>Add</button></form></div>
      <div className="sect"><h3>Give it to someone else</h3>{others.length ? <form className="find" onSubmit={event => { event.preventDefault(); const to = others.find(member => member.id === heir); if (to && window.confirm(`Make ${to.username} the owner of ${group.name}? You stay in it as a member.`)) void run(async () => { await send("POST", `${at}/transfer`, { userId: to.id }); say(`${to.username} owns ${group.name} now.`); }); }}><select className="f" required aria-label="New owner" value={heir} onChange={event => setHeir(event.target.value)}><option value="">Choose a member</option>{others.map(member => <option key={member.id} value={member.id}>{member.username}</option>)}</select><button className="b" disabled={busy}>Give</button></form> : <p>Add a member first.</p>}</div>
      <div className="sect"><h3>Remove the group</h3><div><button type="button" className="b" disabled={busy} onClick={() => { if (window.confirm(`Remove ${group.name} and all its sessions? This cannot be undone.`)) void run(async () => { await send("DELETE", at); say(`${group.name} is removed.`); }); }}>Remove this group</button></div></div></>}</>;
}
