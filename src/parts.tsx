import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { addDays, clock, DAYS, dutchMoment, dutchNow, inkOn, sessionList, sessionTime, show, utcOffset, weekLabel, ZONE, type Grid, type Part } from "./schedule";

const ICONS = {
  "caret-right": "M181.66,133.66l-80,80A8,8,0,0,1,88,208V48a8,8,0,0,1,13.66-5.66l80,80A8,8,0,0,1,181.66,133.66Z",
  "folder-open": "M245,110.64A16,16,0,0,0,232,104H216V88a16,16,0,0,0-16-16H130.67L102.94,51.2a16.14,16.14,0,0,0-9.6-3.2H40A16,16,0,0,0,24,64V208h0a8,8,0,0,0,8,8H211.1a8,8,0,0,0,7.59-5.47l28.49-85.47A16.05,16.05,0,0,0,245,110.64ZM93.34,64,123.2,86.4A8,8,0,0,0,128,88h72v16H69.77a16,16,0,0,0-15.18,10.94L40,158.7V64Z",
  "lock": "M208,80H176V56a48,48,0,0,0-96,0V80H48A16,16,0,0,0,32,96V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V96A16,16,0,0,0,208,80ZM96,56a32,32,0,0,1,64,0V80H96Z",
  "check": "M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM205.66,85.66l-96,96a8,8,0,0,1-11.32,0l-40-40a8,8,0,0,1,11.32-11.32L104,164.69l90.34-90.35a8,8,0,0,1,11.32,11.32Z",
  "pencil": "M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM192,108.68,147.31,64l24-24L216,84.68Z",
  "trash": "M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM112,168a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm0-120H96V40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8Z"
};
export const Icon = ({ n, className = "" }: { n: keyof typeof ICONS; className?: string }) => <svg className={`ic ${className}`} viewBox="0 0 256 256" aria-hidden="true"><path d={ICONS[n]} /></svg>;
export const Clock = () => <svg className="clock" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12.6" /><path d="M15 7.5V15.5L20.5 18.5" /></svg>;
export const paint = (color: string) => ({ "--c": color, "--ink": inkOn(color) }) as CSSProperties;

/** The Dutch clock, right to the minute. */
export function useDutchNow() {
  const [now, setNow] = useState(() => dutchNow());
  useEffect(() => {
    const timer = setInterval(() => setNow(old => { const next = dutchNow(); return next.time === old.time && next.date === old.date ? old : next; }), 5000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
/** For somebody whose computer shows another time than the Netherlands. */
export function AwayNotice({ date }: { date: string }) {
  const here = new Date(dutchMoment(date, 19 * 60)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (here === "19:00") return null;
  return <div className="say"><Clock /><p><b>Your device is set to another time zone{zone && zone !== ZONE ? ` (${zone.split("/").pop()!.replace(/_/g, " ")})` : ""}.</b> Commontime always shows Dutch time: 19:00 here is {here} for you.</p></div>;
}

export function WeekBar({ week, setWeek, disabled = false }: { week: string; setWeek: (week: string) => void; disabled?: boolean }) {
  const now = useDutchNow();
  return <div className="wk">
    <div className="weeks"><div className="step">
      <button type="button" className="l" disabled={disabled} aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}><Icon n="caret-right" /></button>
      <span>{weekLabel(week)}</span>
      <button type="button" disabled={disabled} aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}><Icon n="caret-right" /></button></div>
      {week !== now.week && <button type="button" className="b" disabled={disabled} onClick={() => setWeek(now.week)}>Back to today</button>}
    </div>
    <ZoneNote week={week} />
  </div>;
}
export const ZoneNote = ({ week }: { week: string }) => <p className="tz"><Clock /><span>All times are <b>Dutch time</b> (Amsterdam, {utcOffset(week)})</span></p>;

const place = (from: number, to: number) => ({ left: `${from / 0.96}%`, width: `${(to - from) / 0.96}%` });
interface Drag { day: number; start: number; from: number; to: number; value: boolean; before: boolean[]; pointer: number }

/** The seven days of a week. With `edit`, hours can be drawn by dragging. */
export function WeekGrid({ week, dated = true, parts, free, edit, finished = false, loading = false }: {
  week: string;
  /** false for hours that come back every week */
  dated?: boolean;
  parts: (day: number) => Part[];
  /** hours to show behind the day */
  free: (day: number) => number;
  edit?: { grid: Grid; blocked?: (day: number, slot: number) => boolean; change: (day: number, row: boolean[]) => void };
  /** a yellow frame */
  finished?: boolean;
  loading?: boolean;
}) {
  const now = useDutchNow(), today = dated && week === now.week ? now.day : -1, drag = useRef<Drag | null>(null), [shown, setShown] = useState<Drag | null>(null);
  const slotAt = (event: React.PointerEvent<HTMLElement>) => { const box = event.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(95, Math.floor((event.clientX - box.left - 2) / (box.width - 4) * 96))); };
  const draw = (next: Drag) => {
    drag.current = next; setShown(next);
    const row = [...next.before];
    for (let slot = next.from; slot < next.to; slot++) if (!next.value || !edit!.blocked?.(next.day, slot)) row[slot] = next.value;
    edit!.change(next.day, row);
  };
  const down = (event: React.PointerEvent<HTMLElement>, day: number) => {
    if (!edit || event.button || drag.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const slot = slotAt(event);
    draw({ day, start: slot, from: slot, to: slot + 1, value: !edit.grid[day][slot], before: [...edit.grid[day]], pointer: event.pointerId });
  };
  const move = (event: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const slot = slotAt(event), from = Math.min(d.start, slot), to = Math.max(d.start, slot) + 1;
    if (from !== d.from || to !== d.to) draw({ ...d, from, to });
  };
  const up = (event: React.PointerEvent<HTMLElement>, keep: boolean) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    // on a phone the finger wanted to scroll after all
    if (!keep) edit?.change(d.day, d.before);
    drag.current = null; setShown(null);
  };
  return <div className={`grid ${finished ? "done" : ""} ${edit ? "edit" : ""} ${loading ? "loading" : ""}`} aria-busy={loading}>
    <div className="corner">Dutch time</div>
    <div className="ax" aria-hidden="true">{Array.from({ length: 13 }, (_, i) => <span key={i} className={i % 3 ? "odd" : ""} style={{ left: `${i / 12 * 100}%` }}>{String(i * 2).padStart(2, "0")}<small>:00</small></span>)}</div>
    {DAYS.map((name, day) => {
      const list = parts(day), d = shown?.day === day ? shown : null;
      return <div className="line" key={name}>
        <div className={`day ${day === today ? "now" : ""}`}>{name}<small>{dated && `${show(addDays(week, day), { day: "numeric", month: "short" })}, `}{free(day)} h</small></div>
        <div className="cell">
          {d && <div className="tip" style={{ left: `clamp(56px, ${(d.from + d.to) / 1.92}%, calc(100% - 56px))` }}>{clock(d.from)} to {clock(d.to)}</div>}
          <div className="tr" role="group" aria-label={`${name}: ${list.map(part => part.title).join("; ") || "nothing"}`} onPointerDown={event => down(event, day)} onPointerMove={move} onPointerUp={event => up(event, true)} onPointerCancel={event => up(event, false)}>
            {list.map((part, i) => part.color ? <b key={i} className={part.faded ? "faded" : ""} style={{ ...place(part.from, part.to), ...paint(part.color) }} title={part.title}><span>{part.name}</span></b> : <i key={i} className={part.className} style={place(part.from, part.to)} title={part.title} />)}
            {day === today && <u style={{ left: `${now.slot / 0.96}%` }} title={`Now, ${now.time}`} />}
            {d && <i className="sel" style={place(d.from, d.to)} />}
          </div>
        </div>
      </div>;
    })}
    {loading && <p className="wait" role="status">Loading</p>}
  </div>;
}
export const Key = ({ items, color }: { items: [string, string][]; color?: { color: string; label: string } }) => <ul className="key">{items.map(([look, label]) => <li key={label}><i className={look} />{label}</li>)}{color && <li><i className="sw" style={paint(color.color)} />{color.label}</li>}</ul>;

export function Sessions({ week, layers, none }: { week: string; layers: { id: string; name: string; color: string; grid: Grid }[]; none: string }) {
  const list = sessionList(layers);
  return <section className="ses"><h2>Sessions this week</h2>{list.length ? <ul>{list.map(s => <li key={`${s.id}${s.from}`}><i style={paint(s.color)} /><b>{s.name}</b><span>{sessionTime(week, s.from, s.to)} <span className="small">Dutch time</span></span></li>)}</ul> : <p>{none}</p>}</section>;
}
export const Failed = ({ again }: { again: () => void }) => <div className="failed"><p>This could not be loaded.</p><button type="button" className="b" onClick={again}>Try again</button></div>;

/** Loads something again whenever `keys` change. An answer to an older question is thrown away. */
export function useLoad<T>(load: () => Promise<T>, keys: unknown[], failed: (error: unknown) => void) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: boolean; key: string }>({ data: null, loading: true, error: false, key: "" }), [round, setRound] = useState(0), key = JSON.stringify(keys);
  useEffect(() => {
    let old = false;
    setState(now => ({ ...now, loading: true, error: false }));
    load().then(data => { if (!old) setState({ data, loading: false, error: false, key }); }, error => { if (!old) { setState({ data: null, loading: false, error: true, key }); failed(error); } });
    return () => { old = true; };
  }, [key, round]);
  // what is there from the week before stays in view, but only `fresh` data can be changed
  return { data: state.data, fresh: !state.loading && state.key === key && !!state.data, loading: state.loading || state.key !== key, error: state.error, again: () => setRound(n => n + 1) };
}
export type Say = (text: ReactNode, wrong?: boolean) => void;
