import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { groupEditorSlot, scheduleBackground } from "./schedule-colors";

type User = { id: string; username: string; passwordResetRequired?: boolean; isAdmin?: boolean };
type AdminUser = { id: string; username: string; createdAt: string; isAdmin: boolean; hasRecoveryKey: boolean };
type Slot = { day: number; slot: number; available: boolean };
type OverrideKind = "specific-week" | "alternating-week";
type Group = { id: string; name: string; color: string; owner: User; members: User[] };
type Layer = { id: string; name: string; color: string; grid: boolean[][]; baseline?:boolean[][]; locked?:boolean[][]; players?:string[] };
type LayerPayload = { id: string; name: string; color: string; slots: Slot[]; locked?:Slot[] };
type GroupSlot = { day: number; slot: number; status: "green" | "red" | "yellow"; unavailable: string[]; groupOnly: boolean; scheduledGroups: { id: string; name: string; color: string; players: string[] }[] };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const emptyGrid = (): boolean[][] => Array.from({ length: 7 }, () => Array(96).fill(false));
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || "";
const mondayOf = (d: Date) => { const x = new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const labelTime = (slot: number) => `${String(Math.floor(slot / 4)).padStart(2,"0")}:${String((slot % 4) * 15).padStart(2,"0")}`;
const toGrid = (slots: Slot[]) => { const g = emptyGrid(); slots.forEach(s => { if(g[s.day]) g[s.day][s.slot] = s.available; }); return g; };
const toOverrideGrid = (overrides:{biweekly:Slot[];specificWeek:Slot[]}) => {
  const kinds:(OverrideKind|null)[][]=Array.from({length:7},()=>Array<OverrideKind|null>(96).fill(null));
  overrides.biweekly.forEach(slot=>{kinds[slot.day][slot.slot]="alternating-week";});
  overrides.specificWeek.forEach(slot=>{kinds[slot.day][slot.slot]="specific-week";});
  return kinds;
};
const toLayers = (payload: LayerPayload[]): Layer[] => payload.map(l => ({ id: l.id, name: l.name, color: l.color, grid: toGrid(l.slots), ...(l.locked?{locked:toGrid(l.locked)}:{}) }));
function slotLook(grid: boolean[][], layers: Layer[], d: number, s: number, previewGrid?:boolean[][], splitGroup=true): { cls: string; style?: React.CSSProperties; label: string } {
  const on = layers.filter(l => l.grid[d][s]||l.locked?.[d][s]);
  const audiences = [...(grid[d][s] ? ["everyone"] : []), ...on.map(l => `${l.name} only`)];
  if (on.length) {
    const availabilityColor = grid[d][s] ? "#38bd8a" : "var(--personal-unavailable)";
    const background=scheduleBackground(availabilityColor,on.map(layer=>layer.color),splitGroup);
    const names=on.map(layer=>layer.name).join(", ");
    return { cls: "is-group", style:{background}, label: splitGroup?`Personal availability ${grid[d][s]?"available":"unavailable"}; scheduled sessions: ${names}`:`Scheduled for ${names}` };
  }
  if (previewGrid?.[d][s]) return { cls: "is-preview", label: "Available to this group" };
  if (!grid[d][s]) return { cls: "is-unavailable", label: "Unavailable" };
  return { cls: "is-available", style: { background: "#38bd8a" }, label: `Available to ${audiences.join(" and ")}` };
}
const toSlots = (grid: boolean[][]): Slot[] => grid.flatMap((day,d) => day.map((available,slot) => ({day:d,slot,available})));
async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${url}`, { credentials: "include", ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || `Request failed (${response.status})`); }
  if (response.status === 204) return undefined as T;
  return response.json();
}
function MobileDayEditor({ grid, baselineGrid, scope, layers, activeGroup, editable, onChange, onChangeGroup, groupSlots }: {
  grid:boolean[][];
  baselineGrid:boolean[][];
  scope:"weekly"|"biweekly"|"week";
  layers:Layer[];
  activeGroup?:Layer;
  editable:boolean;
  onChange?:(grid:boolean[][])=>void;
  onChangeGroup?:(grid:boolean[][])=>void;
  groupSlots?:GroupSlot[][];
}) {
  const [selectedRange,setSelectedRange]=useState<{day:number;start:number;end:number;value:boolean;beforeRow:boolean[]}|null>(null);
  const drag=useRef<{day:number;start:number;end:number;anchor:number;value:boolean;beforeRow:boolean[];edge:"select"|"start"|"end";pointerId:number}|null>(null);
  const activeGrid=activeGroup?.grid||grid;
  const activeBaseline=activeGroup?.baseline||baselineGrid;
  const editedAt=(day:number,slot:number)=>editable&&scope!=="weekly"&&slot>=0&&slot<96&&activeGrid[day][slot]!==activeBaseline[day][slot];
  const slotAt=(event:React.PointerEvent<HTMLElement>)=>{
    const bounds=event.currentTarget.getBoundingClientRect();
    return Math.max(0,Math.min(95,Math.floor((event.clientX-bounds.left)/bounds.width*96)));
  };
  const isLocked=(day:number,slot:number)=>!!activeGroup&&layers.some(layer=>(layer.grid[day][slot]||layer.locked?.[day][slot])&&(layer.id!==activeGroup.id||!layer.grid[day][slot]));
  const applyRange=(range:NonNullable<typeof selectedRange>)=>{
    const next=activeGrid.map(row=>[...row]);
    const row=[...range.beforeRow];
    for(let slot=range.start;slot<range.end;slot++)if(!isLocked(range.day,slot))row[slot]=range.value;
    next[range.day]=row;
    if(activeGroup)onChangeGroup?.(next);else onChange?.(next);
  };
  const startSelection=(event:React.PointerEvent<HTMLDivElement>,day:number)=>{
    if(!editable||event.target instanceof Element&&event.target.closest(".mobile-range-handle"))return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const slot=slotAt(event);
    const baseline=activeGroup?.baseline?.[day][slot]??baselineGrid[day][slot];
    const current=activeGrid[day][slot];
    const value=scope!=="weekly"&&current!==baseline?baseline:!current;
    const range={day,start:slot,end:slot+1,value,beforeRow:[...activeGrid[day]]};
    drag.current={...range,anchor:slot,edge:"select",pointerId:event.pointerId};
    setSelectedRange(range);
    applyRange(range);
  };
  const moveDrag=(event:React.PointerEvent<HTMLElement>)=>{
    const current=drag.current;
    if(!current||event.pointerId!==current.pointerId)return;
    const slot=slotAt(event);
    const range={day:current.day,start:current.start,end:current.end,value:current.value,beforeRow:current.beforeRow};
    if(current.edge==="select"){range.start=Math.min(current.anchor,slot);range.end=Math.max(current.anchor,slot)+1;}
    else if(current.edge==="start")range.start=Math.min(slot,range.end-1);
    else range.end=Math.max(range.start+1,slot+1);
    range.start=Math.max(0,Math.min(95,range.start));
    range.end=Math.max(range.start+1,Math.min(96,range.end));
    drag.current={...current,start:range.start,end:range.end};
    setSelectedRange(range);
    applyRange(range);
  };
  const finishDrag=(event:React.PointerEvent<HTMLElement>)=>{
    if(drag.current?.pointerId===event.pointerId){drag.current=null;setSelectedRange(null);}
  };
  const startHandleDrag=(event:React.PointerEvent<HTMLButtonElement>,edge:"start"|"end")=>{
    if(!selectedRange)return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current={...selectedRange,anchor:edge==="start"?selectedRange.end:selectedRange.start,edge,pointerId:event.pointerId};
  };
  const adjustHandle=(day:number,edge:"start"|"end",direction:-1|1)=>{
    if(!selectedRange||selectedRange.day!==day)return;
    const start=edge==="start"?Math.max(0,Math.min(selectedRange.end-1,selectedRange.start+direction)):selectedRange.start;
    const end=edge==="end"?Math.max(start+1,Math.min(96,selectedRange.end+direction)):selectedRange.end;
    const next={...selectedRange,start,end};
    setSelectedRange(next);applyRange(next);
  };
  const availableCount=(day:number)=>groupSlots?groupSlots[day].filter(slot=>slot.status==="green").length:activeGrid[day].filter((value:boolean,slot:number)=>value||layers.some(layer=>layer.grid[day][slot])).length;
  return <div className="mobile-day-editor">
    {DAYS.map((day,index)=>{
      const range=selectedRange?.day===index?selectedRange:null;
      const visual=(slot:number)=>{
        if(!activeGroup||!groupSlots)return slotLook(grid,layers,index,slot);
        const item=groupSlots[index][slot];
        const look=groupEditorSlot(item,activeGroup,activeGroup.grid[index][slot]);
        return {cls:`is-group-availability ${item.status}`,style:{background:look.background},label:look.label};
      };
      return <section className="mobile-day" key={day}>
        <div className="mobile-day-header"><strong>{day}</strong><small>{(availableCount(index)*.25).toFixed(2).replace(/0+$/,"").replace(/\.$/,"")}h {groupSlots?"everyone free":"available"}</small></div>
        <div className="mobile-day-detail">
          <div className="mobile-time-labels"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
          <div className="mobile-timeline" onPointerDown={event=>startSelection(event,index)} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} role="group" aria-label={`${day} availability timeline`}>
            <div className="mobile-timeline-slots">{Array.from({length:96},(_,slot)=>{const look=visual(slot);const edited=editedAt(index,slot);const kind=scope==="week"?"specific-week":"alternating-week";return <span key={slot} className={`mobile-timeline-slot ${look.cls} ${edited?`is-${kind} ${activeGrid[index][slot]?"available":"unavailable"} ${!editedAt(index,slot-1)?"edit-start":""} ${!editedAt(index,slot+1)?"edit-end":""}`:""} ${slot%4===0?"hour-start":slot%2===0?"half-hour-start":""}`} style={look.style} title={`${labelTime(slot)} · ${edited?kind==="specific-week"?"Specific-week edit":"Alternating-week edit":""} ${look.label}`}/>})}</div>
            {range&&<><div className="mobile-range-highlight" style={{left:`${range.start/96*100}%`,width:`${(range.end-range.start)/96*100}%`}}/><div className="mobile-range-label" style={{left:`${(range.start+range.end)/2/96*100}%`}}>{labelTime(range.start)}–{labelTime(range.end)}</div><button type="button" className="mobile-range-handle mobile-range-start" style={{left:`${range.start/96*100}%`}} aria-label={`Move start time, currently ${labelTime(range.start)}`} onPointerDown={event=>startHandleDrag(event,"start")} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onKeyDown={event=>{if(event.key==="ArrowLeft")adjustHandle(index,"start",-1);if(event.key==="ArrowRight")adjustHandle(index,"start",1)}}/><button type="button" className="mobile-range-handle mobile-range-end" style={{left:`${range.end/96*100}%`}} aria-label={`Move end time, currently ${labelTime(range.end)}`} onPointerDown={event=>startHandleDrag(event,"end")} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onKeyDown={event=>{if(event.key==="ArrowLeft")adjustHandle(index,"end",-1);if(event.key==="ArrowRight")adjustHandle(index,"end",1)}}/></>}
          </div>
        </div>
      </section>;
    })}
  </div>;
}
function ScheduleGrid({ grid, baselineGrid, layers=[], activeGroup, editable=false, scope, onChange, onChangeGroup, groupSlots }: { grid:boolean[][]; baselineGrid:boolean[][]; layers?:Layer[]; activeGroup?:Layer; editable?:boolean; scope:"weekly"|"biweekly"|"week"; onChange?:(g:boolean[][])=>void; onChangeGroup?:(g:boolean[][])=>void; groupSlots?:GroupSlot[][] }) {
  const visible = layers.map(layer=>activeGroup?.id===layer.id?{...layer,...activeGroup}:layer);
  return <div className="schedule-editor">
    {editable&&<MobileDayEditor grid={grid} baselineGrid={baselineGrid} scope={scope} layers={visible} activeGroup={activeGroup} editable={editable} onChange={onChange} onChangeGroup={onChangeGroup} groupSlots={groupSlots}/>}
  </div>;
}
function LoadingFrame({loading,children}:{loading:boolean;children:React.ReactNode}) {
  return <div className={`loading-frame ${loading?"is-loading":""}`} aria-busy={loading}>{children}{loading&&<div className="loading-overlay" role="status" aria-label="Loading schedule"><span className="loading-spinner"/></div>}</div>;
}
function WeeklyOverview({grid,layers=[],overrideKinds}:{grid:boolean[][];layers?:Layer[];overrideKinds?:(OverrideKind|null)[][]}) {
  return <div className="weekly-overview">
    <div className="weekly-overview-axis"><span>Day</span><div className="time-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div></div>
    {DAYS.map((day,d)=><div className="weekly-overview-row" key={day}>
      <div className="weekly-overview-day"><strong>{day}</strong><span>{grid[d].filter((a,s)=>a||layers.some(l=>l.grid[d][s])).length * 15 / 60}h available</span></div>
      <div className="weekly-overview-slots" aria-label={`${day} availability`}>
        {grid[d].map((_,s)=>{const look=slotLook(grid,layers,d,s);const kind=overrideKinds?.[d]?.[s];return <span key={s} style={look.style} className={`weekly-overview-slot ${look.cls} ${kind?`is-${kind} ${grid[d][s]?"available":"unavailable"} ${kind!==overrideKinds?.[d]?.[s-1]?"edit-start":""} ${kind!==overrideKinds?.[d]?.[s+1]?"edit-end":""}`:""} ${s%4===0?"hour-start":s%2===0?"half-hour-start":""}`} title={`${day} ${labelTime(s)} · ${kind?kind==="specific-week"?"Specific-week edit. ":"Alternating-week edit. ":""}${look.label}`}/>;})}
      </div>
    </div>)}
    <div className="weekly-overview-legend"><span><i className="dot available-dot"/> Available to everyone</span>{layers.map(l=><span key={l.id}><i className="dot" style={{background:l.color}}/> {l.name}</span>)}{overrideKinds?.some(row=>row.includes("specific-week"))&&<span><i className="override-legend specific-week"/> Specific-week edit</span>}{overrideKinds?.some(row=>row.includes("alternating-week"))&&<span><i className="override-legend alternating-week"/> Alternating-week edit</span>}<span><i className="dot unavailable-dot"/> Unavailable</span></div>
  </div>;
}

export default function App() {
  const [user,setUser]=useState<User|null>(null);
  const [mode,setMode]=useState<"login"|"register"|"forgot">("login");
  const [form,setForm]=useState({username:"",recoveryKey:"",password:""});
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [page,setPage]=useState<"my-schedule"|"edit-schedule"|"groups"|"admin">("my-schedule");
  const [theme,setTheme]=useState<"light"|"dark">(()=>localStorage.getItem("availability-theme")==="dark"?"dark":"light");
  const [overviewGrid,setOverviewGrid]=useState<boolean[][]>(emptyGrid());
  const [overviewLayers,setOverviewLayers]=useState<Layer[]>([]);
  const [overviewOverrideKinds,setOverviewOverrideKinds]=useState<(OverrideKind|null)[][]>(toOverrideGrid({biweekly:[],specificWeek:[]}));
  const [scheduleLayers,setScheduleLayers]=useState<Layer[]>([]);
  const [saveScope,setSaveScope]=useState<"weekly"|"biweekly"|"week">("week");
  const [biweeklyAnchorWeekStart,setBiweeklyAnchorWeekStart]=useState<string|null>(null);
  const [baseGrid,setBaseGrid]=useState<boolean[][]>(emptyGrid());
  const [week,setWeek]=useState(()=>mondayOf(new Date()));
  useEffect(()=>{setWeek(mondayOf(new Date()));},[page]);
  const [grid,setGrid]=useState<boolean[][]>(emptyGrid());
  const [dirty,setDirty]=useState(false);
  const [groups,setGroups]=useState<Group[]>([]);
  const [groupsLoaded,setGroupsLoaded]=useState(false);
  const [groupName,setGroupName]=useState("");
  const [groupColor,setGroupColor]=useState("#5667df");
  const [memberNames,setMemberNames]=useState<Record<string,string>>({});
  const [selectedGroup,setSelectedGroup]=useState("");
  const [selectedGroupView,setSelectedGroupView]=useState<"calendar"|"settings">("calendar");
  const [editingGroup,setEditingGroup]=useState("");
  const [groupSlots,setGroupSlots]=useState<GroupSlot[]>([]);
  const [groupMembers,setGroupMembers]=useState<string[]>([]);
  const [groupFinished,setGroupFinished]=useState<string[]>([]);
  const [finishedWeeks,setFinishedWeeks]=useState<Record<string,boolean>>({});
  const [finishedWeekRequest,setFinishedWeekRequest]=useState<{key:string;status:"loading"|"ready"|"error"}|null>(null);
  const finishedWeekKey=user?`${user.id}:${dateKey(week)}`:null;
  const weekFinished=!!finishedWeekKey&&finishedWeeks[finishedWeekKey]===true;
  const weekStatusReady=!!finishedWeekKey&&finishedWeekRequest?.key===finishedWeekKey&&finishedWeekRequest.status==="ready";
  const [groupSaveScope,setGroupSaveScope]=useState<"weekly"|"biweekly"|"week">("week");
  const [groupAssignmentGrid,setGroupAssignmentGrid]=useState<boolean[][]>(emptyGrid());
  const [groupBaselineGrid,setGroupBaselineGrid]=useState<boolean[][]>(emptyGrid());
  const [groupScheduleDirty,setGroupScheduleDirty]=useState(false);
  const [editorGroupSlots,setEditorGroupSlots]=useState<GroupSlot[][]|null>(null);
  const [groupScheduleRevision,setGroupScheduleRevision]=useState(0);
  const [lookup,setLookup]=useState("");
  const [profileTarget,setProfileTarget]=useState<{username:string}|null>(null);
  const [profile,setProfile]=useState<{username:string;weekStart:string;requestedUsername:string;custom:boolean[][];groups:Layer[]}|null>(null);
  const [profileRequest,setProfileRequest]=useState<{key:string;status:"loading"|"ready"|"error"}|null>(null);
  const [adminUsers,setAdminUsers]=useState<AdminUser[]>([]);
  const [generatedAdminKey,setGeneratedAdminKey]=useState<{username:string;key:string}|null>(null);

  const [busy,setBusy]=useState(false);
  const [migrationPassword,setMigrationPassword]=useState("");
  const [newRecoveryKey,setNewRecoveryKey]=useState("");
  const [recoveryKeyStatus,setRecoveryKeyStatus]=useState("");
  const scheduleLoadRequest=useRef(0);
  const [scheduleLoading,setScheduleLoading]=useState(false);
  const [overviewLoading,setOverviewLoading]=useState(false);
  const [groupScheduleLoading,setGroupScheduleLoading]=useState(false);
  const overviewLoadRequest=useRef(0);
  const flashError=(e:unknown)=>setError(e instanceof Error?e.message:"Something went wrong.");
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem("availability-theme",theme);},[theme]);
  const loadMe=useCallback(async()=>{try{const r=await api<{user:User|null}>("/api/auth/me");setUser(r.user);}catch{}},[]);
  const loadSchedule=useCallback(async()=>{if(!user)return;const request=++scheduleLoadRequest.current;setScheduleLoading(true);try{
    const weekly=await api<{slots:Slot[]}>("/api/schedule/standard");
    const weeklyGrid=toGrid(weekly.slots);
    const regularLayers=await Promise.all(groups.map(async group=>{
      const layer=await api<{slots:Slot[];locked?:Slot[]}>(`/api/schedule/group/${group.id}/standard`);
      return {id:group.id,name:group.name,color:group.color,grid:toGrid(layer.slots),baseline:toGrid(layer.slots),...(layer.locked?{locked:toGrid(layer.locked)}:{})};
    }));
    if(saveScope==="biweekly"){
      const r=await api<{everyone:Slot[];groups:LayerPayload[];anchorWeekStart:string|null}>(`/api/schedule/biweekly/${dateKey(week)}`);
      if(request!==scheduleLoadRequest.current)return;
      const effective=await Promise.all(groups.map(async group=>({id:group.id,slots:(await api<{slots:Slot[]}>(`/api/schedule/group/${group.id}/custom/${dateKey(week)}`)).slots})));
      if(request!==scheduleLoadRequest.current)return;
      const nextLayers=toLayers(r.groups).map(layer=>({...layer,grid:toGrid(effective.find(item=>item.id===layer.id)?.slots||[]),baseline:regularLayers.find(base=>base.id===layer.id)?.grid||emptyGrid(),locked:regularLayers.find(base=>base.id===layer.id)?.locked||layer.locked}));
      setBaseGrid(weeklyGrid);setGrid(toGrid(r.everyone));setScheduleLayers(nextLayers);setBiweeklyAnchorWeekStart(r.anchorWeekStart);setDirty(false);return;
    }
    const r=saveScope==="weekly"?weekly:await api<{slots:Slot[];baseSlots?:Slot[]}>("/api/schedule/custom/"+dateKey(week));
    const next=toGrid(r.slots);
    const baseSlots=(r as {baseSlots?:Slot[]}).baseSlots;
    const scopeBase=saveScope==="week"&&baseSlots?toGrid(baseSlots):weeklyGrid;
    const nextLayers=await Promise.all(groups.map(async group=>{
      const layer=await api<{slots:Slot[];locked?:Slot[]}>(`/api/schedule/group/${group.id}/custom/${dateKey(week)}`);
      const baseline=regularLayers.find(item=>item.id===group.id);
      if(saveScope==="weekly")return {...baseline!,grid:toGrid(layer.slots)};
      return {id:group.id,name:group.name,color:group.color,grid:toGrid(layer.slots),baseline:baseline?.grid||emptyGrid(),locked:baseline?.locked||(layer.locked?toGrid(layer.locked):undefined)};
    }));
    if(request!==scheduleLoadRequest.current)return;
    setBaseGrid(scopeBase);setGrid(next);setScheduleLayers(nextLayers);setDirty(false);
  }catch(e){if(request===scheduleLoadRequest.current)flashError(e);}finally{if(request===scheduleLoadRequest.current)setScheduleLoading(false);}},[user,week,saveScope,groups]);
  const loadGroups=useCallback(async()=>{if(!user)return;try{const r=await api<{groups:Group[]}>("/api/groups");setGroups(current=>{const unchanged=current.length===r.groups.length&&r.groups.every((group,index)=>{const previous=current[index];return previous?.id===group.id&&previous.name===group.name&&previous.color===group.color&&previous.owner.id===group.owner.id&&previous.members.map(member=>member.id).join(",")===group.members.map(member=>member.id).join(",");});return unchanged?current:r.groups;});setGroupsLoaded(true);setSelectedGroup(current=>r.groups.some(group=>group.id===current)?current:(r.groups[0]?.id||""));}catch(e){flashError(e);}},[user]);
  useEffect(()=>{loadMe();},[loadMe]);
  useEffect(()=>{if(page==="edit-schedule"&&!editingGroup)void loadSchedule();},[page,editingGroup,loadSchedule]);
  const loadOverview=useCallback(async()=>{if(!user)return;const request=++overviewLoadRequest.current;setOverviewLoading(true);try{const r=await api<{everyone:Slot[];overrides:{biweekly:Slot[];specificWeek:Slot[]};groups:LayerPayload[]}>(`/api/schedule/layers/${dateKey(week)}`,{cache:"no-store"});if(request!==overviewLoadRequest.current)return;setOverviewGrid(toGrid(r.everyone));setOverviewOverrideKinds(toOverrideGrid(r.overrides));setOverviewLayers(toLayers(r.groups));}catch(e){if(request===overviewLoadRequest.current)flashError(e);}finally{if(request===overviewLoadRequest.current)setOverviewLoading(false);}},[user,week]);
  useEffect(()=>{if(page==="my-schedule")loadOverview();},[page,loadOverview]);
  useEffect(()=>{
    loadGroups();
    if(page!=="groups"&&page!=="edit-schedule")return;
    const refresh=()=>{if(document.visibilityState==="visible")loadGroups();};
    window.addEventListener("focus",refresh);
    const interval=window.setInterval(refresh,30000);
    return ()=>{window.removeEventListener("focus",refresh);window.clearInterval(interval);};
  },[page,loadGroups]);
  useEffect(()=>{const group=groups.find(g=>g.id===selectedGroup);if(group)setGroupColor(group.color);},[groups,selectedGroup]);
  useEffect(()=>{if(page!=="groups"||!selectedGroup||!user)return;let cancelled=false;setGroupSlots([]);api<{slots:GroupSlot[];members:string[];finishedMembers:string[]}>(`/api/groups/${selectedGroup}/schedule/${dateKey(week)}`,{cache:"no-store"}).then(r=>{if(!cancelled){setGroupSlots(r.slots);setGroupMembers(r.members);setGroupFinished(r.finishedMembers);}}).catch(e=>{if(!cancelled)flashError(e);});return()=>{cancelled=true;};},[page,selectedGroup,week,user]);
  useEffect(()=>{if(!user||(page!=="my-schedule"&&page!=="edit-schedule"))return;let cancelled=false;const weekStart=dateKey(week),key=`${user.id}:${weekStart}`;setFinishedWeekRequest({key,status:"loading"});api<{finished:boolean}>(`/api/schedule/finished/${weekStart}`,{cache:"no-store"}).then(r=>{if(!cancelled){setFinishedWeeks(current=>({...current,[key]:r.finished}));setFinishedWeekRequest({key,status:"ready"});}}).catch(e=>{if(!cancelled){setFinishedWeekRequest({key,status:"error"});flashError(e);}});return()=>{cancelled=true;};},[page,week,user]);
  const toggleWeekFinished=async()=>{if(busy||!user||!weekStatusReady)return;const next=!weekFinished,weekStart=dateKey(week),key=`${user.id}:${weekStart}`;setBusy(true);setError("");try{const r=await api<{finished:boolean}>(`/api/schedule/finished/${weekStart}`,{method:"PUT",body:JSON.stringify({finished:next})});setFinishedWeeks(current=>({...current,[key]:r.finished}));setMessage(r.finished?`Week of ${weekLabel} marked as finished.`:`Week of ${weekLabel} marked as not finished.`);}catch(e){flashError(e);}finally{setBusy(false);}};
  useEffect(()=>{if(page!=="edit-schedule"||!editingGroup||!user)return;let cancelled=false;setGroupScheduleLoading(true);setEditorGroupSlots(null);const load=async()=>{try{
    const [weekly, effective, shared] = await Promise.all([
      api<{slots:Slot[]}>(`/api/schedule/group/${editingGroup}/standard`),
      groupSaveScope==="weekly"
        ? api<{slots:Slot[]}>(`/api/schedule/group/${editingGroup}/standard`)
        : groupSaveScope==="biweekly"
          ? api<{groups:LayerPayload[];anchorWeekStart:string|null}>(`/api/schedule/biweekly/${dateKey(week)}`).then(result=>{const layer=result.groups.find(item=>item.id===editingGroup);if(!layer)throw new Error("Group schedule was not returned.");return {slots:layer.slots,anchorWeekStart:result.anchorWeekStart};})
          : api<{slots:Slot[];baseline?:Slot[]}>(`/api/schedule/group/${editingGroup}/custom/${dateKey(week)}`),
      api<{slots:GroupSlot[]}>(`/api/groups/${editingGroup}/schedule/${dateKey(week)}`,{cache:"no-store"})
    ]);
    if(cancelled)return;
    if("anchorWeekStart" in effective&&(typeof effective.anchorWeekStart==="string"||effective.anchorWeekStart===null))setBiweeklyAnchorWeekStart(effective.anchorWeekStart);
    const slots=DAYS.map((_,day)=>shared.slots.filter(slot=>slot.day===day).sort((a,b)=>a.slot-b.slot));
    if(slots.some(row=>row.length!==96||row.some((slot,index)=>slot.slot!==index)))throw new Error("Group availability was incomplete.");
    setGroupBaselineGrid(toGrid((groupSaveScope==="week"?(effective as {baseline?:Slot[]}).baseline:undefined)||weekly.slots));
    setGroupAssignmentGrid(toGrid(effective.slots));
    setEditorGroupSlots(slots);
    setGroupScheduleDirty(false);
  }catch(e){if(!cancelled)flashError(e);}finally{if(!cancelled)setGroupScheduleLoading(false);}};
  void load();return()=>{cancelled=true;};
  },[page,editingGroup,groupSaveScope,week,user,groupScheduleRevision]);
  const mutateGrid=(g:boolean[][])=>{
    setGrid(g);
    setDirty(true);
  };
  const mutateGroupAssignment=(g:boolean[][])=>{setGroupAssignmentGrid(g);setGroupScheduleDirty(true);};
  const selectedGroupData=groups.find(g=>g.id===selectedGroup);
  const isSelectedGroupOwner=selectedGroupData?.owner.id===user?.id;
  const ownedGroups=groups.filter(group=>group.owner.id===user?.id);
  const editingGroupData=ownedGroups.find(group=>group.id===editingGroup);
  useEffect(()=>{if(groupsLoaded&&editingGroup&&!editingGroupData){setEditingGroup("");setGroupScheduleDirty(false);setEditorGroupSlots(null);setError("You no longer own this group, so its schedule cannot be edited.");}},[groupsLoaded,editingGroup,editingGroupData]);
  useEffect(()=>{if(selectedGroupData&&!isSelectedGroupOwner&&selectedGroupView!=="calendar"){setGroupScheduleDirty(false);setSelectedGroupView("calendar");}},[selectedGroupData,isSelectedGroupOwner,selectedGroupView]);
  const groupPeople=selectedGroupData?[selectedGroupData.owner,...selectedGroupData.members.filter(member=>member.id!==selectedGroupData.owner.id)]:[];
  const saveSchedule=async()=>{setBusy(true);setError("");setMessage("");try{
    if(saveScope==="biweekly"){
      const r=await api<{anchorWeekStart:string;parity:number}>(`/api/schedule/biweekly/${dateKey(week)}`,{method:"PUT",body:JSON.stringify({everyone:toSlots(grid),groups:[]})});
      setBiweeklyAnchorWeekStart(r.anchorWeekStart);
    } else if(saveScope==="weekly"){
      await api("/api/schedule/standard",{method:"PUT",body:JSON.stringify({slots:toSlots(grid)})});
    } else {
      await api(`/api/schedule/custom/${dateKey(week)}`,{method:"PUT",body:JSON.stringify({slots:toSlots(grid)})});
    }
    await loadSchedule();setDirty(false);setMessage(saveScope==="biweekly"?`Changes will repeat every other week, starting ${biweeklyAnchorWeekStart||dateKey(week)}.`:(saveScope==="weekly"?"Changes will repeat every week.":"Changes saved for the selected week only."));
  }catch(e){flashError(e);}finally{setBusy(false);}};
  const clearScheduleOverrides=async()=>{
    if(saveScope==="weekly"||busy)return;
    const description=saveScope==="biweekly"?"Remove all every-other-week overrides? The regular weekly schedule will apply again.":`Remove the specific-week overrides for ${weekLabel}? The regular weekly schedule will apply again.`;
    if(!window.confirm(description))return;
    setBusy(true);setError("");setMessage("");
    try{
      const path=saveScope==="biweekly"?`/api/schedule/biweekly/${dateKey(week)}`:`/api/schedule/custom/${dateKey(week)}`;
      await api(path,{method:"DELETE"});
      await loadSchedule();setDirty(false);
      setMessage(saveScope==="biweekly"?"Every-other-week overrides cleared.":`Overrides for ${weekLabel} cleared.`);
    }catch(e){flashError(e);}finally{setBusy(false);}
  };
  const saveGroupSchedule=async()=>{if(!editingGroup||!editingGroupData||!editorGroupSlots||groupScheduleLoading)return;setBusy(true);setError("");setMessage("");try{
    const path=groupSaveScope==="weekly"
      ?`/api/schedule/group/${editingGroup}/standard`
      :groupSaveScope==="biweekly"
        ?`/api/schedule/group/${editingGroup}/biweekly/${dateKey(week)}`
        :`/api/schedule/group/${editingGroup}/custom/${dateKey(week)}`;
    await api(path,{method:"PUT",body:JSON.stringify({slots:toSlots(groupAssignmentGrid)})});
    setGroupScheduleDirty(false);
    setMessage(groupSaveScope==="weekly"?`Weekly schedule for ${editingGroupData.name} saved.`:groupSaveScope==="biweekly"?`Every-other-week schedule for ${editingGroupData.name} saved.`:`Schedule for ${editingGroupData.name} saved for ${weekLabel}.`);
    setEditorGroupSlots(null);setGroupScheduleRevision(current=>current+1);
  }catch(e){flashError(e);}finally{setBusy(false);}};
  const clearGroupOverrides=async()=>{if(!editingGroup||!editingGroupData||groupSaveScope==="weekly"||busy||groupScheduleLoading||!editorGroupSlots)return;
    const description=groupSaveScope==="biweekly"?`Remove all every-other-week assignments for ${editingGroupData.name}?`:`Remove the specific-week assignment for ${weekLabel}?`;
    if(!window.confirm(description))return;
    setBusy(true);setError("");setMessage("");try{
      if(groupSaveScope==="biweekly")await api(`/api/schedule/biweekly/${dateKey(week)}`,{method:"DELETE",body:JSON.stringify({groupId:editingGroup})});
      else await api(`/api/schedule/group/${editingGroup}/custom/${dateKey(week)}`,{method:"DELETE"});
      setGroupScheduleDirty(false);
      setMessage(groupSaveScope==="biweekly"?"All every-other-week group assignments cleared.":`The ${weekLabel} group assignment was cleared.`);
      setEditorGroupSlots(null);setGroupScheduleRevision(current=>current+1);
    }catch(e){flashError(e);}finally{setBusy(false);}
  };
  const authSubmit=async(e:React.FormEvent)=>{e.preventDefault();setError("");setMessage("");setBusy(true);try{
    if(mode==="login"){const r=await api<{user:User}>("/api/auth/login",{method:"POST",body:JSON.stringify({username:form.username,password:form.password})});setUser(r.user);setPage("my-schedule");setMessage("Welcome back.");}
    else if(mode==="register"){const r=await api<{user:User;recoveryKey:string}>("/api/auth/register",{method:"POST",body:JSON.stringify({username:form.username,password:form.password})});setNewRecoveryKey(r.recoveryKey);setRecoveryKeyStatus("");setUser(r.user);setPage("my-schedule");setMessage("Account created. Start by setting your availability.");}
    else {const r=await api<{message:string}>("/api/auth/recover",{method:"POST",body:JSON.stringify({username:form.username,recoveryKey:form.recoveryKey,password:form.password})});setMessage(r.message);setForm(current=>({...current,recoveryKey:"",password:""}));setMode("login");}
  }catch(e){flashError(e);}finally{setBusy(false);}};
  const migratePassword=async(e:React.FormEvent)=>{e.preventDefault();setError("");setMessage("");setBusy(true);try{const r=await api<{message:string}>("/api/auth/migrate-password",{method:"POST",body:JSON.stringify({password:migrationPassword})});setUser(current=>current?{...current,passwordResetRequired:false}:current);setMigrationPassword("");setMessage(r.message);}catch(e){flashError(e);}finally{setBusy(false);}};
  const copyRecoveryKey=async()=>{try{await navigator.clipboard.writeText(newRecoveryKey);setRecoveryKeyStatus("Copied. Save it somewhere private.");}catch{setRecoveryKeyStatus("Could not copy automatically. Select and copy the key above.");}};
  const loadAdminUsers=useCallback(async()=>{const r=await api<{users:AdminUser[]}>("/api/admin/users");setAdminUsers(r.users);},[]);
  const generateAdminRecoveryKey=async(target:AdminUser)=>{if(!window.confirm(`Generate a new recovery key for ${target.username}? Any previous key will stop working.`))return;setBusy(true);setError("");setMessage("");try{const r=await api<{recoveryKey:string}>(`/api/admin/users/${encodeURIComponent(target.id)}/recovery-key`,{method:"POST"});setGeneratedAdminKey({username:target.username,key:r.recoveryKey});await loadAdminUsers();}catch(e){flashError(e);}finally{setBusy(false);}};
  const copyAdminRecoveryKey=async()=>{if(!generatedAdminKey)return;try{await navigator.clipboard.writeText(generatedAdminKey.key);setMessage("Recovery key copied. Share it privately.");}catch{setError("Could not copy automatically. Select and copy the key above.");}};
  const createGroup=async(e:React.FormEvent)=>{e.preventDefault();try{const r=await api<{group:{id:string;name:string}}>("/api/groups",{method:"POST",body:JSON.stringify({name:groupName})});setGroupName("");changeSelectedGroup(r.group.id);await loadGroups();setMessage("Group created.");}catch(e){flashError(e);}};
  const addMember=async(e:React.FormEvent,groupId:string)=>{e.preventDefault();try{await api(`/api/groups/${groupId}/members`,{method:"POST",body:JSON.stringify({username:memberNames[groupId]})});setMemberNames(p=>({...p,[groupId]:""}));await loadGroups();setMessage("Member added.");}catch(e){flashError(e);}};
  const removeMember=async(groupId:string,member:User)=>{const group=groups.find(g=>g.id===groupId);const isOwner=group?.owner.id===user?.id;const leavingSelf=!isOwner&&member.id===user?.id;if(!group||(!isOwner&&!leavingSelf)||!window.confirm(leavingSelf?`Leave ${group.name}?`:`Remove ${member.username} from ${group.name}?`))return;setBusy(true);setError("");try{await api(`/api/groups/${groupId}/members/${member.id}`,{method:"DELETE"});await loadGroups();if(leavingSelf){setGroupSlots([]);setGroupMembers([]);setGroupScheduleDirty(false);setMessage(`You left ${group.name}.`);}else{const r=await api<{slots:GroupSlot[];members:string[]}>(`/api/groups/${groupId}/schedule/${dateKey(week)}`);setGroupSlots(r.slots);setGroupMembers(r.members);setMessage(`${member.username} removed from ${group.name}.`);}}catch(e){flashError(e);}finally{setBusy(false);}};
  const transferGroup=async(group:Group)=>{if(!group.members.length){setError("Add a member first to transfer ownership.");return;}const name=window.prompt(`Transfer ownership of "${group.name}" to which member?\n${group.members.map(m=>m.username).join(", ")}`);if(!name)return;const target=group.members.find(m=>m.username.toLowerCase()===name.trim().toLowerCase());if(!target){setError("Choose one of the current members.");return;}if(!window.confirm(`Make ${target.username} the owner of ${group.name}? You will become a regular member.`))return;setBusy(true);setError("");try{await api(`/api/groups/${group.id}/transfer`,{method:"POST",body:JSON.stringify({userId:target.id})});await loadGroups();setGroupScheduleDirty(false);setMessage(`${target.username} is now the owner of ${group.name}.`);}catch(e){flashError(e);}finally{setBusy(false);}};
  const deleteGroup=async(group:Group)=>{if(!window.confirm(`Delete "${group.name}" and all of its shared availability? This cannot be undone.`))return;setBusy(true);setError("");try{await api(`/api/groups/${group.id}`,{method:"DELETE"});const r=await api<{groups:Group[]}>("/api/groups");setGroups(r.groups);setSelectedGroup(r.groups[0]?.id||"");setSelectedGroupView("calendar");setGroupSlots([]);setGroupMembers([]);setGroupScheduleDirty(false);setMessage(`${group.name} deleted.`);}catch(e){flashError(e);}finally{setBusy(false);}};
  const saveGroupColor=async(e:React.FormEvent,groupId:string)=>{e.preventDefault();setBusy(true);setError("");try{const r=await api<{group:{id:string;color:string}}>(`/api/groups/${groupId}`,{method:"PATCH",body:JSON.stringify({color:groupColor})});setGroups(current=>current.map(group=>group.id===groupId?{...group,color:r.group.color}:group));setScheduleLayers(current=>current.map(layer=>layer.id===groupId?{...layer,color:r.group.color}:layer));setOverviewLayers(current=>current.map(layer=>layer.id===groupId?{...layer,color:r.group.color}:layer));setGroupSlots(current=>current.map(slot=>slot.scheduledGroups?{...slot,scheduledGroups:slot.scheduledGroups.map(group=>group.id===groupId?{...group,color:r.group.color}:group)}:slot));setMessage("Group color updated.");}catch(e){flashError(e);}finally{setBusy(false);}};
  useEffect(()=>{
    if(page!=="my-schedule"||!profileTarget||!user)return;
    let cancelled=false;
    const username=profileTarget.username,weekStart=dateKey(week),key=JSON.stringify([user.id,username,weekStart]);
    setProfileRequest({key,status:"loading"});
    api<{user:{username:string};custom:Slot[];groups:LayerPayload[]}>(`/api/users/${encodeURIComponent(username)}/schedule/${weekStart}`,{cache:"no-store"}).then(r=>{
      if(!cancelled){setProfile({username:r.user.username,requestedUsername:username,weekStart,custom:toGrid(r.custom),groups:toLayers(r.groups)});setProfileRequest({key,status:"ready"});}
    }).catch(e=>{if(!cancelled){setProfileRequest({key,status:"error"});flashError(e);}});
    return()=>{cancelled=true;};
  },[page,profileTarget,week,user]);
  const openMemberProfile=(username:string)=>{setLookup(username);setProfileTarget({username});setError("");setPage("my-schedule");};
  useEffect(()=>{if(page==="admin"&&user?.isAdmin)void loadAdminUsers().catch(flashError);},[page,user?.isAdmin,loadAdminUsers]);
  const viewProfile=(e:React.FormEvent)=>{e.preventDefault();const username=lookup.trim();if(!username){setError("Enter a username to view their schedule.");return;}setError("");setProfileTarget({username});};
  const weekLabel=useMemo(()=>{const end=new Date(week);end.setDate(end.getDate()+6);return `${week.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})} – ${end.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}`;},[week]);
  const isCurrentWeek=dateKey(week)===dateKey(mondayOf(new Date()));
  const shiftWeek=(n:number)=>setWeek(w=>{const next=new Date(w);next.setDate(next.getDate()+n*7);next.setHours(0,0,0,0);return mondayOf(next);});
  const changeSaveScope=(next:"weekly"|"biweekly"|"week")=>{if(next===saveScope)return;if(dirty&&!window.confirm("Discard your unsaved changes and switch schedule scope?"))return;setSaveScope(next);};
  const changeGroupSaveScope=(next:"weekly"|"biweekly"|"week")=>{if(next===groupSaveScope)return;if(groupScheduleDirty&&!window.confirm("Discard unsaved group availability and switch schedule scope?"))return;setGroupSaveScope(next);};
  const discardEditorChanges=()=>{if(busy)return false;const hasChanges=editingGroup?groupScheduleDirty:dirty;return !hasChanges||window.confirm("Discard unsaved schedule changes?");};
  const changeEditorTarget=(next:string)=>{if(next===editingGroup||!discardEditorChanges())return;setDirty(false);setGroupScheduleDirty(false);setEditorGroupSlots(null);setEditingGroup(next);};
  const changePage=(next:typeof page)=>{if(next===page)return true;if(page==="edit-schedule"&&!discardEditorChanges())return false;setDirty(false);setGroupScheduleDirty(false);setPage(next);return true;};
  const showOwnSchedule=()=>{if(!changePage("my-schedule"))return;setProfileTarget(null);setProfile(null);setProfileRequest(null);setLookup("");setError("");if(page==="my-schedule")void loadOverview();};
  const changeEditorWeek=(next:Date)=>{if(dateKey(next)===dateKey(week)||!discardEditorChanges())return;setDirty(false);setGroupScheduleDirty(false);setWeek(next);};
  const shiftEditorWeek=(n:number)=>{const next=new Date(week);next.setDate(next.getDate()+n*7);changeEditorWeek(mondayOf(next));};
  const changeSelectedGroup=(next:string)=>{if(next===selectedGroup)return;setSelectedGroupView("calendar");setSelectedGroup(next);};
  const changeSelectedGroupView=(next:"calendar"|"settings")=>setSelectedGroupView(next);
  const logout=async()=>{if(page==="edit-schedule"&&!discardEditorChanges())return;try{await api("/api/auth/logout",{method:"POST"});}finally{setNewRecoveryKey("");setRecoveryKeyStatus("");setUser(null);setGroups([]);setGroupsLoaded(false);setEditingGroup("");setProfileTarget(null);setProfile(null);setProfileRequest(null);setLookup("");setPage("my-schedule");}};
  const profileKey=user&&profileTarget?JSON.stringify([user.id,profileTarget.username,dateKey(week)]):null;
  const profileStatus=profileKey&&profileRequest?.key===profileKey?profileRequest.status:"loading";
  const visibleProfile=profileStatus==="ready"&&profile&&profileTarget&&profile.requestedUsername===profileTarget.username&&profile.weekStart===dateKey(week)?profile:null;
  if(!user) return <main className="auth-page"><button className="theme-toggle auth-theme-toggle" type="button" onClick={()=>setTheme(current=>current==="dark"?"light":"dark")} aria-label={`Switch to ${theme==="dark"?"light":"dark"} mode`} title={`Switch to ${theme==="dark"?"light":"dark"} mode`}><span aria-hidden="true">{theme==="dark"?"☀":"☾"}</span><span>{theme==="dark"?"Light":"Dark"}</span></button><div className="auth-brand"><div className="brand-mark">ct</div><span>commontime</span></div><section className="auth-card"><div className="eyebrow">YOUR TIME, IN SYNC</div><h1>{mode==="register"?"Create your account":mode==="forgot"?"Recover your account":"Make time together."}</h1><p className="muted">{mode==="register"?"Create a schedule and coordinate with your people.":mode==="forgot"?"Enter your username, recovery key, and a new password.":"Sign in to see when everyone is free."}</p>
    <form onSubmit={authSubmit} className="auth-form">{(mode==="login"||mode==="register"||mode==="forgot")&&<label>Username<input required minLength={3} maxLength={24} value={form.username} onChange={e=>setForm({...form,username:e.target.value})} autoComplete="username" placeholder="your_username"/></label>}{mode==="forgot"&&<label>Recovery key<input required minLength={20} maxLength={200} value={form.recoveryKey} onChange={e=>setForm({...form,recoveryKey:e.target.value})} autoComplete="one-time-code" placeholder="Your one-time recovery key"/></label>}{(mode==="login"||mode==="register"||mode==="forgot")&&<label>{mode==="forgot"?"New password":"Password"}<input required minLength={mode==="login"?1:6} maxLength={128} type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} autoComplete={mode==="login"?"current-password":"new-password"} placeholder={mode==="login"?"Your password":"At least 6 characters"}/></label>}<button className="primary-button" disabled={busy}>{busy?"Please wait…":mode==="login"?"Sign in":mode==="register"?"Create account":"Reset password"}</button></form>
    {message&&<div className="notice success">{message}</div>}{error&&<div className="notice error">{error}</div>}
    <div className="auth-links">{mode==="login"&&<><button onClick={()=>setMode("register")}>Create an account</button><button onClick={()=>setMode("forgot")}>Forgot password?</button></>}{mode!=="login"&&<button onClick={()=>{setMode("login");setError("");}}>Back to sign in</button>}</div><div className="security-note"><span>♢</span> {mode==="register"?"Save your one-time recovery key somewhere private. It is shown only once.":mode==="forgot"?"Your recovery key can be used once to set a new password.":"Passwords are securely hashed. Keep your recovery key private."}</div></section><footer>Plan less. Be there more.</footer></main>;
  return <div className="app-shell"><aside className="sidebar"><div className="brand"><div className="brand-mark">ct</div><span>commontime</span></div><div className="workspace-label">WORKSPACE</div><nav><button className={page==="my-schedule"?"nav-item active":"nav-item"} onClick={showOwnSchedule}><span>▦</span> Schedule</button><button className={page==="edit-schedule"?"nav-item active":"nav-item"} onClick={()=>changePage("edit-schedule")}><span>✎</span> Edit schedule</button><button className={page==="groups"?"nav-item active":"nav-item"} onClick={()=>changePage("groups")}><span>♧</span> Groups <span className="nav-count">{groups.length}</span></button></nav><div className="sidebar-bottom"><div className="avatar">{user.username.slice(0,1).toUpperCase()}</div><div className="user-details"><strong>{user.username}</strong><span>Personal workspace</span></div><button className="icon-button" onClick={logout} title="Sign out">↗</button></div></aside>
    <main className="main-content"><header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="crumb-sep">/</span><strong>{page==="my-schedule"?"Schedule":page==="edit-schedule"?"Edit schedule":page==="admin"?"Admin":"Groups"}</strong></div><div className="topbar-actions"><button className="theme-toggle" type="button" onClick={()=>setTheme(current=>current==="dark"?"light":"dark")} aria-label={`Switch to ${theme==="dark"?"light":"dark"} mode`} title={`Switch to ${theme==="dark"?"light":"dark"} mode`}><span aria-hidden="true">{theme==="dark"?"☀":"☾"}</span><span>{theme==="dark"?"Light":"Dark"}</span></button><div className="top-user"><span className="online-dot"/>{user.username}</div></div></header>
    <div className="content-wrap">
      {user.isAdmin&&<div className="admin-tab-bar" role="tablist" aria-label="Administrator tabs"><button type="button" role="tab" aria-selected={page==="admin"} className={page==="admin"?"admin-tab active":"admin-tab"} onClick={()=>changePage("admin")}>Admin</button></div>}
      {newRecoveryKey&&<section className="notice success"><strong>Save your recovery key now</strong><p>This key is shown only once. Anyone with it can reset your password. Store it somewhere private; it cannot be recovered if lost.</p><code style={{display:"block",overflowWrap:"anywhere",userSelect:"all",margin:"12px 0"}}>{newRecoveryKey}</code><button className="primary-button" type="button" onClick={()=>void copyRecoveryKey()}>Copy recovery key</button><button className="secondary-button" type="button" onClick={()=>{setNewRecoveryKey("");setRecoveryKeyStatus("");}}>I saved it</button>{recoveryKeyStatus&&<small style={{display:"block",marginTop:"8px"}}>{recoveryKeyStatus}</small>}</section>}
      {user.passwordResetRequired&&<section className="notice error"><strong>Update your password to keep your account secure.</strong><p>Your account uses the previous password format. Choose a new password now; your schedules and groups will remain unchanged.</p><form className="auth-form" onSubmit={migratePassword}><label>New password<input required minLength={6} maxLength={128} type="password" autoComplete="new-password" value={migrationPassword} onChange={event=>setMigrationPassword(event.target.value)} placeholder="At least 6 characters"/></label><button className="primary-button" disabled={busy}>{busy?"Please wait…":"Update password"}</button></form></section>}
      {page==="my-schedule"&&<><div className="page-heading"><div><div className="eyebrow">AVAILABILITY</div><h1>Schedule</h1><p className="muted">View your schedule or look up someone else's availability.</p></div></div>
        <form className="search-card" onSubmit={viewProfile}><div className="search-symbol" aria-hidden="true">⌕</div><input aria-label="Username" placeholder="Search by username…" value={lookup} onChange={e=>setLookup(e.target.value)} required/><button className="primary-button">View profile</button></form>
        <div className={`schedule-card ${!profileTarget&&weekFinished?"is-week-finished":""}`}><div className="card-head"><div><div className="section-kicker">{profileTarget?"MEMBER PROFILE":"WEEK AT A GLANCE"}</div><h2>{profileTarget?<><span className="avatar small">{(visibleProfile?.username||profileTarget.username)[0].toUpperCase()}</span> {visibleProfile?.username||profileTarget.username}</>:"Your availability"}</h2><p>{profileTarget?"Availability for the selected week. Group colours show all their scheduled sessions.":"Read-only overview of your effective schedule for the selected week."}</p></div>{profileTarget&&<button type="button" className="secondary-button" onClick={showOwnSchedule}>Your schedule</button>}</div>
        <div className={`week-control ${isCurrentWeek?"current-week":""}`}><button className="arrow-button" onClick={()=>shiftWeek(-1)} aria-label="Previous week">‹</button><div><strong>{weekLabel}</strong><span>Selected week</span></div><button className="arrow-button" onClick={()=>shiftWeek(1)} aria-label="Next week">›</button><button className="today-button" onClick={()=>setWeek(mondayOf(new Date()))}>This week</button></div>
        {profileTarget?<LoadingFrame loading={profileStatus==="loading"}>{visibleProfile?<WeeklyOverview grid={visibleProfile.custom} layers={visibleProfile.groups}/>:<div className="profile-loading">{profileStatus==="error"?"Could not load this profile. Search again to retry.":""}</div>}</LoadingFrame>:<><LoadingFrame loading={overviewLoading}><WeeklyOverview grid={overviewGrid} layers={overviewLayers} overrideKinds={overviewOverrideKinds}/></LoadingFrame>
        <div className={`week-finished-bar ${weekFinished?"finished":"unfinished"}`}><span className="status-dot"/><span>{weekFinished?`Week of ${weekLabel} is marked finished`:`Week of ${weekLabel} is not marked finished`}</span></div>
        <div className="card-footer"><span className="saved"><span className="status-dot"/>Read-only view</span><button className="primary-button" onClick={()=>setPage("edit-schedule")}>Edit schedule ↗</button></div></>}</div>
      </>}
      {page==="edit-schedule"&&<><div className="page-heading"><div><div className="eyebrow">SCHEDULES</div><h1>Edit {editingGroupData?editingGroupData.name:"your schedule"}</h1><p className="muted">Set usual hours, then adjust any specific week.</p></div><div className="heading-date"><span className="calendar-icon">▦</span><div><strong>{(editingGroup?groupSaveScope:saveScope)==="weekly"?"Recurring weekly hours":(editingGroup?groupSaveScope:saveScope)==="biweekly"?"Every other week":weekLabel}</strong><span>{(editingGroup?groupSaveScope:saveScope)==="weekly"?"Repeats every week":(editingGroup?groupSaveScope:saveScope)==="biweekly"?`Baseline ${biweeklyAnchorWeekStart||dateKey(week)}`:"Selected week"}</span></div></div></div>
        {ownedGroups.length>0&&<label className="schedule-target">Schedule to edit<select value={editingGroup} onChange={event=>changeEditorTarget(event.target.value)} disabled={busy}><option value="">Your schedule</option>{ownedGroups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label>}
        <div className={`schedule-card ${!editingGroup&&weekFinished?"is-week-finished":""}`}><div className="card-head"><div><div className="section-kicker">SCHEDULE SETTINGS</div><h2>{editingGroupData?`${editingGroupData.name} schedule`:"Your weekly hours"}</h2><p>{editingGroupData?"Click and drag to reserve time for all group members. Availability reflects the selected week.":"Click and drag across 15-minute blocks to set availability."}</p></div></div>
        <div className="apply-changes scope-control"><strong>Apply edits to</strong><div className="segmented"><button className={(editingGroup?groupSaveScope:saveScope)==="weekly"?"selected":""} disabled={busy} onClick={()=>editingGroup?changeGroupSaveScope("weekly"):changeSaveScope("weekly")}>Every week</button><button className={(editingGroup?groupSaveScope:saveScope)==="biweekly"?"selected":""} disabled={busy} onClick={()=>editingGroup?changeGroupSaveScope("biweekly"):changeSaveScope("biweekly")}>Every other week</button><button className={(editingGroup?groupSaveScope:saveScope)==="week"?"selected":""} disabled={busy} onClick={()=>editingGroup?changeGroupSaveScope("week"):changeSaveScope("week")}>A specific week</button></div>{(editingGroup?groupSaveScope:saveScope)!=="weekly"&&<button type="button" className="mini-button clear-overrides-button" disabled={busy||(!!editingGroup&&(groupScheduleLoading||!editorGroupSlots))} onClick={editingGroup?clearGroupOverrides:clearScheduleOverrides}>{busy?"Clearing…":(editingGroup?groupSaveScope:saveScope)==="biweekly"?"Clear all every-other-week overrides":"Clear this week's overrides"}</button>}</div>
        {(!!editingGroup||saveScope!=="weekly")&&<div className={`week-control edit-week-control ${isCurrentWeek?"current-week":""}`}><button className="arrow-button" disabled={busy} onClick={()=>shiftEditorWeek(-1)} aria-label="Previous week">‹</button><div><strong>{weekLabel}</strong><span>{editingGroup?groupSaveScope==="week"?"Editing this week only":"Availability preview for this week":saveScope==="biweekly"?"Baseline / alternating week":!weekStatusReady?(finishedWeekRequest?.key===finishedWeekKey&&finishedWeekRequest.status==="error"?"Week status unavailable":"Loading week status…"):weekFinished?"Week marked finished":"Editing this week only"}</span></div><button className="arrow-button" disabled={busy} onClick={()=>shiftEditorWeek(1)} aria-label="Next week">›</button><button className="today-button" disabled={busy} onClick={()=>changeEditorWeek(mondayOf(new Date()))}>This week</button>{!editingGroup&&saveScope==="week"&&<button type="button" className={`week-completion-button ${weekFinished?"secondary-button":"primary-button"}`} disabled={busy||!weekStatusReady} onClick={()=>void toggleWeekFinished()}>{weekFinished?"Mark as not finished":"Mark this week"}</button>}</div>}
        {editingGroupData?<><div className="group-legend"><span><i className="legend-green"/>Everyone free</span><span><i className="legend-yellow"/>One unavailable</span><span><i className="legend-unavailable"/>Multiple unavailable</span><span><i style={{background:editingGroupData.color}}/>Scheduled session</span></div><LoadingFrame loading={groupScheduleLoading}>{editorGroupSlots?<ScheduleGrid grid={emptyGrid()} baselineGrid={groupBaselineGrid} layers={[{id:editingGroup,name:editingGroupData.name,color:editingGroupData.color,grid:groupAssignmentGrid,baseline:groupBaselineGrid}]} activeGroup={{id:editingGroup,name:editingGroupData.name,color:editingGroupData.color,grid:groupAssignmentGrid,baseline:groupBaselineGrid,players:[editingGroupData.owner,...editingGroupData.members.filter(member=>member.id!==editingGroupData.owner.id)].map(member=>member.username)}} editable scope={groupSaveScope} onChangeGroup={mutateGroupAssignment} groupSlots={editorGroupSlots}/>:!groupScheduleLoading&&<p>Group schedule could not be loaded. <button type="button" className="mini-button" onClick={()=>setGroupScheduleRevision(current=>current+1)}>Retry</button></p>}</LoadingFrame></>:<LoadingFrame loading={scheduleLoading}><ScheduleGrid grid={grid} baselineGrid={baseGrid} layers={scheduleLayers} editable scope={saveScope} onChange={mutateGrid}/></LoadingFrame>}
        <div className="card-footer"><span className={(editingGroup?groupScheduleDirty||!editorGroupSlots:dirty)?"unsaved":"saved"}><span className="status-dot"/>{editingGroup&&!editorGroupSlots?(groupScheduleLoading?"Loading schedule":"Schedule unavailable"):(editingGroup?groupScheduleDirty:dirty)?"Unsaved changes":"All changes saved"}</span><button className="primary-button save-button" disabled={busy||(editingGroup?!groupScheduleDirty||groupScheduleLoading||!editorGroupSlots:!dirty||scheduleLoading)} onClick={editingGroup?saveGroupSchedule:saveSchedule}>{busy?"Saving…":"Save schedule"} <span>↗</span></button></div></div>
      </>}
      {page==="groups"&&<><div className="page-heading"><div><div className="eyebrow">BETTER TOGETHER</div><h1>Find your overlap.</h1><p className="muted">Bring your people together and spot a time that works for everyone.</p></div></div><div className="groups-layout"><section className="schedule-card group-list"><div className="card-head"><div><div className="section-kicker">YOUR CIRCLES</div><h2>Groups</h2></div><span className="count-pill">{groups.length}</span></div><form className="create-group" onSubmit={createGroup}><input placeholder="New group name…" value={groupName} onChange={e=>setGroupName(e.target.value)} required maxLength={60}/><button className="primary-button">+ Create</button></form>{groups.length===0&&<div className="empty-state"><div>♧</div><strong>Your people, all in one place.</strong><p>Create a group, then add members by username.</p></div>}{groups.map(g=><button key={g.id} className={`group-row ${selectedGroup===g.id?"active":""}`} onClick={()=>changeSelectedGroup(g.id)}><span className="group-icon" style={{background:g.color,color:"#fff"}}>{g.name.slice(0,1).toUpperCase()}</span><span className="group-row-info"><strong>{g.name}</strong><small>{g.members.length+1} people · owner {g.owner.username}</small></span><span>›</span></button>)}</section>
      <section className="schedule-card group-detail">
        <div className="card-head">
          <div><div className="section-kicker">SHARED CALENDAR</div><h2>{groups.find(g=>g.id===selectedGroup)?.name||"Select a group"}</h2><p>Combined in 15-minute intervals from availability shared with everyone plus this group's own.</p><p className="group-owner">Owner: {groups.find(g=>g.id===selectedGroup)?.owner.username||"Unknown"}</p></div>
        </div>
        {selectedGroup&&<>
          {isSelectedGroupOwner&&<div className="group-view-tabs" role="tablist" aria-label="Selected group view">
            <button type="button" role="tab" aria-selected={selectedGroupView==="calendar"} className={selectedGroupView==="calendar"?"selected":""} onClick={()=>changeSelectedGroupView("calendar")}>Shared calendar</button>
            <button type="button" role="tab" aria-selected={selectedGroupView==="settings"} className={selectedGroupView==="settings"?"selected":""} onClick={()=>changeSelectedGroupView("settings")}>Group settings</button>
          </div>}
          <div className="member-chips">{groupPeople.map(member=><span key={member.id} className={`member-chip ${groupFinished.includes(member.username)?"finished":"unfinished"}`} title={groupFinished.includes(member.username)?`${member.username} finished the week of ${weekLabel}`:`${member.username} has not finished the week of ${weekLabel}`}><span className="tiny-avatar">{member.username[0].toUpperCase()}</span><button type="button" className="member-profile-link" onClick={()=>openMemberProfile(member.username)}>{member.username}</button>{((isSelectedGroupOwner&&member.id!==selectedGroupData?.owner.id)||(!isSelectedGroupOwner&&member.id===user.id))&&<button type="button" className="remove-member-button" title={isSelectedGroupOwner?`Remove ${member.username}`:"Leave group"} aria-label={isSelectedGroupOwner?`Remove ${member.username} from group`:"Leave group"} disabled={busy} onClick={()=>removeMember(selectedGroup,member)}>×</button>}</span>)}</div>
          {selectedGroupView==="settings"&&isSelectedGroupOwner&&selectedGroupData&&<section className="group-settings">
            <h3>Group settings</h3>
            <form className="add-member" onSubmit={e=>addMember(e,selectedGroup)}><input placeholder="Add member by username…" value={memberNames[selectedGroup]||""} onChange={e=>setMemberNames(p=>({...p,[selectedGroup]:e.target.value}))} required/><button className="secondary-button">Add member</button></form>
            <form className="group-color-editor" onSubmit={e=>saveGroupColor(e,selectedGroupData.id)}><label htmlFor="group-color">Group color</label><input id="group-color" type="color" value={groupColor} onChange={e=>setGroupColor(e.target.value)} aria-label="Choose group color"/><span>{groupColor.toUpperCase()}</span><button className="secondary-button" disabled={busy||groupColor.toLowerCase()===selectedGroupData.color.toLowerCase()}>Save color</button></form>
            <div className="group-owner-actions"><button type="button" className="secondary-button" disabled={busy} onClick={()=>transferGroup(selectedGroupData)}>Transfer ownership</button><button type="button" className="danger-button" disabled={busy} onClick={()=>deleteGroup(selectedGroupData)}>Delete group</button></div>
          </section>}
          {selectedGroupView==="calendar"&&<div className={`week-control ${isCurrentWeek?"current-week":""}`}><button className="arrow-button" onClick={()=>shiftWeek(-1)} aria-label="Previous week">‹</button><strong>{weekLabel}</strong><button className="arrow-button" onClick={()=>shiftWeek(1)} aria-label="Next week">›</button><button className="today-button" onClick={()=>setWeek(mondayOf(new Date()))}>This week</button></div>}
          {selectedGroupView==="calendar"&&<><div className="group-legend"><span><i className="legend-green"/>Everyone free</span><span><i className="legend-red"/>Multiple unavailable</span><span><i className="legend-yellow"/>One unavailable</span><span><i className="legend-group" style={{background:groups.find(g=>g.id===selectedGroup)?.color}}/>Scheduled session</span></div>
          <div className="group-day-grid">{DAYS.map((d,di)=><div className="group-day" key={d}><div className="group-day-name">{d.slice(0,3)}</div><div className="group-day-slots">{Array.from({length:96},(_,s)=>{const item=groupSlots.find(x=>x.day===di&&x.slot===s);const scheduled=item?.scheduledGroups||[];const availability=item?(item.unavailable.length?`Unavailable: ${item.unavailable.join(", ")}`:"Everyone available"):"Loading";const details=scheduled.map(group=>`${group.name}: ${group.players.join(", ")}`).join("; ");return <span key={s} style={scheduled.length?{background:scheduleBackground("var(--group-availability-color)",scheduled.map(group=>group.color))}:undefined} className={`group-slot ${item?.status||"loading"} ${scheduled.length?"group-only":""} ${s%4===0?"hour-start":s%2===0?"half-hour-start":""}`} title={`${d} ${labelTime(s)} · ${availability}${details?`; Scheduled: ${details}`:""}`}/>})}</div></div>)}</div>
          <div className="time-axis group-time-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div></>}
        </>}
      </section></div></>}
      {page==="admin"&&user.isAdmin&&<><div className="page-heading"><div><div className="eyebrow">ADMINISTRATION</div><h1>Manage users</h1><p className="muted">View accounts and generate one-time recovery keys. A new key replaces the user's previous key and is shown only once.</p></div><button className="secondary-button" type="button" disabled={busy} onClick={()=>void loadAdminUsers().catch(flashError)}>Refresh users</button></div>
        {generatedAdminKey&&<section className="notice success admin-recovery-key"><strong>Recovery key for {generatedAdminKey.username}</strong><p>This key is shown only once. Share it privately with the account owner. Anyone with it can reset their password.</p><code>{generatedAdminKey.key}</code><button className="primary-button" type="button" onClick={()=>void copyAdminRecoveryKey()}>Copy recovery key</button><button className="secondary-button" type="button" onClick={()=>setGeneratedAdminKey(null)}>Dismiss</button></section>}
        <section className="schedule-card admin-users-card"><div className="card-head"><div><div className="section-kicker">ALL ACCOUNTS</div><h2>Users</h2></div><span className="count-pill">{adminUsers.length}</span></div>
          {adminUsers.length===0?<p className="muted">No users found.</p>:<div className="admin-users-list"><div className="admin-users-header"><span>User</span><span>Joined</span><span>Recovery key</span><span>Role</span><span>Actions</span></div>{adminUsers.map(target=><div className="admin-user-row" key={target.id}><strong>{target.username}</strong><span>{new Date(target.createdAt).toLocaleDateString()}</span><span>{target.hasRecoveryKey?"Available":"Not set"}</span><span>{target.isAdmin?"Admin":"User"}</span><button type="button" className="secondary-button" disabled={busy} onClick={()=>void generateAdminRecoveryKey(target)}>Generate key</button></div>)}</div>}
        </section></>}
      {(message||error)&&<div className={`toast ${error?"toast-error":"toast-success"}`}><span>{error?"!":"✓"}</span>{error||message}<button onClick={()=>{setError("");setMessage("");}}>×</button></div>}
    </div></main></div>;
}
