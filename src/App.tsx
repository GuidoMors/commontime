import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import AdminPage, { RecoveryKey } from "./AdminPage";
import { api, send, why, type Folder, type Group, type User } from "./api";
import EditPage from "./EditPage";
import GroupsPage from "./GroupsPage";
import { AwayNotice, Clock, useDutchNow } from "./parts";
import SchedulePage from "./SchedulePage";
import { dutchNow, isDate, mondayOf } from "./schedule";
import SignIn from "./SignIn";

type Page = "schedule" | "edit" | "groups" | "admin";
/** Urchin links here as /?quest=<id of its group>&week=<date>. */
const asked = () => { const query = new URLSearchParams(window.location.search), week = query.get("week"); return { quest: query.get("quest"), week: isDate(week) ? mondayOf(week) : null }; };

export default function App() {
  const [user, setUser] = useState<User | null>(null), [ready, setReady] = useState(false), [recoveryKey, setRecoveryKey] = useState("");
  const [page, setPage] = useState<Page>("schedule"), [week, setWeek] = useState(() => dutchNow().week), [person, setPerson] = useState(""), [target, setTarget] = useState(""), [selected, setSelected] = useState("");
  const [groups, setGroups] = useState<Group[] | null>(null), [folders, setFolders] = useState<Folder[]>([]), [link, setLink] = useState<{ quest: string | null; week: string | null } | null>(asked), [from, setFrom] = useState("");
  const [toast, setToast] = useState<{ text: ReactNode; wrong: boolean } | null>(null), guard = useRef<() => boolean>(() => true), now = useDutchNow();
  const say = useCallback((text: ReactNode, wrong = false) => setToast({ text, wrong }), []);
  useEffect(() => { if (!toast || toast.wrong) return; const timer = setTimeout(() => setToast(null), 4000); return () => clearTimeout(timer); }, [toast]);

  const userId = user?.id ?? null;
  const load = useCallback(async () => {
    try { const r = await api<{ groups: Group[]; folders: Folder[] }>("/api/groups"); setGroups(old => JSON.stringify(old) === JSON.stringify(r.groups) ? old : r.groups); setFolders(old => JSON.stringify(old) === JSON.stringify(r.folders) ? old : r.folders); } catch (error) { say(why(error), true); }
  }, [say]);
  useEffect(() => { api<{ user: User | null }>("/api/auth/me").then(r => setUser(r.user), () => {}).finally(() => setReady(true)); }, []);
  // The login is shared with Voedgoem, so signing in or out there should show here when somebody comes back.
  useEffect(() => {
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      let current: User | null;
      try { current = (await api<{ user: User | null }>("/api/auth/me")).user; } catch { return; }
      if ((current?.id ?? null) === userId) return;
      if (userId) window.location.reload(); else setUser(current);
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    void load();
    if (page !== "groups" && page !== "edit") return;
    const again = () => { if (document.visibilityState === "visible") void load(); }, timer = setInterval(again, 60_000);
    window.addEventListener("focus", again);
    return () => { window.removeEventListener("focus", again); clearInterval(timer); };
  }, [userId, page, load]);

  // Somebody came from Urchin: the GM goes to the group, a player to their own hours.
  useEffect(() => {
    if (!user || !groups || !link) return;
    setLink(null);
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    if (link.week) setWeek(link.week);
    if (link.quest === null && !link.week) return;
    const group = link.quest === null ? undefined : groups.find(item => item.quest?.id === link.quest);
    if (group) { setFrom(group.id); setSelected(group.id); }
    setTarget("");
    setPage(group?.owner.id === user.id ? "groups" : "edit");
  }, [user, groups, link]);

  const go = (next: Page, change?: () => void) => { if (page === "edit" && !guard.current()) return; if (next !== page && !from) setWeek(dutchNow().week); if (next === "edit") setTarget(""); if (next === "schedule") setPerson(""); setPage(next); change?.(); window.scrollTo(0, 0); };
  const owns = !target || !groups || groups.some(group => group.id === target && group.owner.id === userId);
  useEffect(() => { if (!owns) { setTarget(""); say("You do not own this group any more, so you cannot plan its sessions.", true); } }, [owns, say]);
  const leave = async () => {
    if (page === "edit" && !guard.current()) return;
    try { await send("POST", "/api/auth/logout"); } catch (error) { say(why(error), true); return; }
    guard.current = () => true;
    setUser(null); setGroups(null); setFolders([]); setPage("schedule"); setPerson(""); setTarget(""); setSelected(""); setFrom(""); setRecoveryKey(""); setToast(null);
  };

  if (!ready) return <div className="app"><p className="wait" role="status">Loading</p></div>;
  if (!user) return <div className="app"><SignIn enter={(who, key) => { setUser(who); if (key) setRecoveryKey(key); }} /></div>;
  const came = groups?.find(group => group.id === from), gm = came?.owner.id === user.id;
  const pages: [Page, string][] = [["schedule", "Schedule"], ["edit", "Edit schedule"], ["groups", "Groups"], ...(user.isAdmin ? [["admin", "Admin"] as [Page, string]] : [])];
  return <div className="app">
    <header className="bar"><div className="name">Commontime</div><nav aria-label="Pages">{pages.map(([value, label]) => <button key={value} type="button" className={value === "admin" ? "ad" : ""} aria-current={page === value ? "page" : undefined} onClick={() => go(value)}>{label}</button>)}</nav><span className="sp" />
      <div className="zone"><Clock /><div><b>{now.time}</b><span className="sub">Dutch time</span></div></div><div className="me"><span className="nm">{user.username}</span><button type="button" className="lk" onClick={() => void leave()}>Sign out</button></div></header>
    <AwayNotice date={now.date} />
    {came?.quest && <div className="say gold"><p>{gm ? <>You came from <b>{came.name}</b> in Urchin. You are its GM, so you plan the sessions here.</> : <><b>{came.name}</b> in Urchin wants to know when you can play. Fill in your week and press “This week is finished”.</>}</p>{came.quest.link && <a className="b" href={came.quest.link}>Back to the quest</a>}</div>}
    <main>
      {recoveryKey && <RecoveryKey title="Save your recovery key" text="It is shown only once. You need it when you forget your password, and whoever has it can change your password." value={recoveryKey} close={() => setRecoveryKey("")} say={say} />}
      {page === "schedule" && <SchedulePage user={user} person={person} setPerson={setPerson} week={week} setWeek={setWeek} edit={() => { setTarget(""); setPage("edit"); window.scrollTo(0, 0); }} fail={say} />}
      {page === "edit" && <EditPage user={user} groups={groups ?? []} target={owns ? target : ""} setTarget={setTarget} week={week} setWeek={setWeek} guard={guard} fromQuest={!!came && !gm} say={say} />}
      {page === "groups" && (groups ? <GroupsPage user={user} groups={groups} folders={folders} selected={selected} select={setSelected} reload={load} week={week} setWeek={setWeek} say={say} plan={id => { setTarget(id); setPage("edit"); window.scrollTo(0, 0); }} see={name => go("schedule", () => setPerson(name === user.username ? "" : name))} /> : <p className="wait" role="status">Loading</p>)}
      {page === "admin" && user.isAdmin && <AdminPage folders={folders} reload={load} say={say} />}
    </main>
    {toast && <div className="toast" role={toast.wrong ? "alert" : "status"}><span>{toast.text}</span><button type="button" aria-label="Close" onClick={() => setToast(null)}>×</button></div>}
  </div>;
}
