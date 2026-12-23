import { useEffect, useMemo, useState } from "react";
import { CityScene } from "../city/CityScene";
import type { MasterplanData, MPIncident, SimSnapshot } from "../city/types";
import { money, pretty, type Decision, type Mode, type Run, type RunEvent, type Runtime, type Time, type Weather } from "./api";

const titles: Record<string,string> = {
  resident:"What the resident experienced", mobility:"Can people still reach their destination?",
  environment:"What is happening on the street?", equity:"Who faces the greatest difficulty?",
  parent:"Which problem should be fixed first?", engineer:"What could the city change?",
  auditor:"Does the proposed fix hold up?", planner:"What should the planner do?"
};
const actions: Record<string,string> = {
  report:"File a report", monitor:"Keep watching", defer:"Wait for more evidence", investigate:"Investigate",
  access:"Prioritize access", drainage:"Prioritize drainage", equity:"Prioritize vulnerable residents",
  accept:"Accept the proposal", revise:"Request changes", recommend:"Recommend the plan",
  reject:"Reject the proposal", custom:"Propose a custom design"
};
const actionText = (s:string) => actions[s] || pretty(s);
function issueTitle(i:MPIncident) {
  if (i.type.includes("AMBULANCE") || i.type.includes("EMERGENCY")) return "An emergency vehicle cannot use its usual route";
  if (i.type.includes("CLINIC")) return "The local clinic is closed for this journey";
  if (i.type.includes("WIDTH")) return "The street is too narrow for an ambulance";
  return "A resident’s usual route is disrupted";
}
function describe(i:MPIncident) {
  if (i.type.includes("CLINIC")) return `${i.resident_name}, a ${i.resident_role.toLowerCase()}, needs an alternative when the local clinic is closed.`;
  if (i.water_depth_m > 0) return `${i.resident_name}, a ${i.resident_role.toLowerCase()}, encounters ${Math.round(i.water_depth_m*1000)} mm of water on the usual route. ${i.delay_min ? `The simulated trip adds ${i.delay_min} minutes.` : "The route needs to be checked."}`;
  return `${i.resident_name}, a ${i.resident_role.toLowerCase()}, encounters a route restriction. ${i.delay_min ? `The simulated trip adds ${i.delay_min} minutes.` : ""}`;
}
type Props = {
  city:MasterplanData|null; baseline:SimSnapshot|null; proposed:SimSnapshot|null; run:Run|null;
  events:RunEvent[]; running:boolean; busy:boolean; runtime:Runtime|null; weather:Weather; time:Time; mode:Mode;
  onWeather:(v:Weather)=>void; onTime:(v:Time)=>void; onMode:(v:Mode)=>void;
  onStart:()=>void; onReset:()=>void; onPreview:(v:boolean)=>void; preview:boolean; onReview:(decision:string)=>void;
};
export function GuidedStory(p:Props) {
  const [incidentId,setIncidentId]=useState("");
  const [step,setStep]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [beforeRain,setBeforeRain]=useState(false);
  const result=p.run?.result;
  const incidents=useMemo(()=>[...(p.baseline?.incidents || [])].sort((a,b)=>{
    const rank={CRITICAL:0,HIGH:1,MEDIUM:2};
    return rank[a.severity]-rank[b.severity] || b.delay_min-a.delay_min;
  }),[p.baseline]);
  const covered=incidents.filter(i=>result?.trace.some(d=>d.role==="resident" && d.agent===i.resident_id));
  const choices=result && covered.length ? covered : incidents;
  const incident=choices.find(i=>i.id===incidentId) || choices[0];
  const stages=useMemo(()=>{
    if (!result) return [] as Decision[];
    return result.trace.filter(d=>d.role!=="resident" && !d.agent.endsWith("_tool"));
  },[result]);
  const residentDecision=result?.trace.find(d=>d.role==="resident" && d.agent===incident?.resident_id);
  const sequence=useMemo(()=>[...(residentDecision?[residentDecision]:[]),...stages],[residentDecision,stages]);
  const total=1+sequence.length+1;
  const decision=step>0 && step<=sequence.length ? sequence[step-1] : undefined;
  const end=!!result && step===total-1;
  const liveDecision=p.events.filter(e=>e.kind==="agent_decision").at(-1)?.data as Decision|undefined;
  const displayedDecision=p.running ? liveDecision : decision;
  const selectedIncident=displayedDecision?.evidence_ids?.map(id=>incidents.find(i=>i.id===id)).find(Boolean) || incident;
  const experiment=result?.tested[result.selected];
  useEffect(()=>{setStep(0);setPlaying(false);setBeforeRain(false);},[p.run?.id,incident?.id]);
  useEffect(()=>{
    if (!playing || !result) return;
    const timer=window.setTimeout(()=>{p.onPreview(false);setStep(s=>Math.min(s+1,total-1));},6500);
    if (step>=total-1) {window.clearTimeout(timer);setPlaying(false);}
    return ()=>window.clearTimeout(timer);
  },[playing,step,total,result,p.onPreview]);
  function move(n:number) {setPlaying(false);p.onPreview(false);setStep(Math.max(0,Math.min(total-1,n)));}
  const scene=p.preview ? p.proposed : p.baseline;
  const focus=p.preview && p.proposed ? null : selectedIncident?.id || null;
  const latest=p.events.filter(e=>["agent_start","agent_decision","simulation","experiment"].includes(e.kind)).at(-1);
  return <div className="story-shell">
    <div className="story-intro">
      <div><div className="story-kicker"><span/> CIVORA · CITY PLANNING WALKTHROUGH</div>
        <h1>Follow a problem through the city</h1>
        <p>See a resident’s journey, investigate the disruption and compare the proposed fix.</p></div>
      <div className="story-place"><span>●</span> Behala, Kolkata <small>Simulated neighborhood</small></div>
    </div>
    <div className="story-workspace">
      <section className="story-map">
        <div className="story-map-head"><div><strong>Neighborhood map</strong><small>{p.preview?"Proposed design":"Current city"} · {pretty(p.time)}</small></div>
          {result && <button onClick={()=>p.onPreview(!p.preview)}>{p.preview?"Show current city":"Show proposed design"}</button>}</div>
        <div className="story-map-canvas">{p.city && scene ? <CityScene city={p.city} sim={scene} selected={focus} onSelect={()=>{}} animate={false} minute={beforeRain ? 0 : scene.eval_minute} reset={0}/> : <div className="scene-loading">Loading neighborhood…</div>}</div>
        <div className="story-map-key"><span><i className="blocked"/> Usual route affected</span><span><i className="detour"/> Available detour</span><small>Drag to rotate · Scroll to zoom</small></div>
        {!!selectedIncident?.water_depth_m && !p.preview && <div className="story-weather-toggle" aria-label="Street conditions">
          <span>Street conditions</span><button className={beforeRain?"active":""} onClick={()=>setBeforeRain(true)}>Before rain</button>
          <button className={!beforeRain?"active":""} onClick={()=>setBeforeRain(false)}>During rain</button></div>}
      </section>
      <aside className="story-panel" aria-live="polite">
        <div className="story-kicker">{p.running?"Live investigation":end?"Planning decision":decision?"Investigation · "+step:"Start here · 1"}</div>
        {end && experiment && result ? <>
          <h2>What changes with the proposed plan?</h2><p>{result.recommendation.summary}</p>
          <div className="story-metrics"><div><small>Total extra travel</small><strong>{result.baseline.total_delay_min} → {experiment.metrics.total_delay_min} min</strong></div>
          <div><small>Residents cut off</small><strong>{result.baseline.cut_off_residents} → {experiment.metrics.cut_off_residents}</strong></div>
          <div><small>Estimated cost</small><strong>{money(experiment.cost.total_inr)}</strong></div></div>
          <p className="story-note">These totals cover the whole neighborhood under the same simulated conditions. {experiment.tradeoffs.residual_risk_note}</p>
          <button onClick={()=>p.onPreview(!p.preview)}>{p.preview?"Compare current city":"View proposed city"}</button>
          {p.run?.status==="awaiting_review" && <div className="story-review">
            <button disabled={p.busy || !result.budget_check?.within_budget || result.audit.action!=="accept" || result.recommendation.action!=="recommend"} onClick={()=>p.onReview("approve")}>Approve plan</button>
            <button disabled={p.busy} onClick={()=>p.onReview("request_revision")}>Request revision</button></div>}
        </> : displayedDecision ? <>
          <h2>{titles[displayedDecision.role] || "What did the specialist conclude?"}</h2>
          <div className="story-decision"><small>{displayedDecision.role==="resident"?"Resident’s choice":"Recorded decision"}</small><strong>{actionText(displayedDecision.action)}</strong></div>
          <p>{displayedDecision.summary}</p>
          {displayedDecision.uncertainty && <p className="story-note">What remains uncertain · {displayedDecision.uncertainty}</p>}
          <details className="story-proof"><summary>See supporting records</summary><p>Source: {displayedDecision.provider}. Records cited by this decision.</p>
            {displayedDecision.evidence_ids.map(id=><div key={id}><b>{incidents.find(i=>i.id===id)?issueTitle(incidents.find(i=>i.id===id)!):"Simulation record"}</b><small>{id}</small>
              {result?.evidence[id] && <pre>{JSON.stringify(result.evidence[id],null,2)}</pre>}</div>)}</details>
        </> : <>
          <h2>{incident?issueTitle(incident):"No disruption in this scenario"}</h2>
          <p>{incident?describe(incident):"Try a different weather condition or time of day to explore another scenario."}</p>
          {incident && <div className="story-person"><span>{incident.resident_name.split(" ").map(w=>w[0]).join("")}</span><div><strong>{incident.resident_name}</strong><small>{incident.resident_role}</small></div></div>}
          {choices.length>1 && <label className="story-select">Choose another incident<select value={incident?.id || ""} onChange={e=>{setIncidentId(e.target.value);setStep(0);}}>
            {choices.map(i=><option key={i.id} value={i.id}>{i.resident_name} · {issueTitle(i)}</option>)}</select></label>}
        </>}
        {p.running && <div className="story-progress"><span className="live-dot"/> Investigation running
          {liveDecision && <strong>{titles[liveDecision.role] || "Specialist decision"} · {actionText(liveDecision.action)}</strong>}
          <small>{latest?.kind==="simulation"?"Checking the road network":"Waiting for the next specialist decision"}</small></div>}
        {p.run?.error && <div className="story-note" role="alert">The investigation stopped. {p.run.error} <button onClick={p.onReset}>Reset scenario</button></div>}
        {!result && !p.running && <div className="story-setup">
          <label>Weather<select value={p.weather} onChange={e=>p.onWeather(e.target.value as Weather)}>{["clear","light_rain","monsoon","extreme_storm"].map(v=><option key={v} value={v}>{pretty(v)}</option>)}</select></label>
          <label>Time of day<select value={p.time} onChange={e=>p.onTime(e.target.value as Time)}>{["morning","midday","evening","night"].map(v=><option key={v} value={v}>{pretty(v)}</option>)}</select></label>
          <label>Decision mode<select value={p.mode} onChange={e=>p.onMode(e.target.value as Mode)}><option value="live">Local AI model</option><option value="demo">Fixed rules demo</option></select></label>
          {p.mode==="live" && !p.runtime?.installed && <small className="story-note">Local model unavailable. Start Ollama or choose the fixed-rules demo.</small>}
          <button className="story-primary" disabled={p.busy || !p.baseline} onClick={p.onStart}>Investigate this scenario →</button>
        </div>}
        {result && <div className="story-actions">
          <button disabled={step===0} onClick={()=>move(step-1)}>← Back</button>
          {step<total-1 && <button className="story-primary" onClick={()=>move(step+1)}>Next step →</button>}
          <button onClick={()=>{if(playing)setPlaying(false);else {if(step>=total-1)setStep(0);setPlaying(true);}}}>{playing?"Pause walkthrough":"Auto play"}</button>
        </div>}
        {result && <button className="story-reset" onClick={()=>{setPlaying(false);p.onPreview(false);p.onReset();}}>Start a new scenario</button>}
      </aside>
    </div>
    {result && <div className="story-steps" aria-label="Walkthrough steps">
      {["Street incident",...sequence.map(d=>d.role==="resident"?"Resident report":({mobility:"Travel",environment:"Street conditions",equity:"Accessibility",parent:"Priorities",engineer:"Design",auditor:"Review",planner:"Recommendation"}[d.role] || pretty(d.role))),"Compare results"].map((label,i)=>
        <button key={i} className={step===i?"active":""} aria-current={step===i?"step":undefined} onClick={()=>move(i)}><span>{i+1}</span>{label}</button>)}
    </div>}
    <div className="story-foot">Scenario results are simulated. Model decisions and fixed-rule decisions are labelled in supporting records.</div>
  </div>;
}
