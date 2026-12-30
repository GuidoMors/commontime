import { useState } from "react";
import { api, send, why, type AdminGroup, type AdminUser, type Folder } from "./api";
import { Failed, Icon, paint, useLoad, type Say } from "./parts";

export default function AdminPage({ folders, reload, say }: { folders: Folder[]; reload: () => Promise<void>; say: Say }) {
  const [tab, setTab] = useState<"folders" | "users">("folders");
  return <><h1>Admin</h1><div className="tabs" role="tablist" aria-label="Admin">{([["folders", "Folders"], ["users", "Users"]] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{label}</button>)}</div>{tab === "folders" ? <Folders {...{ folders, reload, say }} /> : <Users say={say} />}</>;
}

function Folders({ folders, reload, say }: { folders: Folder[]; reload: () => Promise<void>; say: Say }) {
  const { data, loading, error, again } = useLoad(() => api<{ groups: AdminGroup[] }>("/api/admin/groups"), [], e => say(why(e), true)), [name, setName] = useState(""), [busy, setBusy] = useState(false), [held, setHeld] = useState(""), [over, setOver] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => { setBusy(true); try { await work(); await reload(); again(); } catch (e) { say(why(e), true); } setBusy(false); };
  const put = (id: string, folderId: string) => { if ((data?.groups.find(group => group.id === id)?.folderId ?? "") !== folderId) void run(() => send("PUT", `/api/groups/${id}/folder`, { folderId: folderId || null })); };
  if (error) return <Failed again={again} />;
  return <><div className="head"><p>Drag a group into a folder, or choose the folder behind its name. Everyone sees the folders their own groups are in.</p><form className="find" onSubmit={event => { event.preventDefault(); void run(() => send("POST", "/api/folders", { name })).then(() => setName("")); }}><input type="text" required maxLength={40} aria-label="Name of the folder" placeholder="Name of a new folder" value={name} onChange={event => setName(event.target.value)} /><button className="b solid" disabled={busy}>Make</button></form></div>
    <div className={`boxes ${busy ? "busy" : ""}`}>{[...folders, { id: "", name: "Not in a folder", quests: false }].map(folder => {
      const list = (data?.groups ?? []).filter(group => (group.folderId ?? "") === folder.id), drop = folder.quests ? {} : { onDragOver: (event: React.DragEvent) => { if (held) { event.preventDefault(); setOver(folder.id); } }, onDragLeave: (event: React.DragEvent) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }, onDrop: (event: React.DragEvent) => { event.preventDefault(); if (held) put(held, folder.id); setHeld(""); setOver(null); } };
      return <section key={folder.id} className={`fbox ${folder.id ? "" : "none"} ${over === folder.id ? "over" : ""}`} {...drop}>
        <div className="t">{folder.id && <Icon n={folder.quests ? "lock" : "folder-open"} />}<h2>{folder.name}</h2>{folder.id && !folder.quests && <button type="button" disabled={busy} aria-label={`Remove the folder ${folder.name}`} title="Remove the folder; its groups stay" onClick={() => { if (!list.length || window.confirm(`Remove the folder ${folder.name}? Its groups stay.`)) void run(() => send("DELETE", `/api/folders/${folder.id}`)); }}><Icon n="trash" /></button>}</div>
        {folder.quests && <p>Fills itself. When a GM accepts a group for a quest, that group appears here. It goes away when the quest is finished.</p>}
        <ul>{list.map(group => <li key={group.id} className={group.quest ? "q" : ""} draggable={!group.quest && !busy} onDragStart={event => { event.dataTransfer.setData("text/plain", group.name); setHeld(group.id); }} onDragEnd={() => { setHeld(""); setOver(null); }}><i style={paint(group.color)} /><div><b>{group.name}</b><small>{group.people} {group.people === 1 ? "person" : "people"}, {group.quest ? "GM" : "owner"} {group.owner.username}</small></div>
          {!group.quest && <select className="f" disabled={busy} aria-label={`Folder of ${group.name}`} value={group.folderId ?? ""} onChange={event => put(group.id, event.target.value)}><option value="">No folder</option>{folders.filter(item => !item.quests).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}</li>)}
          {!list.length && <li className="small empty">{loading ? "Loading" : folder.quests ? "No quests now." : "Empty. Drag a group here."}</li>}</ul></section>;
    })}</div></>;
}

function Users({ say }: { say: Say }) {
  const { data, error, again } = useLoad(() => api<{ users: AdminUser[] }>("/api/admin/users"), [], e => say(why(e), true)), [made, setMade] = useState<{ username: string; key: string } | null>(null), [busy, setBusy] = useState(false);
  const make = async (user: AdminUser) => {
    if (!window.confirm(`Make a new recovery key for ${user.username}? The old one stops working.`)) return;
    setBusy(true);
    try { setMade({ username: user.username, key: (await send<{ recoveryKey: string }>("POST", `/api/admin/users/${encodeURIComponent(user.id)}/recovery-key`)).recoveryKey }); again(); } catch (e) { say(why(e), true); }
    setBusy(false);
  };
  if (error) return <Failed again={again} />;
  return <>{made && <RecoveryKey title={`Recovery key of ${made.username}`} text="It is shown only once. Whoever has it can change the password, so give it only to the owner of the account." value={made.key} close={() => setMade(null)} say={say} />}
    <table><thead><tr><th>User</th><th className="opt">Joined</th><th className="opt">Role</th><th>Recovery key</th></tr></thead><tbody>{(data?.users ?? []).map(user => <tr key={user.id}><td><b>{user.username}</b></td><td className="opt">{new Date(user.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Amsterdam" })}</td><td className="opt">{user.isAdmin ? "Admin" : "User"}</td><td><button type="button" className="b" disabled={busy} onClick={() => void make(user)}>New key</button> <span className="small opt">{user.hasRecoveryKey ? "Has one" : "Has none"}</span></td></tr>)}</tbody></table></>;
}

export function RecoveryKey({ title, text, value, close, say }: { title: string; text: string; value: string; close: () => void; say: Say }) {
  const copy = () => navigator.clipboard.writeText(value).then(() => say("Copied. Keep it somewhere private."), () => say("It could not be copied. Select it and copy it yourself.", true));
  return <section className="keep"><h2>{title}</h2><p>{text}</p><code>{value}</code><div className="row"><button type="button" className="b solid" onClick={() => void copy()}>Copy</button><button type="button" className="b" onClick={close}>I saved it</button></div></section>;
}
