import { useEffect, useState } from "react";
import type { Slot } from "../city/plannerTypes";
import { api, pretty } from "./api";
import "./assurance.css";

type Group={people:number;cut_off:number;rerouted:number;delay_min:number};
type Side={metrics:{total_delay_min:number;cut_off_residents:number;peak_water_depth_m:number};groups:Record<string,Group>};
type Stress={rows:{rain_mm_hr:number;baseline:Side;proposed:Side}[];basis:string};
type FieldResult={source:string;count:number;mae_mm:number;bias_mm:number;threshold_matches:number;basis:string;
  rows:{road_id:string;measured_depth_mm:number;predicted_depth_mm:number;error_mm:number}[]};

export function AssurancePanel({sessionId,slot,design}:{sessionId:string;slot:Slot;design:string}){
  const [stress,setStress]=useState<Stress|null>(null),[row,setRow]=useState(1);
  const [field,setField]=useState<FieldResult|null>(null),[source,setSource]=useState(""),[csv,setCsv]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  useEffect(()=>{setStress(null);setRow(1);setError("");},[sessionId,slot,design]);
  useEffect(()=>{let live=true;api<FieldResult|null>("/planning/sessions/"+sessionId+"/field-check")
    .then(v=>{if(live)setField(v);}).catch(()=>{});return()=>{live=false;};},[sessionId]);
  async function runStress(){
    setBusy(true);setError("");
    try{const s=await api<Stress>("/planning/sessions/"+sessionId+"/stress-test?slot="+slot+"&design="+design);
      setStress(s);setRow(Math.floor(s.rows.length/2));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function runField(){
    setBusy(true);setError("");
    try{
      const samples=csv.trim().split(/\r?\n/).filter(Boolean).map(line=>{
        const cells=line.split(",").map(v=>v.trim());
        if(cells.length!==4 || cells.some(v=>!v))throw Error("Use four values per row: road ID, rainfall, measured depth, elapsed minutes.");
        const [road_id,rain,depth,minute]=cells;
        if([rain,depth,minute].some(v=>!Number.isFinite(Number(v))))throw Error("Rainfall, depth and minutes must be numbers.");
        return {road_id,rain_mm_hr:Number(rain),measured_depth_mm:Number(depth),storm_minute:Number(minute)};
      });
      setField(await api<FieldResult>("/planning/sessions/"+sessionId+"/field-check",{source,samples}));
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const current=stress?.rows[row];
  return <section className="assurance-panel">
    <div className="assurance-heading"><small>Decision confidence</small><h3>Stress test &amp; field check</h3></div>
    <p>Explore how the same plan performs under different rainfall assumptions and across mobility groups.</p>
    <button disabled={busy} onClick={()=>void runStress()}>{busy?"Calculating…":stress?"Repeat stress test":"Run stress test"}</button>
    {error && <p role="alert" className="assurance-error">{error}</p>}
    {stress && current && <>
      <div className="stress-options">{stress.rows.map((r,i)=><button key={r.rain_mm_hr} className={i===row?"active":""}
        onClick={()=>setRow(i)}>{r.rain_mm_hr} mm/h</button>)}</div>
      <div className="stress-metrics">
        <div><small>Extra travel</small><strong>{current.baseline.metrics.total_delay_min} → {current.proposed.metrics.total_delay_min} min</strong></div>
        <div><small>Residents cut off</small><strong>{current.baseline.metrics.cut_off_residents} → {current.proposed.metrics.cut_off_residents}</strong></div>
        <div><small>Peak depth</small><strong>{Math.round(current.baseline.metrics.peak_water_depth_m*1000)} → {Math.round(current.proposed.metrics.peak_water_depth_m*1000)} mm</strong></div>
      </div>
      <strong>Impact by mobility group</strong><small>Current → proposed</small>
      {Object.entries(current.baseline.groups).map(([k,g])=>{
        const p=current.proposed.groups[k];
        return <div className="group-row" key={k}><strong>{pretty(k)} · {g.people}</strong>
          <span>Cut off {g.cut_off} → {p.cut_off} · Delay {g.delay_min} → {p.delay_min} min</span></div>;
      })}
      <p className="assurance-note">{stress.basis}</p>
    </>}
    <details><summary>Compare with field measurements</summary>
      <p>Enter measurements from an independent survey. Use a linked road ID and the elapsed time since rain began. This checks the baseline depth model.</p>
      <label>Measurement source<input value={source} onChange={e=>setSource(e.target.value)} placeholder="Survey name and date"/></label>
      <label>Measurements, one row per reading<textarea value={csv} onChange={e=>setCsv(e.target.value)}
        placeholder={"ROAD_005, 88, measured depth in mm, 35"}/></label>
      <small>Road ID, rain in mm/h, measured depth in mm, elapsed minutes. Maximum 25 rows.</small>
      <button disabled={busy||!source.trim()||!csv.trim()} onClick={()=>void runField()}>Compare measurements</button>
      {field && <div className="field-result"><strong>Latest check · {field.count} readings</strong>
        <p>Mean absolute error {field.mae_mm} mm · Bias {field.bias_mm} mm</p>
        <p>Threshold matches {field.threshold_matches}/{field.count} · {field.source}</p>
        {field.rows.map((r,i)=><div className="group-row" key={i}><strong>{r.road_id}</strong>
          <span>Measured {r.measured_depth_mm} mm · Model {r.predicted_depth_mm} mm</span></div>)}
        <small>{field.basis}</small></div>}
    </details>
  </section>;
}
