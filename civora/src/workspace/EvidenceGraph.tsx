import { useMemo, useState } from "react";
import type { MasterplanData, SimSnapshot } from "../city/types";
import { pretty, type Result } from "./api";
import { RecordFields } from "./RecordFields";

export function EvidenceGraph({ city, sim, result, onLocate, initialIncident }: {
  city: MasterplanData|null; sim: SimSnapshot|null; result: Result; onLocate: (id:string)=>void; initialIncident: string|null;
}) {
  const incidents = useMemo(() => (sim?.incidents || []).filter(i => !!result.evidence[i.id]),[sim,result]);
  const [incidentId,setIncidentId] = useState<string|null>(initialIncident);
  const [selected,setSelected] = useState("incident");
  const incident = incidents.find(i=>i.id===incidentId) || incidents[0];
  if (!incident) return <section className="panel"><h2>No linked incidents</h2><p>The run contains no incident records for this view.</p></section>;
  const node = city?.nodes.find(n=>n.id===incident.node_id);
  const cell = sim?.drain_cells.find(c=>c.id===node?.drain_cell_id);
  const person = sim?.residents.find(r=>r.id===incident.resident_id);
  const citations = result.trace.filter(d=>d.evidence_ids.includes(incident.id) || (!!cell && d.evidence_ids.includes(cell.id)));
  const records: Record<string,unknown> = {
    water:cell ? {id:cell.id,name:cell.name,depth_m:cell.water_depth_m,outflow_m3_per_min:cell.outflow_m3_per_min} : null,
    incident:result.evidence[incident.id],
    person:person ? {id:person.id,name:person.name,status:person.status,delay_min:person.delay_min,destination:person.destination_label} : null,
  };
  const decisionIndex = selected.startsWith("decision:") ? Number(selected.split(":")[1]) : -1;
  const decision = citations[decisionIndex];
  return <div className="graph-experience">
    <section className="panel">
      <div className="eyebrow">Evidence trail</div><h2>From street to decision</h2>
      <p>Explore the recorded links for one incident. Connections show shared records and citations.</p>
      <label className="graph-picker">Incident<select value={incident.id} onChange={e=>{setIncidentId(e.target.value);setSelected("incident");}}>
        {incidents.map(i=><option value={i.id} key={i.id}>{i.id} · {i.resident_name}</option>)}
      </select></label>
      <div className="trail">
        <button className={selected==="water"?"selected":""} disabled={!cell} onClick={()=>setSelected("water")}><small>Observed · Infrastructure</small><strong>{cell?.name || "No linked drain"}</strong><span>{cell ? Math.round(cell.water_depth_m*1000)+" mm water" : incident.node_id}</span></button>
        <i aria-label="Linked location">→</i>
        <button className={selected==="incident"?"selected":""} onClick={()=>setSelected("incident")}><small>Observed · Incident</small><strong>{pretty(incident.type)}</strong><span>{incident.id}</span></button>
        <i aria-label="Affected resident">→</i>
        <button className={selected==="person"?"selected":""} disabled={!person} onClick={()=>setSelected("person")}><small>Observed · Resident</small><strong>{incident.resident_name}</strong><span>{incident.delay_min} min delay</span></button>
        <i aria-label="Evidence citation">→</i>
        <button className={decisionIndex>=0?"selected":""} disabled={!citations.length} onClick={()=>setSelected("decision:0")}><small>Agent inference</small><strong>{citations.length ? pretty(citations[0].agent) : "No citation"}</strong><span>{citations.length} citing decisions</span></button>
      </div>
      {citations.length>1 && <div className="chips">{citations.map((d,i)=><button key={i} onClick={()=>setSelected("decision:"+i)}>{pretty(d.agent)}</button>)}</div>}
    </section>
    <section className="panel"><div className="eyebrow">{decision ? "Inference" : "Simulation record"}</div>
      <h2>{decision ? pretty(decision.agent) : selected==="water" ? cell?.name : selected==="person" ? incident.resident_name : incident.id}</h2>
      {decision ? <><p><strong>Reason</strong> · {decision.summary}</p><p>Uncertainty · {decision.uncertainty}</p></> : <><RecordFields record={records[selected] as Record<string,unknown> | null}/>
        <button onClick={()=>onLocate(selected==="water" && cell ? cell.id : incident.resident_id)}>Locate in city →</button></>}
      <p className="muted">A citation records what an agent referenced. It does not establish a verified root cause.</p>
    </section>
  </div>;
}
