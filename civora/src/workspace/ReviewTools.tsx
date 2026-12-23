import { useEffect, useMemo, useState } from "react";
import { clockLabel } from "../city/dailyLife";
import type { Issue, PlannerSession } from "../city/plannerTypes";
import { api, pretty } from "./api";
import "./reviewTools.css";

type Survey = {scope:string;cell?:string;baseline_mm?:number;note:string;
  checks:{hypothesis:string;depth_mm:number;reduction_mm:number}[]};
type Trial = {id:string;count:number;correct:number;true_positives:number;false_positives:number;missed:number;
  precision:number|null;recall:number|null;scope:string;cases:{case:number;mode:string;observed_depth_mm:number;
  observed_width_m:number;observed_closed:boolean;prediction:string|null;truth:string|null;correct:boolean;summary?:string;
  raw_prediction?:string|null;guard_corrected?:boolean}[];corrected?:number;raw_correct?:number};
type ModelTrial = {id:string;status:"running"|"complete"|"failed";completed:number;count:number;result?:Trial;error?:string};
const percent=(v:number|null)=>v===null?"—":Math.round(v*100)+"%";
const timeLabel=(minute:number)=>clockLabel(minute)+":"+String(Math.floor((minute%1)*60)).padStart(2,"0");
const routeLength=(path:[number,number][])=>Math.round(path.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-path[i][0],p[1]-path[i][1]),0));

export function RootSurvey({sessionId,issue,minute}:{sessionId:string;issue:Issue;minute:number}){
  const [data,setData]=useState<Survey|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  useEffect(()=>{setData(null);setError("");},[issue.id,sessionId]);
  async function load(){
    setBusy(true);setError("");
    try{setData(await api<Survey>(`/planning/sessions/${sessionId}/root-survey?issue_id=${issue.id}&minute=${minute}`));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="review-inset">
    <h3>Possible causes</h3><p>Compare changes to the modeled conditions one at a time.</p>
    {!data && <button disabled={busy} onClick={()=>void load()}>{busy?"Checking conditions…":"Run cause survey"}</button>}
    {error && <p role="alert">{error}</p>}
    {data && <><strong>{data.cell && `${data.cell} · ${data.baseline_mm} mm baseline`}</strong>
      {data.checks.map(c=><div className="survey-row" key={c.hypothesis}><span>{c.hypothesis}</span>
        <b>{c.depth_mm} mm</b><small>{c.reduction_mm>=0?"Reduction":"Increase"} · {Math.abs(c.reduction_mm)} mm</small></div>)}
      <p className="review-note">{data.note}</p></>}
  </section>;
}

type Tool = "log"|"blind";
export function ReviewTools({tool,onClose,session,minute,onIssue,modelAvailable}:{tool:Tool;onClose:()=>void;session:PlannerSession;
  modelAvailable:boolean;
  minute:number;onIssue:(id:string,observationId?:string)=>void}){
  const [person,setPerson]=useState("all"),[incident,setIncident]=useState("all");
  const [trial,setTrial]=useState<Trial|null>(null),[caseIndex,setCaseIndex]=useState(0);
  const [modelTrial,setModelTrial]=useState<ModelTrial|null>(null),[guardTrial,setGuardTrial]=useState<ModelTrial|null>(null);
  const [engine,setEngine]=useState<"rules"|"model"|"guarded">("rules");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  useEffect(()=>{if(tool==="blind"){
    api<Trial|null>(`/planning/sessions/${session.id}/blind-test`).then(setTrial).catch(e=>setError(e.message));
    api<ModelTrial|null>(`/planning/sessions/${session.id}/model-blind-test`).then(setModelTrial).catch(e=>setError(e.message));
    api<ModelTrial|null>(`/planning/sessions/${session.id}/model-blind-test?guarded=true`).then(setGuardTrial).catch(e=>setError(e.message));
  }},[tool,session.id]);
  useEffect(()=>{
    if(modelTrial?.status!=="running")return;
    const timer=window.setInterval(()=>api<ModelTrial|null>(`/planning/sessions/${session.id}/model-blind-test`)
      .then(setModelTrial).catch(e=>setError(e.message)),3000);
    return()=>window.clearInterval(timer);
  },[modelTrial?.status,session.id]);
  useEffect(()=>{
    if(guardTrial?.status!=="running")return;
    const timer=window.setInterval(()=>api<ModelTrial|null>(`/planning/sessions/${session.id}/model-blind-test?guarded=true`)
      .then(setGuardTrial).catch(e=>setError(e.message)),3000);
    return()=>window.clearInterval(timer);
  },[guardTrial?.status,session.id]);
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler);},[onClose]);
  const names=Object.fromEntries(session.residents.map(r=>[r.id,r.name]));
  const entries=useMemo(()=>{
    const rows:{key:string;minute:number;person:string;title:string;detail:string;issue?:string;observation?:string}[]=[];
    for(const leg of session.legs){
      const encounter=session.observations.find(o=>o.id===leg.observation_id);
      const resident=session.residents.find(r=>r.id===leg.resident_id);
      const link=encounter && encounter.minute<=minute ? {issue:encounter.issue_id,observation:encounter.id} : {};
      if(leg.start<=minute)rows.push({key:leg.resident_id+leg.start+"start",minute:leg.start,person:leg.resident_id,
        title:"Started a journey",detail:`Travelling to ${leg.destination} · ${routeLength(leg.path)} m planned. ${resident?.decision_priority || ""}. ${leg.decision_basis || ""}`,...link});
      if(leg.arrival<=minute)rows.push({key:leg.resident_id+leg.start+"end",minute:leg.arrival,person:leg.resident_id,
        title:leg.stopped?"Journey stopped":"Reached destination",detail:leg.destination,...link});
    }
    for(const o of session.observations)if(o.minute<=minute)rows.push({key:o.id,minute:o.minute,person:o.resident_id,
      title:o.title,detail:`${o.location} · ${o.impact}. Usual route ${routeLength(o.usual_route)} m, calculated route ${routeLength(o.route)} m. ${o.detection?.rule || ""}.`,issue:o.issue_id,observation:o.id});
    return rows.sort((a,b)=>b.minute-a.minute);
  },[session.legs,session.observations,session.residents,minute]);
  const visible=entries.filter(e=>(person==="all"||e.person===person)&&(incident==="all"||e.issue===incident));
  async function run(){
    setBusy(true);setError("");
    try{
      if(engine==="model")setModelTrial(await api<ModelTrial>(`/planning/sessions/${session.id}/model-blind-test`,{}));
      else if(engine==="guarded")setGuardTrial(await api<ModelTrial>(`/planning/sessions/${session.id}/model-blind-test?guarded=true`,{}));
      else setTrial(await api<Trial>(`/planning/sessions/${session.id}/blind-test`,{}));
      setCaseIndex(0);
    }
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const selectedTrial=engine==="guarded"?guardTrial:modelTrial;
  const result=engine==="rules"?trial:selectedTrial?.result;
  const c=result?.cases[caseIndex];
  return <div className="review-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section className="review-dialog" role="dialog" aria-modal="true" aria-label={tool==="log"?"Resident activity log":"Blind observer test"}>
      <header><div><small>CIVORA · Evidence desk</small><h2>{tool==="log"?"Resident activity log":"Blind observer test"}</h2></div>
        <button autoFocus onClick={onClose} aria-label="Close evidence desk">Close ✕</button></header>
      {error && <p role="alert">{error}</p>}
      {tool==="log" ? <>
        <p>Recorded journeys and encounters up to {clockLabel(minute)}. New entries appear as the city clock advances.</p>
        <div className="review-filters"><label>Resident<select value={person} onChange={e=>setPerson(e.target.value)}>
          <option value="all">Everyone</option>{session.residents.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label>Incident<select value={incident} onChange={e=>setIncident(e.target.value)}>
            <option value="all">All activity</option>{session.issues.map(i=><option key={i.id} value={i.id}>{i.title} · {i.location}</option>)}</select></label></div>
        <div className="review-entries">{visible.length?visible.map(e=><article key={e.key}><small>{timeLabel(e.minute)} · {names[e.person]}</small>
          <strong>{e.title}</strong><p>{e.detail}</p>{e.issue && <button onClick={()=>{onIssue(e.issue!,e.observation);onClose();}}>Inspect incident →</button>}</article>):<p>No matching activity yet.</p>}</div>
      </> : <>
        <p>See whether the observer correctly identifies access problems in newly generated street cases.</p>
        <ol className="blind-steps">
          <li><strong>Measure</strong><span>Each case has water depth, road width and closure status. Measurements include noise.</span></li>
          <li><strong>Predict</strong><span>The evaluator chooses the most important access problem without seeing the reference label.</span></li>
          <li><strong>Reveal</strong><span>Compare the prediction with the hidden simulated condition. Step through every case below.</span></li>
        </ol>
        <label className="review-filters">Evaluator<select value={engine} onChange={e=>{setEngine(e.target.value as "rules"|"model"|"guarded");setCaseIndex(0);}}>
          <option value="rules">Route observer · 48 cases</option><option value="model">Local AI · 6 cases</option>
          <option value="guarded">Local AI with rule checks · 6 cases</option></select></label>
        <p className="review-note">{engine==="rules"?"Tests the deterministic route observer, without calling an AI model.":engine==="guarded"?
          "The model makes a prediction, then explicit access rules can correct it. This can take several minutes.":
          "Runs the local model without correction. This can take several minutes."} Synthetic results do not establish real-world accuracy.</p>
        {engine!=="rules" && !modelAvailable && <p role="status">Local AI is unavailable. Start the configured Ollama model or choose Route observer.</p>}
        <button className="planner-primary" disabled={busy || engine!=="rules"&&(!modelAvailable || selectedTrial?.status==="running")} onClick={()=>void run()}>{busy?"Starting…":result?"Run a new blind test":"Run blind test"}</button>
        {engine!=="rules" && selectedTrial?.status==="running" && <p role="status">Local AI test running · {selectedTrial.completed} of {selectedTrial.count} cases. You can close this window.</p>}
        {engine!=="rules" && selectedTrial?.status==="failed" && <p role="alert">{selectedTrial.error}</p>}
        {result && <><h3>Results</h3><p className="review-note">{result.scope}</p><div className="trial-stats"><div><strong>{result.correct}/{result.count}</strong><small>Exact matches</small></div>
          <div><strong>{percent(result.precision)}</strong><small>Precision</small></div><div><strong>{percent(result.recall)}</strong><small>Recall</small></div></div>
          <p>{result.true_positives} correct detections · {result.false_positives} false detections · {result.missed} missed</p>
          <details><summary>How to read these scores</summary>
            <p>Exact matches include correctly predicted clear streets. Precision is the share of reported problems that match the reference. Recall is the share of reference problems correctly found. A wrong problem type counts as both a false detection and a miss.</p>
          </details>
          {result.corrected!==undefined && <p>{result.corrected} predictions corrected by rules · {result.raw_correct}/{result.count} raw model matches</p>}
          {c && <article><small>Case {c.case} of {result.count} · {c.mode}</small><strong>{c.correct?"Matched reference":"Mismatch"}</strong>
            <p>Measured {c.observed_depth_mm} mm water · {c.observed_width_m} m width · {c.observed_closed?"Closed":"Open"}</p>
            <p>Prediction · {c.prediction?pretty(c.prediction):"No issue"}<br/>Reference · {c.truth?pretty(c.truth):"No issue"}</p>
            {c.guard_corrected!==undefined && <p>Raw model · {c.raw_prediction?pretty(c.raw_prediction):"No issue"} · {c.guard_corrected?"Corrected by rules":"Accepted by rules"}</p>}
            {c.summary && <p>Model explanation · {c.summary}</p>}</article>}
          <div className="review-filters"><button disabled={caseIndex===0} onClick={()=>setCaseIndex(i=>i-1)}>Previous case</button>
            <button disabled={caseIndex>=result.count-1} onClick={()=>setCaseIndex(i=>i+1)}>Next case →</button></div></>}
      </>}
    </section>
  </div>;
}
