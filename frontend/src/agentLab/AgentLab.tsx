import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowRight, Check, CircleAlert, CloudRain, Cpu, Download, Layers3, Map, Network, Play, Radio, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { LabCity } from "./LabCity";
import type { MasterplanData, SimSnapshot, WeatherKey, TimeKey } from "../crash/types";
import "./lab.css";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";
type Mode = "live" | "demo";
type Decision = { agent: string; role: string; action: string; summary: string; evidence_ids: string[]; uncertainty: string; provider: string; model?: string; latency_ms: number; memory_reads?: number };
type Metrics = { incident_count: number; peak_water_depth_m: number; cut_off_residents: number; total_delay_min: number; rerouted_residents: number; clinic_open: boolean };
type Cost = { total_inr: number; basis: string; items: { item: string; quantity: number; unit_rate_inr: number; total_inr: number; reason: string }[] };
type Experiment = { metrics: Metrics; extreme: Metrics; cost: Cost; tradeoffs: { capex_tier: string; residual_risk_note: string } };
type Result = { trace: Decision[]; evidence: Record<string, Record<string, unknown>>; reports: Decision[]; selected: string; tested: Record<string, Experiment>; baseline: Metrics; audit: Decision; recommendation: Decision; metrics: { model_calls: number; decisions: number; reports: number } };
type Run = { id: string; status: string; error?: string; request: { weather: WeatherKey; time_of_day: TimeKey; mode: Mode; challenge: boolean; seed: number }; events: { seq: number; kind: string; message: string; data: Record<string, unknown> }[]; result: Result | null; challenge_score?: { injected_road: string; cited: boolean; note: string }; review?: { decision: string; note: string } };
type Runtime = { reachable: boolean; installed: boolean; model: string };
type Tab = "city" | "investigation" | "engineering" | "evidence";
const tabs: [Tab, string][] = [["city", "Living city"], ["investigation", "Investigation"], ["engineering", "Engineering"], ["evidence", "Evidence"]];
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    if (res.status === 404 && path.startsWith("/agent-lab")) throw new Error("Agent Studio routes are unavailable. Restart the FastAPI backend with the updated code.");
    throw new Error((await res.json().catch(() => ({}))).detail || "Request failed (" + res.status + ")");
  }
  return res.json();
}

export function AgentLab({ onLegacy }: { onLegacy: () => void }) {
  const [tab, setTab] = useState<Tab>("city");
  const [city, setCity] = useState<MasterplanData | null>(null);
  const [sim, setSim] = useState<SimSnapshot | null>(null);
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const [mode, setMode] = useState<Mode>("live");
  const [weather, setWeather] = useState<WeatherKey>("monsoon");
  const [time, setTime] = useState<TimeKey>("evening");
  const [challenge, setChallenge] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<Decision | null>(null);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [loadedScene, setLoadedScene] = useState("");
  const running = !!run && ["queued", "running"].includes(run.status);
  const result = run?.result;
  const experiment = result ? result.tested[result.selected] : null;

  const checkRuntime = useCallback(() => {
    api<Runtime>("/agent-lab/status").then(setRuntime).catch(() => setRuntime(null));
  }, []);
  useEffect(() => {
    api<MasterplanData>("/masterplan").then(setCity).catch(e => setError(e.message));
    checkRuntime();
    const id = localStorage.getItem("living-agent-run");
    if (id) api<Run>("/agent-lab/runs/" + id).then(r => {
      setRun(r); setWeather(r.request.weather); setTime(r.request.time_of_day);
      setMode(r.request.mode); setChallenge(r.request.challenge);
    }).catch(() => localStorage.removeItem("living-agent-run"));
  }, [checkRuntime]);
  useEffect(() => {
    if (!running || !run) return;
    const id = run.id;
    const timer = window.setInterval(() => {
      api<Run>("/agent-lab/runs/" + id).then(setRun).catch(e => setError(e.message));
    }, 1500);
    return () => window.clearInterval(timer);
  }, [running, run?.id]);
  useEffect(() => {
    let active = true;
    const key = run ? run.id + ":" + run.status + ":" + preview : weather + ":" + time;
    const promise = run && !["queued", "running"].includes(run.status)
      ? api<SimSnapshot>("/agent-lab/runs/" + run.id + "/scene?design=" + (preview && result ? "proposed" : "baseline"))
      : api<SimSnapshot>("/masterplan/simulate", { weather, time_of_day: time });
    promise.then(s => { if (active) { setSim(s); setLoadedScene(key); } }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [run?.id, run?.status, preview, weather, time]);
  async function start() {
    setBusy(true); setError(""); setFocus(null); setPreview(false); setSelected(null);
    try {
      const r = await api<Run>("/agent-lab/runs", { mode, weather, time_of_day: time, challenge, seed: Math.floor(Math.random() * 2147483647) });
      setRun(r); localStorage.setItem("living-agent-run", r.id); setTab("investigation");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function resetScenario() {
    setRun(null); setPreview(false); setFocus(null); setError("");
    localStorage.removeItem("living-agent-run");
  }
  async function revise() {
    if (!run) return;
    setBusy(true); setError(""); setPreview(false); setFocus(null);
    try {
      const next = await api<Run>("/agent-lab/runs", { ...run.request, revision_of: run.id });
      setRun(next); localStorage.setItem("living-agent-run", next.id); setTab("investigation");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function action(path: string, body: unknown = {}) {
    if (!run) return;
    setBusy(true); setError("");
    try { setRun(await api<Run>("/agent-lab/runs/" + run.id + "/" + path, body)); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function exportProof() {
    if (!run) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "living-city-" + run.id + ".json"; a.click(); URL.revokeObjectURL(url);
  }
  const metrics = preview && experiment ? experiment.metrics : sim?.metrics;
  const selectedObject = selected ? sim?.residents.find(x => x.id === selected) || sim?.roads.find(x => x.id === selected) || sim?.drain_cells.find(x => x.id === selected) || city?.buildings.find(x => x.id === selected) : null;
  const evidence = focus && result ? focus.evidence_ids.map(id => [id, result.evidence[id]] as const) : [];
  return <div className="lab">
    <header className="lab-header">
      <div className="brand"><div className="brand-mark"><Layers3 size={24}/></div><div><strong>LIVING CITY</strong><small>Urban intelligence studio</small></div></div>
      <div className="header-right"><span className="pill"><span className={"dot " + (runtime?.installed ? "ok" : "warn")}/>{runtime?.installed ? runtime.model : "Local model offline"}</span><button onClick={checkRuntime}>Refresh runtime</button><button onClick={onLegacy}>Other city views</button></div>
    </header>
    <nav className="lab-nav">{tabs.map(([id, label], i) => <button key={id} className={tab === id ? "active" : ""} onClick={() => { setTab(id); setFocus(null); }}><span>0{i+1}</span>{label}</button>)}</nav>
    <div className="lab-body">
      <aside className="lab-side">
        <div className="eyebrow">Experiment controls</div>
        <h2>City scenario</h2>
        <p className="muted">Behala · Masterplan A</p>
        <label>Weather<select value={weather} disabled={running} onChange={e => { resetScenario(); setWeather(e.target.value as WeatherKey); }}>
          <option value="clear">Clear</option><option value="light_rain">Light rain</option><option value="monsoon">Monsoon</option><option value="extreme_storm">Extreme storm</option>
        </select></label>
        <label>Time of day<select value={time} disabled={running} onChange={e => { resetScenario(); setTime(e.target.value as TimeKey); }}>
          {["morning", "midday", "evening", "night"].map(t => <option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}
        </select></label>
        <label>Decision engine<select value={mode} disabled={running} onChange={e => { resetScenario(); setMode(e.target.value as Mode); }}>
          <option value="live">Local LLM · Ollama</option><option value="demo">Deterministic demo</option>
        </select></label>
        <label className="check"><input type="checkbox" checked={challenge} disabled={running} onChange={e => { resetScenario(); setChallenge(e.target.checked); }}/> Blind road closure challenge</label>
        <button className="primary" disabled={running || busy} onClick={start}><Play size={16}/>{running ? "Investigation running" : "Run investigation"}</button>
        {mode === "live" && !runtime?.installed && <div className="notice">Ollama and its configured model are required for live decisions. Demo mode uses fixed rules.</div>}
        {error && <div className="notice error"><CircleAlert size={16}/>{error}</div>}
        <div className="side-divider"/>
        <div className="eyebrow">Run record</div>
        <div className="record"><Radio size={16}/><span>{run ? run.status.replaceAll("_", " ") : "No run started"}</span></div>
        {run && <small className="muted">{run.id.slice(0, 8)} · {run.request.mode === "live" ? "Live model" : "Demo policy"}</small>}
        {run?.error && <div className="notice error">{run.error}</div>}
      </aside>
      <main className="lab-main">
        {tab === "city" && <>
          <div className="section-head"><div><div className="eyebrow">Digital twin / 01</div><h1>Living city</h1><p className="muted">Explore the masterplan, modeled water and resident routes.</p></div>
            {result && <button onClick={() => setPreview(!preview)}><Layers3 size={15}/>{preview ? "Show baseline" : "Preview proposal"}</button>}</div>
          <div className="city-frame">
            {city ? <LabCity city={city} sim={sim} selected={selected} onSelect={setSelected}/> : <div className="loading">Loading city geometry…</div>}
            <div className="scene-label"><Map size={14}/> Behala · {preview ? "Proposed design" : "Baseline"}</div>
            <div className="scene-help">Drag to orbit · Scroll to zoom</div>
          </div>
          <div className="legend"><span><i className="water"/>Water</span><span><i className="route"/>Resident routes</span><span><i className="blocked"/>Blocked roads</span>{selected && <button onClick={() => setSelected(null)}>Selected {selected} ×</button>}</div>
          {selectedObject && <div className="panel"><h3><Radio size={18}/> Inspect {selected}</h3><pre className="inspect-data">{JSON.stringify(selectedObject, null, 2)}</pre></div>}
          <div className="metric-grid">
            {[["Incidents", metrics?.incident_count], ["Peak depth", metrics ? metrics.peak_water_depth_m + " m" : undefined], ["Trip delay", metrics ? metrics.total_delay_min + " min" : undefined], ["Cut off", metrics?.cut_off_residents]].map(([k,v]) => <div className="metric" key={k}><small>{k}</small><strong>{v ?? "—"}</strong></div>)}
          </div>
          <div className="panel"><h3><Map size={18}/> Scene provenance</h3><p className="muted">Geometry comes from the bundled masterplan. Water and routes are computed by the conceptual drainage and network simulator. Resident markers illustrate computed paths.</p></div>
        </>}
        {tab === "investigation" && <>
          <div className="section-head"><div><div className="eyebrow">Agent coordination / 02</div><h1>Investigation centre</h1><p className="muted">Follow the decisions from resident observations to the planning gate.</p></div></div>
          {!run && <div className="empty"><Workflow size={30}/><h3>Start an investigation</h3><p>Choose a scenario and decision engine, then run the workflow.</p><button className="primary" onClick={start} disabled={busy}>Run investigation <ArrowRight size={16}/></button></div>}
          {run && <div className="panel"><h3><Activity size={18}/> Execution stream <span className="tag">{run.status.replaceAll("_", " ")}</span></h3>
            <div className="timeline">{run.events.map(ev => <div className="event" key={ev.seq}><i className={ev.kind === "agent_decision" ? "done" : ""}/><div><small>STEP {String(ev.seq).padStart(2,"0")} · {ev.kind.replaceAll("_"," ")}</small><strong>{ev.message}</strong></div></div>)}</div></div>}
          {result && <div className="panel"><h3><Network size={18}/> Agent decisions</h3><div className="decision-grid">{result.trace.map((d,i) => <button className={"decision " + (focus?.agent === d.agent ? "chosen" : "")} key={i} onClick={() => setFocus(d)}>
            <small>{d.role} · {d.provider}</small><strong>{d.agent.replaceAll("_"," ")}</strong><span>{d.summary}</span><em>{d.action} · {d.latency_ms} ms · {d.memory_reads || 0} memory reads</em>
          </button>)}</div></div>}
          {focus && <div className="panel"><h3><Radio size={18}/> {focus.agent} evidence</h3><p>{focus.summary}</p><p className="muted">Uncertainty · {focus.uncertainty}</p>
            {evidence.map(([id,data]) => <div className="evidence-row" key={id}><b>{id}</b><pre>{data ? JSON.stringify(data,null,2) : "Experiment result in Engineering"}</pre></div>)}</div>}
        </>}
        {tab === "engineering" && <>
          <div className="section-head"><div><div className="eyebrow">Design experiments / 03</div><h1>Engineering studio</h1><p className="muted">Compare tested interventions under the same scenario.</p></div></div>
          {!result || !experiment ? <div className="empty"><Layers3 size={30}/><h3>No completed experiment</h3><button onClick={() => setTab("investigation")}>Open investigation <ArrowRight size={16}/></button></div> : <>
            <div className="panel"><h3><Sparkles size={18}/> Selected package <span className="tag">{result.selected.replaceAll("_"," ")}</span></h3>
              <p>{result.trace.find(d => d.role === "engineer")?.summary}</p>
              <button onClick={() => { setPreview(true); setTab("city"); }}>Preview in 3D <ArrowRight size={15}/></button>
              <div className="metric-grid compare">{([["Incidents","incident_count"],["Peak depth","peak_water_depth_m"],["Trip delay","total_delay_min"],["Cut off","cut_off_residents"]] as const).map(([label,k]) => <div className="metric" key={k}><small>{label} · baseline → design</small><strong>{result.baseline[k]} → {experiment.metrics[k]}</strong></div>)}</div>
              <p className="muted">Extreme storm residual · {experiment.extreme.total_delay_min} min delay, {experiment.extreme.cut_off_residents} cut off. {experiment.tradeoffs.residual_risk_note}</p>
            </div>
            <div className="panel"><h3>Illustrative capital estimate · {money(experiment.cost.total_inr)}</h3>
              {experiment.cost.items.map(item => <div className="cost-row" key={item.item}><div><b>{item.item}</b><small>{item.reason} · {item.quantity} × {money(item.unit_rate_inr)}</small></div><strong>{money(item.total_inr)}</strong></div>)}
              <p className="muted">{experiment.cost.basis}</p>
            </div>
            <div className="panel"><h3><ShieldCheck size={18}/> Independent audit</h3><p>{result.audit.summary}</p><p className="muted">{result.audit.uncertainty}</p><b>Planner · {result.recommendation.action}</b><p>{result.recommendation.summary}</p>
              {run?.status === "awaiting_review" && <><label>Review note<input value={note} onChange={e => setNote(e.target.value)} placeholder="Optional planner note"/></label><div className="actions">
                <button className="primary" disabled={busy || result.audit.action !== "accept" || result.recommendation.action !== "recommend"} onClick={() => action("review", { decision: "approve", note })}><Check size={16}/> Approve</button>
                <button disabled={busy} onClick={() => action("review", { decision: "request_revision", note })}>Request revision</button></div></>}
              {run?.review && <span className="tag">{run.review.decision.replaceAll("_"," ")}</span>}
              {run?.status === "revision_requested" && <button disabled={busy} onClick={revise}>Run revision <ArrowRight size={15}/></button>}
            </div>
          </>}
        </>}
        {tab === "evidence" && <>
          <div className="section-head"><div><div className="eyebrow">Results / 04</div><h1>Evidence ledger</h1><p className="muted">Export the recorded decisions, observations and measured experiments.</p></div><button disabled={!run} onClick={exportProof}><Download size={16}/> Export JSON</button></div>
          {result ? <><div className="metric-grid"><div className="metric"><small>Model calls</small><strong>{result.metrics.model_calls}</strong></div><div className="metric"><small>Decisions</small><strong>{result.metrics.decisions}</strong></div><div className="metric"><small>Resident reports</small><strong>{result.metrics.reports}</strong></div></div>
            <div className="panel"><h3><Cpu size={18}/> Decision provenance</h3><p className="muted">{run?.request.mode === "live" ? "Decisions were returned by the configured Ollama model." : "This run used deterministic demo policies. No model inference occurred."}</p>
              {result.trace.map((d,i) => <div className="cost-row" key={i}><div><b>{d.agent}</b><small>{d.provider} {d.model || ""} · {d.latency_ms} ms</small></div><span className="tag">{d.action}</span></div>)}
            </div>
            {run?.request.challenge && <div className="panel"><h3><ShieldCheck size={18}/> Blind challenge</h3>
              {run.challenge_score ? <p>Injected road {run.challenge_score.injected_road} · {run.challenge_score.cited ? "Cited" : "Not cited"}. {run.challenge_score.note}</p> : <button disabled={busy} onClick={() => action("reveal")}>Reveal challenge score</button>}
            </div>}</> : <div className="empty"><CloudRain size={30}/><h3>Evidence appears after a run</h3></div>}
        </>}
      </main>
    </div>
    <footer className="lab-footer"><span>Conceptual urban simulation</span><span>{loadedScene ? "Scene connected" : "Connecting scene"} · {runtime?.reachable ? "Ollama reachable" : "Ollama unavailable"}</span></footer>
  </div>;
}

