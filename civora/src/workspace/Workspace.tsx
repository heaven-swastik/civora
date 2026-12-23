import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CityScene } from "../city/CityScene";
import type { MasterplanData, SimSnapshot } from "../city/types";
import { buildDailyPlan, clockLabel, dailyState, reportsThrough, slots, type DailySnapshots } from "../city/dailyLife";
import { api, money, pretty, type Decision, type Mode, type Run, type RunEvent, type Runtime, type Time, type Weather } from "./api";
import "./workspace.css";
import { EvidenceGraph } from "./EvidenceGraph";
import { RecordFields } from "./RecordFields";
import { GuidedStory } from "./GuidedStory";

const views = [
  ["story", "Guided walkthrough", "play"],
  ["city", "City map", "city"], ["citizens", "People", "person"],
  ["forensics", "AI decisions", "search"], ["graph", "Evidence links", "graph"],
  ["engineering", "Compare fixes", "layers"], ["challenge", "Test the AI", "shield"]
] as const;
type View = typeof views[number][0];
type RunSummary = { id:string; created:number; status:string; mode:Mode; challenge:boolean };
const icons: Record<string,string> = {
  city:"M3 21V9l6-4v16M9 21V3l8 4v14M17 12l4 2v7M1 21h22",
  person:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-5 3-7 8-7s8 2 8 7",
  search:"M10 16a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm5-1 6 6",
  graph:"M5 6l7 6 7-7M12 12l6 7M5 6l-1 13 8-7M7 6a2 2 0 1 0-4 0 2 2 0 0 0 4 0Zm7 6a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z",
  layers:"m2 8 10-5 10 5-10 5-10-5Zm0 5 10 5 10-5M2 18l10 5 10-5",
  shield:"M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6l-9-4Zm-4 10 3 3 5-6",
  play:"m7 4 14 8-14 8V4Z", arrow:"M3 12h17m-7-7 7 7-7 7",
  pin:"M12 22s8-8 8-14a8 8 0 0 0-16 0c0 6 8 14 8 14Zm0-11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  water:"M12 2c-3 5-8 9-8 14a8 8 0 0 0 16 0c0-5-5-9-8-14Z",
  check:"m4 12 5 5L20 6", download:"M12 3v13m-5-5 5 5 5-5M4 19h16",
  activity:"M2 12h5l3-8 4 16 3-8h5", clock:"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v7l4 2"
};
function Icon({ name, size=19 }: { name:string; size?:number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name] || icons.activity}/></svg>;
}
function Portrait({ index, color }: { index:number; color:string }) {
  const skin = ["#b97851", "#d49a70", "#995f43", "#c78c62", "#ad704c"][index%5];
  const hair = index%5===0 ? "#aaa39c" : index%3===0 ? "#39231e" : "#211b20";
  return <svg className="portrait-art" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="16" fill="#dbe4ef"/>
    <path d="M7 64c1-16 12-22 25-22s24 6 25 22" fill={color}/>
    <path d="M26 38h12v12c-4 5-8 5-12 0z" fill={skin}/>
    <ellipse cx="32" cy="27" rx="15" ry="19" fill={skin}/>
    <path d="M17 28C12 8 29 3 39 9c10 2 12 13 8 21l-3-11c-9 4-15 1-20-3-1 6-4 10-7 12z" fill={hair}/>
    <path d="M22 25l6-1m8 0 6 1" stroke={hair} strokeWidth="1.8" strokeLinecap="round"/>
    <circle cx="25" cy="29" r="1.7" fill="#302329"/><circle cx="39" cy="29" r="1.7" fill="#302329"/>
    <path d="M29 37q3 3 6 0" fill="none" stroke="#824b3b" strokeWidth="1.7" strokeLinecap="round"/>
  </svg>;
}
function getView(): View {
  const key = window.location.hash.slice(1);
  if (key === "forensics") return "story";
  return views.some(v => v[0] === key) ? key as View : "story";
}
const activeStatus = (r:Run|null) => !!r && ["queued","running"].includes(r.status);
const statusName = (s:string) => ({ CLEAR:"On route", REROUTED:"Taking a detour", CUT_OFF:"Route unavailable", AT_HOME:"At home" }[s] || pretty(s));
const metricRows = [["Incidents","incident_count",""],["Peak water","peak_water_depth_m"," m"],["Trip delay","total_delay_min"," min"],["Residents cut off","cut_off_residents",""]] as const;
const roleNames: Record<string,string> = { resident:"Resident", mobility:"Mobility specialist", environment:"Drainage specialist", equity:"Access specialist", parent:"Parent AI", engineer:"Design specialist", auditor:"Independent auditor", planner:"Planning advisor" };

export default function Workspace() {
  const [view,setView] = useState<View>(getView);
  const [city,setCity] = useState<MasterplanData|null>(null);
  const [sim,setSim] = useState<SimSnapshot|null>(null);
  const [baselineSim,setBaselineSim] = useState<SimSnapshot|null>(null);
  const [runtime,setRuntime] = useState<Runtime|null>(null);
  const [run,setRun] = useState<Run|null>(null);
  const [history,setHistory] = useState<RunSummary[]>([]);
  const [events,setEvents] = useState<RunEvent[]>([]);
  const [weather,setWeather] = useState<Weather>("monsoon");
  const [time,setTime] = useState<Time>("evening");
  const [mode,setMode] = useState<Mode>("live");
  const [budget,setBudget] = useState(5000000);
  const [selected,setSelected] = useState<string|null>(null);
  const [decision,setDecision] = useState<number|null>(null);
  const [evidence,setEvidence] = useState<string|null>(null);
  const [graphIncident,setGraphIncident] = useState<string|null>(null);
  const [minute,setMinute] = useState(35);
  const [animate,setAnimate] = useState(false);
  const [daily,setDaily] = useState<DailySnapshots|null>(null);
  const [dayMinute,setDayMinute] = useState(480);
  const [dailyError,setDailyError] = useState("");
  const [reset,setReset] = useState(0);
  const [preview,setPreview] = useState(false);
  const [option,setOption] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [note,setNote] = useState("");
  const [connected,setConnected] = useState(false);
  const [setupOpen,setSetupOpen] = useState(false);
  const result = run?.result;
  const design = option && result?.tested[option] ? option : result?.selected;
  const experiment = design ? result?.tested[design] : null;
  const running = activeStatus(run);
  const go = useCallback((v:View) => { const target=v==="forensics"?"story":v; window.location.hash=target; setView(target); window.scrollTo({top:0,behavior:"smooth"}); }, []);
  useEffect(() => {
    const onHash = () => setView(getView());
    window.addEventListener("hashchange",onHash);
    api<MasterplanData>("/masterplan").then(setCity).catch(e => setError(e.message));
    api<Runtime>("/agent-lab/status").then(setRuntime).catch(() => setRuntime(null));
    const id = localStorage.getItem("civora-run");
    if (id) api<Run>("/agent-lab/runs/"+id).then(r => {
      setRun(r); setEvents(r.events); setWeather(r.request.weather); setTime(r.request.time_of_day); setMode(r.request.mode); setBudget(r.request.budget_inr ?? 5000000);
    }).catch(() => localStorage.removeItem("civora-run"));
    return () => window.removeEventListener("hashchange",onHash);
  }, []);
  useEffect(() => {
    api<RunSummary[]>("/agent-lab/runs").then(setHistory).catch(() => {});
  }, [run?.id, run?.status]);
  useEffect(() => {
    let live = true;
    setDaily(null); setDailyError(""); setAnimate(false); setDayMinute(480);
    Promise.all(slots.map(s => api<SimSnapshot>("/masterplan/simulate", {weather, time_of_day:s.key})))
      .then(items => {if(live) setDaily(Object.fromEntries(slots.map((s,i)=>[s.key,items[i]])) as DailySnapshots);})
      .catch(e => {if(live) setDailyError(e.message);});
    return () => {live=false;};
  }, [weather]);
  useEffect(() => {
    if (!animate) return;
    const timer = window.setInterval(() => setDayMinute(m => Math.min(1439,m+2)), 250);
    return () => window.clearInterval(timer);
  }, [animate]);
  useEffect(() => {if(dayMinute >= 1439) setAnimate(false);}, [dayMinute]);
  async function loadRun(id:string) {
    if (!id) return;
    setError("");
    try {
      const r = await api<Run>("/agent-lab/runs/"+id);
      setRun(r); setEvents(r.events); setWeather(r.request.weather); setTime(r.request.time_of_day);
      setMode(r.request.mode); setBudget(r.request.budget_inr ?? 5000000);
      setPreview(false); setOption(null); setDecision(null); setEvidence(null); setSelected(null); setGraphIncident(null);
      localStorage.setItem("civora-run",r.id);
      go(r.request.challenge ? "challenge" : "story");
    } catch(e) {setError((e as Error).message);}
  }
  useEffect(() => {
    if (!run || !running) return;
    const source = new EventSource("/api/v1/agent-lab/runs/"+run.id+"/events");
    const id = run.id;
    source.onopen = () => setConnected(true);
    source.onmessage = e => {
      const item = JSON.parse(e.data) as RunEvent;
      setEvents(old => old.some(x => x.seq === item.seq) ? old : [...old,item].sort((a,b)=>a.seq-b.seq));
    };
    source.addEventListener("complete", () => {
      source.close(); setConnected(false);
      api<Run>("/agent-lab/runs/"+id).then(r => {setRun(r); setEvents(r.events);}).catch(e => setError(e.message));
    });
    source.onerror = () => { setConnected(false); };
    return () => {source.close(); setConnected(false);};
  }, [run?.id, running]);
  useEffect(() => {
    let live = true;
    const request = run && !running && result
      ? api<SimSnapshot>("/agent-lab/runs/"+run.id+"/scene?design=baseline")
      : api<SimSnapshot>("/masterplan/simulate",{weather,time_of_day:time});
    request.then(s => {if (live) {setBaselineSim(s); setMinute(s.eval_minute);}}).catch(e => {if (live) setError(e.message);});
    return () => {live=false;};
  }, [run?.id, running, !!result, weather, time]);
  useEffect(() => {
    let live = true;
    if (!preview || !run || !result || !design) {setSim(baselineSim); return;}
    api<SimSnapshot>("/agent-lab/runs/"+run.id+"/scene?design=proposed&option_id="+encodeURIComponent(design))
      .then(s=>{if(live){setSim(s);setMinute(s.eval_minute);}}).catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  }, [baselineSim, preview, run?.id, !!result, design]);
  function clearRun() {
    setRun(null); setEvents([]); setPreview(false); setOption(null); setSelected(null); setDecision(null); setEvidence(null); setGraphIncident(null);
    localStorage.removeItem("civora-run"); setError("");
  }
  async function start(challenge=false, revisionOf?:string) {
    setBusy(true); setError(""); setPreview(false); setOption(null); setDecision(null); setEvidence(null); setSelected(null);
    try {
      const r = await api<Run>("/agent-lab/runs",{weather,time_of_day:time,mode,challenge,budget_inr:budget,seed:challenge ? undefined : revisionOf ? run?.request.seed : Math.floor(Math.random()*2147483647),revision_of:revisionOf});
      setRun(r); setEvents(r.events); setSetupOpen(false); localStorage.setItem("civora-run",r.id); go(challenge ? "challenge" : "story");
    } catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  async function action(path:string, body:unknown={}) {
    if (!run) return;
    setBusy(true); setError("");
    try {const r = await api<Run>("/agent-lab/runs/"+run.id+"/"+path,body); setRun(r); setEvents(r.events);}
    catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  function exportRun() {
    if (!run) return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(run,null,2)],{type:"application/json"}));
    const a=document.createElement("a"); a.href=url; a.download="civora-"+run.id+".json"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const currentSlot = slots.find(s=>dayMinute >= s.start && dayMinute < s.end);
  const dailyPlan = useMemo(()=>city && daily ? buildDailyPlan(city,daily) : null,[city,daily]);
  const mapSim = daily && !preview ? daily[currentSlot?.key || "morning"] : sim;
  const resident = mapSim?.residents.find(r=>r.id===selected);
  const life = dailyPlan && selected && !preview ? dailyState(dailyPlan,selected,dayMinute) : undefined;
  const reports = dailyPlan ? reportsThrough(dailyPlan,dayMinute) : [];
  const lifeControls = <div className="life-controls">
    <button className="primary" disabled={!daily || preview} onClick={()=>{if(dayMinute>=1439)setDayMinute(420);setAnimate(!animate);}}>{animate?"Pause day":"Play day"}</button>
    <button disabled={!daily || preview} onClick={()=>{setAnimate(false);setDayMinute(420);}}>Restart</button>
    <label>City clock <b>{clockLabel(dayMinute)}</b><input aria-label="City clock" type="range" min="0" max="1439" value={dayMinute} disabled={!daily || preview} onChange={e=>{setAnimate(false);setDayMinute(+e.target.value);}}/></label>
    <small>{dailyError ? "Daily routes unavailable: " + dailyError : !daily ? "Loading daily routes…" : preview ? "Daily playback is available for the baseline city." : "Scheduled trips · 1 second = 8 city minutes"}</small>
  </div>;
  const object = resident || mapSim?.roads.find(r=>r.id===selected) || mapSim?.drain_cells.find(r=>r.id===selected) || city?.buildings.find(r=>r.id===selected);
  const chosen = decision === null ? null : result?.trace[decision];
  const maxMinute = sim?.water_timeline.at(-1)?.minute || 60;
  const headings: Record<View,[string,string]> = {
    story:["Guided walkthrough","Follow one incident from the street to the planning decision."],
    city:["City map","Play a day to follow residents through the neighborhood, or select a street to inspect it."], citizens:["People","Follow a resident’s daily routine and see when a route disruption is encountered."],
    forensics:["AI decisions","See what each agent decided, why it decided, and which records it used."], graph:["Evidence links","Follow one incident from its location to the resident and citing agents."],
    engineering:["Compare fixes","Compare the current plan with tested changes, costs and remaining risks."], challenge:["Test the AI","Check a locked road prediction against a hidden simulated closure."]
  };
  const guidance: Record<View,{hint:string; next:View; action:string}> = {
    story:{hint:"Follow the incident on the map.",next:"city",action:"Explore city"},
    city:{hint:"Press Play day to watch scheduled journeys. Select a person for their activity and any encounter.",next:"citizens",action:"Explore people"},
    citizens:{hint:"Choose a person to see their current activity. The encounter feed follows the city clock.",next:"city",action:"Open city map"},
    forensics:{hint:result?"Select an agent card to read its decision and open its evidence.":"Choose conditions and a decision engine, then run an investigation.",next:"engineering",action:"Compare fixes"},
    graph:{hint:"Choose an incident, then select a card to inspect the linked record.",next:"forensics",action:"Read AI decisions"},
    engineering:{hint:result?"Choose Inspect to compare a design. Approval applies to the agent-selected design.":"First run an investigation to generate tested designs.",next:result?"graph":"forensics",action:result?"Inspect evidence links":"Set up investigation"},
    challenge:{hint:"Run a challenge, read the locked prediction, then reveal the simulated road closure.",next:"forensics",action:"Inspect AI decisions"}
  };
  const controls = <div className="scenario-controls">
    <label>Weather condition<select value={weather} disabled={running} onChange={e=>{clearRun();setWeather(e.target.value as Weather);}}>
      {(["clear","light_rain","monsoon","extreme_storm"] as const).map(v=><option key={v} value={v}>{pretty(v)}</option>)}
    </select><small>Changes the simulated rain.</small></label>
    <label>Time of day<select value={time} disabled={running} onChange={e=>{clearRun();setTime(e.target.value as Time);}}>
      {(["morning","midday","evening","night"] as const).map(v=><option key={v} value={v}>{pretty(v)}</option>)}
    </select><small>Changes journeys and opening hours.</small></label>
    <label>How decisions are made<select value={mode} disabled={running} onChange={e=>{clearRun();setMode(e.target.value as Mode);}}>
      <option value="live">Local AI model (Ollama)</option><option value="demo">Fixed rules (demo)</option>
    </select><small>Fixed rules need no local AI model.</small></label>
    <label>Maximum cost · INR<input type="number" min="1" max="1000000000" value={budget} disabled={running} onChange={e=>{clearRun();setBudget(Number(e.target.value));}}/><small>Used to check the proposed cost.</small></label>
    <button className="primary" onClick={()=>start(view==="challenge")} disabled={busy || running || !Number.isInteger(budget) || budget<1 || budget>1000000000}><Icon name="play" size={16}/>{running?"Running":"Run investigation"}</button>
  </div>;
  const empty = <div className="empty"><div className="empty-icon"><Icon name="layers" size={28}/></div><h2>No completed investigation</h2><p>Run a scenario to generate decisions, evidence and tested designs.</p>{controls}
    {mode==="live" && !runtime?.installed && <p className="warning">The configured Ollama model is unavailable. Start it or explicitly choose demo mode.</p>}</div>;
  return <div className="civora-app">
    <header className="app-header">
      <Link className="brand-link" to="/" aria-label="Civora landing page"><span className="brand-star">✦</span> CIVORA</Link>
      <div className="header-context"><span className="live-dot"/> City planning studio</div>
      {view!=="story" && <div className="header-end"><button className={"runtime "+(runtime?.installed?"ready":"")} title="Refresh local model status" onClick={()=>api<Runtime>("/agent-lab/status").then(setRuntime).catch(()=>setRuntime(null))}>{runtime?.installed ? runtime.model : "Model offline"}</button>
      <Link className="judge-link" to="/judge"><Icon name="play" size={15}/> Judge demo</Link>
      <select className="history-select" aria-label="Run history" value={run?.id || ""} onChange={e=>loadRun(e.target.value)}>
        <option value="">Run history</option>{history.map(r=><option value={r.id} key={r.id}>{new Date(r.created*1000).toLocaleDateString()} · {r.challenge?"Challenge":r.mode} · {r.id.slice(0,6)}</option>)}
      </select>
      <button onClick={exportRun} disabled={!run}><Icon name="download" size={16}/> Export</button></div>}
    </header>
    <nav className="story-nav" aria-label="Civora navigation">
      <button className={view==="story"?"active":""} onClick={()=>{setPreview(false);go("story");}}>Guided walkthrough</button>
      <details><summary>Explore workspace <span>⌄</span></summary><div>
        {views.filter(([id])=>id!=="story" && id!=="forensics").map(([id,label,icon])=><button key={id} className={view===id?"active":""} onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");go(id);}}><Icon name={icon} size={16}/>{label}</button>)}
      </div></details>
    </nav>
    <main className="app-main">
      {view!=="story" && <><div className="page-heading"><div><div className="eyebrow">Civora workspace <span> / </span> {String(views.findIndex(v=>v[0]===view)+1).padStart(2,"0")}</div>
        <h1>{headings[view][0]}</h1><p>{headings[view][1]}</p></div>
        <span className="scenario-badge"><Icon name="pin" size={15}/> Behala, Kolkata</span>
      </div>
      {error && <div role="alert" className="warning">{error} <button onClick={()=>setError("")}>Dismiss</button></div>}
      <section className="guide-strip" aria-label="Page guidance">
        <div><strong>What to do here</strong><p>{guidance[view].hint}</p></div>
        {(view!=="forensics" || result) && <button onClick={()=>{if(guidance[view].next==="forensics")setSetupOpen(true);go(guidance[view].next);}}>{guidance[view].action} <Icon name="arrow" size={16}/></button>}
      </section></>}
      {view==="story" && <GuidedStory city={city} baseline={baselineSim} proposed={sim} run={run} events={events}
        running={running} busy={busy} runtime={runtime} weather={weather} time={time} mode={mode}
        onWeather={v=>{clearRun();setWeather(v);}} onTime={v=>{clearRun();setTime(v);}} onMode={v=>{clearRun();setMode(v);}}
        onStart={()=>start()} onReset={clearRun} preview={preview} onPreview={setPreview} onReview={decision=>action("review",{decision,note:""})}/>}
      {view==="city" && <>
        {lifeControls}
        <div className="city-layout" id="city-scene">
          <section className="scene-card">
            <div className="scene-top"><span><i className="live-dot"/> {preview?"Proposed design":"Baseline city"}</span>
              <div>{result && <button onClick={()=>{setPreview(!preview);setSelected(null);setAnimate(false);}}>{preview?"Show baseline":"Show design"}</button>}
                <button onClick={()=>{setSelected(null);setReset(v=>v+1);}}>Reset view</button></div></div>
            <div className="scene-canvas">{city && mapSim ? <CityScene city={city} sim={mapSim} selected={selected} onSelect={id=>{setSelected(id);}} animate={animate} minute={minute} reset={reset} daily={!preview ? dailyPlan || undefined : undefined} dayMinute={dayMinute}/> : <div className="scene-loading">Connecting to city data…</div>}</div>
            <div className="scene-bottom"><div className="legend"><span><i className="water"/> Water</span><span><i className="route"/> Selected route</span><span><i className="people"/> Residents</span></div><span>Drag to orbit · Scroll to zoom</span></div>
            <div className="timeline-control"><Icon name="clock" size={17}/><label htmlFor="storm">Storm timeline</label>
              <input id="storm" type="range" min="0" max={maxMinute} step="1" value={Math.min(minute,maxMinute)} onChange={e=>setMinute(+e.target.value)}/><b>{minute} min</b></div>
          </section>
          <aside className="inspector">
            <div className="eyebrow">{resident?"Resident profile":object?"Location detail":"City overview"}</div>
            {resident ? <>
              <div className="portrait"><Portrait index={mapSim!.residents.findIndex(r=>r.id===resident.id)} color={resident.color}/></div>
              <h2>{resident.name}</h2><p>{resident.role} · Age {resident.age}</p>
              <span className={"status "+(resident.status==="CUT_OFF"?"bad":"")}>{life?.activity || statusName(resident.status)}</span>
              <dl>{life && <><dt>Current activity</dt><dd>{life.activity}</dd></>}<dt>Starting point</dt><dd>{resident.origin}</dd><dt>Destination</dt><dd>{life?.destination || resident.destination_label || resident.destination}</dd><dt>Travel time</dt><dd>{resident.travel_min} min</dd><dt>Extra delay</dt><dd>{resident.delay_min} min</dd></dl>
              {life?.report && <p className="warning">Simulated encounter · {life.report.headline}</p>}
              {result?.trace.find(d=>d.agent===resident.id) && <p className="muted">Recorded decision · {result.trace.find(d=>d.agent===resident.id)!.summary}</p>}
              <button onClick={()=>go("citizens")}>All residents <Icon name="arrow" size={15}/></button>
            </> : object ? <><h2>{"name" in object ? String(object.name) : selected}</h2><p>Selected infrastructure</p>
              <dl>{"status" in object && <><dt>Status</dt><dd>{pretty(String(object.status))}</dd></>}
                {"water_depth_m" in object && <><dt>Water depth</dt><dd>{Math.round(Number(object.water_depth_m)*1000)} mm</dd></>}
                {"width_m" in object && <><dt>Road width</dt><dd>{String(object.width_m)} m</dd></>}</dl>
              <details><summary>Technical record</summary><pre>{JSON.stringify(object,null,2)}</pre></details></> : <>
              <h2>Explore the city</h2><p>Select a person, road or water area to inspect the simulation.</p>
              <div className="insight"><Icon name="water"/><div><strong>{sim ? Math.round(sim.metrics.peak_water_depth_m*1000)+" mm" : "—"}</strong><small>Peak water depth at evaluation</small></div></div>
              <div className="insight"><Icon name="person"/><div><strong>{sim?.metrics.cut_off_residents ?? "—"}</strong><small>Residents with no route</small></div></div>
            </>}
          </aside>
        </div>
        <div className="section-line"><div><div className="eyebrow">People of Behala</div><h2>Resident journeys</h2></div><span>{sim?.residents.length ?? 0} residents</span></div>
        <div className="resident-grid">{sim?.residents.map((r,i)=><button key={r.id} className={"resident-card "+(selected===r.id?"selected":"")} onClick={()=>{setSelected(r.id);setAnimate(false);document.getElementById("city-scene")?.scrollIntoView({behavior:"smooth",block:"start"});}}>
          <Portrait index={i} color={r.color}/>
          <span><strong>{r.name}</strong><small>{r.role}</small></span><em className={r.status==="CUT_OFF"?"risk":""}>{statusName(r.status)}</em>
        </button>)}</div>
        <div className="bottom-action"><div><strong>Investigate the disruption</strong><p>Choose conditions before asking the AI specialists to investigate.</p></div><button className="primary" onClick={()=>{setSetupOpen(true);go("forensics");}}><Icon name="search" size={16}/> Set up investigation</button></div>
        <details className="panel"><summary>Scenario settings</summary>{controls}<p className="muted">Water uses the selected storm evaluation. Daily journeys use scheduled routes for four time periods.</p></details>
      </>}
      {view==="citizens" && <>
        {lifeControls}
        <div className="people-layout">
          <section><div className="section-line"><h2>Residents</h2><span>{sim?.residents.length || 0} people</span></div>
            <div className="resident-grid">{sim?.residents.map((r,i)=>{
              const state = dailyPlan && !preview ? dailyState(dailyPlan,r.id,dayMinute) : undefined;
              return <button key={r.id} className={"resident-card "+(selected===r.id?"selected":"")} onClick={()=>setSelected(r.id)}>
                <Portrait index={i} color={r.color}/><span><strong>{r.name}</strong><small>{r.role}</small><small>{state?.activity || statusName(r.status)}</small></span></button>;
            })}</div></section>
          <aside className="inspector"><div className="eyebrow">Resident diary</div>
            {resident ? <><div className="portrait"><Portrait index={sim!.residents.findIndex(r=>r.id===resident.id)} color={resident.color}/></div>
              <h2>{resident.name}</h2><p>{resident.role} · Age {resident.age}</p>
              <dl><dt>Now</dt><dd>{life?.activity || "Daily playback unavailable"}</dd><dt>Destination</dt><dd>{life?.destination || resident.destination_label}</dd>
                <dt>Routine</dt><dd>{resident.daily_routine || resident.role}</dd></dl>
              {life?.report && <p className="warning">{life.report.headline}</p>}
              <button onClick={()=>go("city")}>Locate on map <Icon name="pin" size={15}/></button></> : <><h2>Choose a resident</h2><p>See their current activity and routine here.</p></>}
          </aside>
        </div>
        <section className="panel"><div className="eyebrow">Daily activity</div><h2>Encounter feed</h2>
          <p className="muted">Simulated route encounters appear as the clock reaches them. These are observations for review, not live AI submissions.</p>
            {reports.length ? <div className="event-list">{reports.map(r=><div key={r.id+":"+r.minute}><i/><small>{clockLabel(r.minute)}</small><button onClick={()=>setSelected(r.residentId)}>{daily?.morning.residents.find(p=>p.id===r.residentId)?.name || r.residentId}</button><span>{r.headline}</span>
            <button disabled={running} onClick={()=>{const period=slots.find(s=>r.minute>=s.start&&r.minute<s.end); if(period){clearRun();setTime(period.key);setSetupOpen(true);setAnimate(false);go("forensics");}}}>Investigate period</button></div>)}</div> : <p>No encounters yet. Play the day or move the clock forward.</p>}
        </section>
      </>}
      {view==="forensics" && <>
        {run && setupOpen && !running && <section className="panel"><h2>Set up another investigation</h2><p>Changing settings clears the current selection. Saved runs remain in history.</p>{controls}<button onClick={()=>setSetupOpen(false)}>Close settings</button></section>}
        <div className="flow">{["Signal","Investigation","Evidence","Hypothesis","Planning decision"].map((s,i)=><span key={s}><b>{i+1}</b>{s}{i<4&&<Icon name="arrow" size={15}/>}</span>)}</div>
        {!run ? empty : <>
          <div className="panel"><div className="section-line"><div><div className="eyebrow">Run activity</div><h2>{running ? "Investigation running" : pretty(run.status)}</h2></div><span className="status">{running ? connected?"Streaming":"Reconnecting" : run.request.mode==="live"?"Local model":"Demo policy"}</span></div>
            <div className="event-list">{events.map(e=><div key={e.seq}><i/><small>{String(e.seq).padStart(2,"0")}</small><span>{e.message}</span></div>)}</div>
            {run.error && <p className="warning">{run.error}</p>}
          </div>
          {result && <><div className="section-line"><h2>Agent decisions</h2><button onClick={()=>go("graph")}>View evidence graph <Icon name="arrow" size={15}/></button></div>
            <div className="decision-grid">{result.trace.map((d,i)=><button key={i} className={"decision-card "+(decision===i?"selected":"")} onClick={()=>{setDecision(i);setEvidence(null);requestAnimationFrame(()=>document.getElementById("decision-detail")?.scrollIntoView({behavior:"smooth",block:"center"}));}}>
              <span className="eyebrow">{roleNames[d.role] || pretty(d.role)}</span><strong>{pretty(d.agent)}</strong><span>{pretty(d.action)}</span><small>{d.provider} · {d.evidence_ids.length} citations</small></button>)}</div>
            {chosen && <div className="panel" id="decision-detail"><div className="eyebrow">Selected decision</div><h2>{pretty(chosen.agent)}</h2><p><strong>Decision</strong> · {pretty(chosen.action)}</p><p><strong>Reason</strong> · {chosen.summary}</p><p className="muted">Uncertainty · {chosen.uncertainty}</p>
              <p className="muted">Select a record below to see the evidence this agent cited.</p>
              <div className="chips">{chosen.evidence_ids.map(id=><button key={id} onClick={()=>setEvidence(id)}>{id}</button>)}</div>
              {evidence && <><RecordFields record={result.evidence[evidence] || (evidence==="SIM_BASELINE" ? result.baseline : evidence==="SIM_CHOSEN" ? result.tested[result.selected]?.metrics : evidence==="SIM_EXTREME" ? result.tested[result.selected]?.extreme : {record:evidence})}/>
                {sim?.incidents.some(i=>i.id===evidence) && <button onClick={()=>{setGraphIncident(evidence);go("graph");}}>Trace this incident <Icon name="arrow" size={15}/></button>}
                {sim?.drain_cells.some(c=>c.id===evidence) && <button onClick={()=>{setSelected(evidence);go("city");}}>Locate in city <Icon name="pin" size={15}/></button>}</>}
              <details><summary>Decision metadata</summary><pre>{JSON.stringify(chosen,null,2)}</pre></details></div>}
          </>}
          {!running && !setupOpen && <button onClick={()=>{setSetupOpen(true);window.scrollTo({top:0,behavior:"smooth"});}}>Set up another investigation</button>}
        </>}
      </>}
      {view==="graph" && (!result ? empty : <EvidenceGraph city={city} sim={baselineSim} result={result} initialIncident={graphIncident} onLocate={id=>{setPreview(false);setSelected(id);go("city");}}/>)}
      {view==="engineering" && (!result || !experiment ? empty : <>
        <div className="panel"><div className="eyebrow">{design===result.selected ? "Agent-selected design" : "Alternative design"}</div><h2>{pretty(design || result.selected)}</h2><p>{design===result.selected ? result.recommendation.summary : "Measured alternative under the same scenario."}</p>
          <div className="comparison">{metricRows.map(([label,k,unit])=><div key={k}><small>{label}</small><strong>{result.baseline[k]}{unit} <span>→</span> {experiment.metrics[k]}{unit}</strong><div className="bar"><i style={{width:Math.min(100,experiment.metrics[k]/Math.max(result.baseline[k],experiment.metrics[k],0.001)*100)+"%"}}/></div></div>)}</div>
          <button onClick={()=>{setPreview(true);go("city");}}>View proposed city <Icon name="arrow" size={16}/></button>
        </div>
        <div className="two-col"><section className="panel"><div className="eyebrow">Illustrative capital estimate</div><h2>{money(experiment.cost.total_inr)}</h2>
          {experiment.cost.items.map(item=><div className="cost-item" key={item.item}><div><strong>{item.item}</strong><small>{item.quantity} × {money(item.unit_rate_inr)} · {item.reason}</small></div><b>{money(item.total_inr)}</b></div>)}<p className="muted">{experiment.cost.basis}</p></section>
        <section className="panel"><div className="eyebrow">Independent review</div><h2>{pretty(result.audit.action)}</h2><p>{result.audit.summary}</p><p className="muted">{result.audit.uncertainty}</p><h3>Extreme storm</h3><p>{experiment.extreme.total_delay_min} min total delay · {experiment.extreme.cut_off_residents} cut off</p><p className="muted">{experiment.tradeoffs.residual_risk_note}</p>
          {run?.status==="awaiting_review" && <><label>Planner note<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Optional review note"/></label><div className="actions"><button className="primary" disabled={busy||design!==result.selected||!result.budget_check?.within_budget||result.audit.action!=="accept"||result.recommendation.action!=="recommend"} onClick={()=>action("review",{decision:"approve",note})}><Icon name="check" size={15}/> Approve</button><button disabled={busy} onClick={()=>action("review",{decision:"request_revision",note})}>Request revision</button></div>
          {design!==result.selected && <p className="muted">Approval applies to the agent-selected design. Select it in the alternatives list.</p>}</>}
          {run?.review && <p className="status">{pretty(run.review.decision)} · {run.review.note}</p>}
          {run?.status==="revision_requested" && <button className="primary" disabled={busy} onClick={()=>start(run.request.challenge,run.id)}>Run requested revision</button>}
        </section></div>
        {result.budget_check && <section className="panel"><div className="eyebrow">Deterministic budget check</div><h2>{result.budget_check.within_budget ? "Within budget" : "Over budget"}</h2>
          <p>{money(result.budget_check.estimated_inr)} estimated · {money(result.budget_check.budget_inr)} budget · {money(Math.abs(result.budget_check.remaining_inr))} {result.budget_check.remaining_inr<0 ? "over" : "remaining"}</p>
          <p className="muted">Applies to the agent-selected design. The auditor’s narrative above is a separate model decision.</p></section>}
        <section className="panel"><h2>Tested alternatives</h2>{Object.entries(result.tested).map(([key,x])=><div className="cost-item" key={key}><strong>{pretty(key)}</strong><span>{money(x.cost.total_inr)} · {x.metrics.total_delay_min} min delay</span><button className={design===key?"selected":""} onClick={()=>{setOption(key);setPreview(false);}}>Inspect</button></div>)}</section>
      </>)}
      {view==="challenge" && <>
        <div className="flow">{["Hidden fault","Investigation","Locked prediction","Reveal","Evaluation"].map((s,i)=><span key={s}><b>{i+1}</b>{s}{i<4&&<Icon name="arrow" size={15}/>}</span>)}</div>
        <section className="panel"><div className="eyebrow">Blind road closure</div><h2>Can the team find the affected road?</h2>
          <p>The simulator closes one road. Agents inspect resulting observations. The reveal checks whether the injected road was cited.</p>
          {controls}
          {run?.request.challenge && <div className="challenge-result"><span className="status">{pretty(run.status)}</span>
            {result && (run.challenge_score ? <><h2>{run.challenge_score.injected_road}</h2><p>Locked prediction · {run.challenge_score.prediction || "No road predicted"}</p><p>{run.challenge_score.prediction_match===true?"Prediction matched.":run.challenge_score.prediction_match===false?"Prediction did not match.":"No prediction to compare."} {run.challenge_score.cited?"Injected road was cited.":"Injected road was not cited."}</p><p className="muted">{run.challenge_score.note}</p></> : <>
              <p>Locked prediction · <strong>{result.challenge_prediction?.road_id || "No road predicted"}</strong></p>
              <button className="primary" disabled={busy} onClick={()=>action("reveal")}>Reveal ground truth <Icon name="arrow" size={16}/></button></>)}
            <button onClick={()=>go("forensics")}>Inspect investigation</button></div>}
          <p className="muted">This is a citation check. It does not measure root-cause accuracy.</p>
        </section>
      </>}
      {run && <footer className="workspace-footer"><span>Run {run.id.slice(0,8)} · {pretty(run.status)}</span><button onClick={exportRun}>Export evidence <Icon name="download" size={15}/></button></footer>}
    </main>
  </div>;
}
