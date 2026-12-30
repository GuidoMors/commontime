import { useState } from "react";
import { send, why, type User } from "./api";
import town from "./assets/town.jpg";

export default function SignIn({ enter }: { enter: (user: User, recoveryKey?: string) => void }) {
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login"), [form, setForm] = useState({ username: "", recoveryKey: "", password: "" });
  const [note, setNote] = useState<{ text: string; wrong: boolean } | null>(null), [busy, setBusy] = useState(false);
  const turn = (next: typeof mode) => { setMode(next); setNote(null); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setNote(null);
    const { username, password, recoveryKey } = form;
    try {
      if (mode === "login") enter((await send<{ user: User }>("POST", "/api/auth/login", { username, password })).user);
      else if (mode === "register") { const r = await send<{ user: User; recoveryKey: string }>("POST", "/api/auth/register", { username, password }); enter(r.user, r.recoveryKey); }
      else { const r = await send<{ message: string }>("POST", "/api/auth/recover", { username, recoveryKey, password }); setForm({ ...form, recoveryKey: "", password: "" }); setMode("login"); setNote({ text: r.message, wrong: false }); }
    } catch (error) { setNote({ text: why(error), wrong: true }); }
    setBusy(false);
  };
  const field = (name: keyof typeof form) => ({ value: form[name], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [name]: event.target.value }) });
  return <main className="in"><img src={town} alt="" /><h1>CommonTime</h1><p>{mode === "register" ? "Make an account." : mode === "forgot" ? "Choose a new password with your recovery key." : "Find a time that works for everyone."}</p>
    <form onSubmit={submit}>
      <label>Username<input type="text" required minLength={2} maxLength={24} autoComplete="username" {...field("username")} /></label>
      {mode === "forgot" && <label>Recovery key<input type="text" required minLength={16} maxLength={200} autoComplete="one-time-code" {...field("recoveryKey")} /></label>}
      <label>{mode === "forgot" ? "New password" : "Password"}<input type="password" required minLength={mode === "login" ? 1 : 6} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} {...field("password")} /></label>
      <button className="b solid" disabled={busy}>{busy ? "One moment" : mode === "login" ? "Sign in" : mode === "register" ? "Make account" : "Save password"}</button>
    </form>
    {note && <p className={note.wrong ? "wrong" : "right"} role="alert">{note.text}</p>}
    <p>{mode === "login" ? "Your Urchin and Voedgoem account works here too." : mode === "register" ? "It works on Urchin and Voedgoem too. A password has at least 6 characters." : "A recovery key works once."}</p>
    <div className="row">{mode === "login" ? <><button type="button" className="lk" onClick={() => turn("register")}>Make an account</button><button type="button" className="lk" onClick={() => turn("forgot")}>Forgot password</button></> : <button type="button" className="lk" onClick={() => turn("login")}>Back to signing in</button>}</div>
  </main>;
}
