import { useEffect, useState } from "react";
import { plannerLife, type Investigation, type PlannerSession } from "../city/plannerTypes";
import { clockLabel } from "../city/dailyLife";
import { pretty, type Runtime } from "./api";
import { FindingEvidence } from "./FindingEvidence";
import "./teamStudio.css";

const roles = [
  {id:"mobility",name:"Travel specialist",focus:"Routes and travel disruption",mark:"↝"},
  {id:"environment",name:"Street specialist",focus:"Water and street conditions",mark:"≋"},
  {id:"equity",name:"Access specialist",focus:"Who is affected and how",mark:"◎"},
  {id:"parent",name:"Parent AI",focus:"Prioritizes the investigation",mark:"✳"},
  {id:"engineer",name:"Design specialist",focus:"Selects a tested intervention",mark:"◇"},
  {id:"auditor",name:"Review specialist",focus:"Checks comparison and risks",mark:"✓"},
  {id:"planner",name:"Planning advisor",focus:"Recommends the next decision",mark:"▤"},
];

function Portrait({index}:{index:number}){
  const skin=["#c78e6c","#a76e50","#dda684","#b87e5f"][index%4];
  const coat=["#729e94","#c68c62","#8799bd","#a179a2"][index%4];
  return <svg viewBox="0 0 64 64" aria-hidden="true" className="team-portrait">
    <circle cx="32" cy="32" r="31" fill={coat} opacity=".35"/>
    <path d="M9 60 Q13 43 26 43 L38 43 Q51 44 56 60Z" fill={coat}/>
    <path d="M26 37 L26 46 Q32 51 38 46 L38 37Z" fill={skin}/>
    <path d="M18 24 Q18 9 32 9 Q48 9 47 28 L44 37 L20 37Z" fill="#302823"/>
    <ellipse cx="32" cy="28" rx="12" ry="16" fill={skin}/>
    <path d={index%2?"M19 23 Q17 10 32 11 Q44 11 46 23 Q35 22 28 16 Q25 23 19 23Z":
      "M19 25 Q17 9 33 10 Q48 11 45 24 Q36 17 27 19Z"} fill="#302823"/>
    <circle cx="27" cy="28" r="1" fill="#352921"/><circle cx="37" cy="28" r="1" fill="#352921"/>
    <path d="M28 35 Q32 38 36 35" fill="none" stroke="#774b3c" strokeWidth="1.3" strokeLinecap="round"/>
  </svg>;
}

export function TeamStudio({session,runtime,minute,activeId,onClose,onFollow,onReview,onReports}:{
  session:PlannerSession; runtime:Runtime|null; minute:number; activeId:string;
  onClose:()=>void; onFollow:(id:string)=>void; onReview:(id:string)=>void; onReports:()=>void;
}){
  const [tab,setTab]=useState<"specialists"|"residents">("specialists");
  const [role,setRole]=useState("parent"),[resident,setResident]=useState("");
  const [runId,setRunId]=useState(activeId || session.investigations.at(-1)?.id || "");
  const run:Investigation|undefined=session.investigations.find(i=>i.id===runId);
  const decisions=run?.result?.trace || run?.events.filter(e=>e.kind==="decision").map(e=>e.data as NonNullable<Investigation["result"]>["trace"][number]) || [];
  const selectedRole=roles.find(r=>r.id===role)!;
  const decision=decisions.find(d=>d.role===role);
  const issue=session.issues.find(i=>i.id===run?.issue_id);
  const person=session.residents.find(r=>r.id===resident);
  const life=person ? plannerLife(session.legs,person.id,minute) : undefined;
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[onClose]);
  return <section className="team-studio" role="dialog" aria-modal="true" aria-label="Team studio">
    <header className="team-header"><div className="team-brand"><span>✦</span> CIVORA <small>Team studio</small></div>
      <button autoFocus onClick={onClose}>← Back to city</button></header>
    <main className="team-content">
      <div className="team-intro"><div><small>People &amp; decisions</small><h1>Meet the city teams</h1>
        <p>Explore who lives in the neighborhood and how specialists review an incident.</p></div>
        <div className="team-status"><i/> {runtime?.installed?"Local model · "+runtime.model:"Local model unavailable"}</div></div>
      <nav className="team-tabs" aria-label="Team groups">
        <button className={tab==="specialists"?"active":""} onClick={()=>setTab("specialists")}>Investigation team <b>7 roles</b></button>
        <button className={tab==="residents"?"active":""} onClick={()=>setTab("residents")}>Resident community <b>{session.residents.length} people</b></button>
      </nav>
      {tab==="specialists"?<>
        <div className="team-context"><div><strong>Investigation record</strong><p>Decisions appear when an investigation runs.</p></div>
          <select aria-label="Investigation record" value={runId} onChange={e=>setRunId(e.target.value)}>
            <option value="">Choose a record</option>{session.investigations.map((i,n)=><option key={i.id} value={i.id}>
              {session.issues.find(x=>x.id===i.issue_id)?.title || "Incident"} · {n+1} · {pretty(i.status)}</option>)}
          </select></div>
        <div className="team-flow" aria-label="Investigation stages">
          <span>01 Observe</span><i>→</i><span>02 Prioritize</span><i>→</i><span>03 Design</span><i>→</i><span>04 Review</span>
        </div>
        <div className="team-grid">{roles.map((r,n)=>{
          const d=decisions.find(x=>x.role===r.id);
          return <button key={r.id} aria-pressed={role===r.id} className={"team-card tone-"+n%4+(role===r.id?" selected":"")} onClick={()=>setRole(r.id)}>
            <span className="team-mark">{r.mark}</span><span className="team-card-name">{r.name}</span>
            <span>{r.focus}</span><small>{d?d.provider==="ollama"?"Model decision recorded":"Decision recorded":run?.status==="running"?"Awaiting decision":"No decision selected"}</small>
          </button>;
        })}</div>
        <section className="team-detail"><div className="team-detail-heading"><span className="team-mark">{selectedRole.mark}</span>
          <div><small>Role detail</small><h2>{selectedRole.name}</h2></div></div>
          {decision?<><p>{decision.summary}</p><div className="team-decision"><strong>Decision · {pretty(decision.action)}</strong>
            <span>{decision.provider} · {decision.uncertainty || "No uncertainty recorded"}</span></div>
            <FindingEvidence finding={decision} observations={session.observations} issue={issue} evidence={run?.result?.evidence}
              onFocus={()=>{if(run)onReview(run.id);}}/>
            {run && <button onClick={()=>onReview(run.id)}>Open investigation on map →</button>}</>:
            <><p>No decision is recorded for this role in the selected investigation. Start an investigation from a verified report.</p>
              <button onClick={onReports}>Explore resident reports →</button></>}
        </section>
      </>:<>
        <div className="team-grid residents-grid">{session.residents.map((r,n)=>{
          const activity=plannerLife(session.legs,r.id,minute);
          return <button className={"team-card tone-"+n%4+(resident===r.id?" selected":"")} key={r.id} onClick={()=>setResident(r.id)}>
            <Portrait index={n}/><span className="team-card-name">{r.name}</span><span>{r.role}</span>
            <small>{activity?.moving?"Travelling":"At destination"}</small></button>;
        })}</div>
        {person && <section className="team-detail"><small>Resident profile</small><h2>{person.name}</h2>
          <p>{person.role} · {clockLabel(minute)}</p><div className="team-decision"><strong>{life?.activity || "At home"}</strong>
            <span>Destination · {life?.destination || "Home"}</span></div>
          <p>{person.daily_routine}</p><button onClick={()=>onFollow(person.id)}>Follow on city map →</button>
        </section>}
      </>}
    </main>
  </section>;
}
