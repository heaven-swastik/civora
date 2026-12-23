import type { LifeState } from "./dailyLife";
export type Slot = "morning"|"midday"|"evening"|"night";
export type Layer = "residents"|"movement"|"facilities"|"issues"|"verified"|"accessibility"|"proposal";
export type PlannerLeg = {resident_id:string; start:number; arrival:number; path:[number,number][]; destination:string;
  destination_id:string; stopped:boolean; observation_id:string|null; slot:Slot; activity:string; decision_basis?:string};
export type Observation = {id:string; issue_id:string; resident_id:string; name:string; role:string; slot:Slot; minute:number;
  title:string; location:string; kind:string; impact:string; destination:string; x:number; z:number;
  severity:string; facts:Record<string,unknown>; route:[number,number][]; usual_route:[number,number][]; cause:string;
  detection?:{rule:string;measurement?:number;limit?:number;unit?:string}; report_basis?:string;
  decision_basis?:string; risk_tolerance?:string};
export type Issue = {id:string; issue_id:string; asset_id:string; title:string; location:string; kind:string; slot:Slot;
  x:number; z:number; severity:string; facts:Record<string,unknown>; cause:string; resident_ids:string[];
  observation_ids:string[]; status:"reported"|"verified"};
export type ModelDecision = {role:string; action:string; summary:string; uncertainty:string; evidence_ids:string[]; provider:string};
export type Proposal = {id:string; name:string; description:string; metrics:{total_delay_min:number; cut_off_residents:number;
  incident_count:number; peak_water_depth_m:number; clinic_open:boolean}; cost:{total_inr:number; basis:string;
  items:{item:string; quantity:number; unit_rate_inr:number; total_inr:number; reason:string}[]};
  changes:{asset_id:string; name:string; changes:Record<string,{before:unknown;after:unknown}>}[]; tradeoffs:{residual_risk_note:string}};
export type Outcome = {design_id:string; slot:Slot; before:Proposal["metrics"]; after:Proposal["metrics"];
  changes:Proposal["changes"]; remaining_incidents:unknown[]; tradeoffs:Proposal["tradeoffs"]};
export type Investigation = {id:string; issue_id:string; status:"running"|"review"|"deferred"|"failed"|"approved"|"revision_requested"|"rejected";
  mode:"live"|"demo"; revision:string; error?:string; events:{kind:string;data:Partial<ModelDecision>}[];
  result?:{trace:ModelDecision[]; evidence:Record<string,unknown>; deferred:boolean; selected:string;
    proposals:Record<string,Proposal>; baseline:Proposal["metrics"]; audit:ModelDecision; recommendation:ModelDecision}};
export type PlannerSession = {id:string; weather:string; city_id:string; residents:import("./types").MPResident[];
  encounter_schedule?:{resident_id:string;minute:number;start?:number;kind?:string}[];
  next_observation_minute:number|null;
  shared_moment:{minute:number;issue_id:string|null}|null;
  legs:PlannerLeg[]; observations:Observation[]; issues:Issue[]; investigations:Investigation[];
  history:{investigation_id:string; issue_id:string; decision:string; note:string; outcome:Outcome|null; human_override?:boolean}[];
  catalog:{id:string;label:string;slot:Slot}[]};
export type Score = {true_positives:number;false_positives:number;missed:number;precision:number|null;recall:number|null;
  score:number;formula:string;scope:string;truth_count:number};
export function plannerLife(legs:PlannerLeg[], id:string, minute:number):LifeState|undefined {
  const own=legs.filter(l=>l.resident_id===id);
  if (!own.length) return undefined;
  const leg=own.filter(l=>l.start<=minute).at(-1);
  if (!leg) return {position:own[0].path[0] || [0,0],heading:0,moving:false,activity:"At home",destination:"Home"};
  const path=leg.path;
  if (minute>=leg.arrival || path.length<2) return {position:path.at(-1)||[0,0],heading:0,moving:false,
    activity:leg.stopped?"Trip interrupted":leg.activity,destination:leg.destination};
  const lengths=path.slice(1).map((p,i)=>Math.hypot(p[0]-path[i][0],p[1]-path[i][1]));
  let d=lengths.reduce((a,b)=>a+b,0)*(minute-leg.start)/(leg.arrival-leg.start);
  for(let i=0;i<lengths.length;i++){
    if(d<=lengths[i] || i===lengths.length-1){
      const f=lengths[i]?Math.min(1,d/lengths[i]):0;
      return {position:[path[i][0]+(path[i+1][0]-path[i][0])*f,path[i][1]+(path[i+1][1]-path[i][1])*f],
        heading:Math.atan2(path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]),moving:true,
        activity:"Travelling to "+leg.destination,destination:leg.destination};
    }
    d-=lengths[i];
  }
  return undefined;
}
