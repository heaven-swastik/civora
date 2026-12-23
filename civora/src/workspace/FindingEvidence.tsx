import type { Issue, ModelDecision, Observation } from "../city/plannerTypes";
import { clockLabel } from "../city/dailyLife";
import { pretty } from "./api";

function readable(value:unknown):string {
  if(value==null)return "Not recorded";
  if(typeof value==="boolean")return value?"Yes":"No";
  if(Array.isArray(value))return value.map(readable).join(", ");
  if(typeof value==="object")return Object.entries(value).map(([k,v])=>pretty(k)+": "+readable(v)).join(" · ");
  return String(value);
}

export function FindingEvidence({finding,observations,issue,evidence,onFocus}:{
  finding:ModelDecision; observations:Observation[]; issue?:Issue; evidence?:Record<string,unknown>;
  onFocus:(id:string)=>void;
}){
  return <section className="finding-evidence" aria-label="Evidence behind this decision">
    <h3>Evidence behind this decision</h3>
    {finding.evidence_ids.length===0 && <p>No evidence reference was returned.</p>}
    {finding.evidence_ids.map(id=>{
      const o=observations.find(row=>row.id===id);
      if(o)return <article className="evidence-card" key={id}>
        <small>Resident report · {clockLabel(o.minute)}</small>
        <strong>{o.name} at {o.location}</strong>
        <p>{o.detection?.rule || o.cause}</p>
        {o.detection?.measurement!==undefined && <p>Measured {o.detection.measurement} {o.detection.unit} · Limit {o.detection.limit} {o.detection.unit}</p>}
        <button onClick={()=>onFocus(o.id)}>Show encounter on map</button>
      </article>;
      if(id===issue?.asset_id)return <article className="evidence-card" key={id}>
        <small>City asset</small><strong>{issue.location}</strong><p>{issue.cause}</p>
        {Object.entries(issue.facts).map(([k,v])=><p key={k}>{pretty(k)} · {readable(v)}</p>)}
      </article>;
      if(id==="SIM_BASELINE" || id==="SIM_CHOSEN")return <article className="evidence-card" key={id}>
        <small>Simulation comparison</small><strong>{id==="SIM_BASELINE"?"Current city":"Proposed city"}</strong>
        <p>Calculated metrics are shown in Compare plans.</p>
      </article>;
      const value=evidence?.[id];
      return <article className="evidence-card" key={id}><small>Recorded reference</small>
        <strong>{id}</strong><p>{value===undefined?"See the investigation record.":readable(value)}</p></article>;
    })}
  </section>;
}
