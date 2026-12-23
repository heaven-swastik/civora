import type { MasterplanData, MPResident, MPRoad, SimSnapshot, TimeKey } from './types';

export const slots: { key: TimeKey; start: number; end: number }[] = [
  { key: 'morning', start: 420, end: 660 },
  { key: 'midday', start: 660, end: 960 },
  { key: 'evening', start: 960, end: 1200 },
  { key: 'night', start: 1200, end: 1440 },
];
export type DailySnapshots = Record<TimeKey, SimSnapshot>;
type Point = [number, number];
type Report = { id: string; headline: string; minute: number };
type Leg = { start: number; arrival: number; path: Point[]; destination: string; activity: string; report?: Report; stopped: boolean };
export type DailyPlan = Record<string, Leg[]>;
export type LifeState = { position: Point; heading: number; moving: boolean; activity: string; destination: string; report?: Report };
export const clockLabel = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(Math.floor(minute % 60)).padStart(2, '0')}`;

function positionOn(path: Point[], fraction: number): { position: Point; heading: number } {
  if (path.length < 2) return { position: path[0] || [0, 0], heading: 0 };
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0]-path[i][0], p[1]-path[i][1]));
  let distance = lengths.reduce((a,b)=>a+b,0) * Math.max(0,Math.min(1,fraction));
  for (let i=0;i<lengths.length;i++) {
    if (distance <= lengths[i] || i === lengths.length-1) {
      const f = lengths[i] ? Math.min(1,distance/lengths[i]) : 0;
      return { position:[path[i][0]+(path[i+1][0]-path[i][0])*f,path[i][1]+(path[i+1][1]-path[i][1])*f], heading:Math.atan2(path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]) };
    }
    distance -= lengths[i];
  }
  return { position:path[path.length-1], heading:0 };
}

/** Shortest distance on the supplied road graph. Returns node IDs including the start. */
function route(city: MasterplanData, roads: MPRoad[], from: string, to: string, vehicle: boolean, live: boolean): string[] {
  const nodes = new Map(city.nodes.map(n=>[n.id,n]));
  if (!nodes.has(from) || !nodes.has(to)) return [];
  const distances = new Map<string,number>([[from,0]]), previous = new Map<string,string>(), visited = new Set<string>();
  while (true) {
    let current: string|undefined, best = Infinity;
    for (const [id,d] of distances) if (!visited.has(id) && d < best) {current=id;best=d;}
    if (!current) return [];
    if (current === to) {
      const result = [to];
      while (result[0] !== from) result.unshift(previous.get(result[0])!);
      return result;
    }
    visited.add(current);
    for (const road of roads) {
      if (vehicle ? !road.amb_allowed : !road.ped_allowed) continue;
      if (live && (road.blocked_manual || (vehicle ? road.flooded_veh || road.ambulance_width_fail : road.flooded_ped))) continue;
      const next = road.from === current ? road.to : road.to === current ? road.from : undefined;
      if (!next || visited.has(next)) continue;
      const a=nodes.get(current), b=nodes.get(next);
      if (!a || !b) continue;
      const d=best+Math.hypot(a.x-b.x,a.z-b.z);
      if (d < (distances.get(next) ?? Infinity)) {distances.set(next,d);previous.set(next,current);}
    }
  }
}

function activityAt(r: MPResident, destination: string, period: TimeKey) {
  if (r.role.includes('Student') && /school|college/i.test(destination)) return 'Studying at ' + destination;
  if (r.role.includes('Teacher') && /school/i.test(destination)) return 'Teaching at ' + destination;
  if (/Grocer|Shop Owner/.test(r.role) && /market/i.test(destination)) return 'Running the shop at ' + destination;
  if (/Physician|Nurse|Paramedic/.test(r.role) && /clinic|hospital/i.test(destination)) return 'On duty at ' + destination;
  if (/Commuter|Working Parent/.test(r.role) && period === 'morning') return 'At work or on the school run · ' + destination;
  if (/Volunteer/.test(r.role)) return 'Community activities · ' + destination;
  return 'Visiting ' + destination;
}

/** Scheduled movement uses server-evaluated roads. Reports are deterministic observations. */
export function buildDailyPlan(city: MasterplanData, snapshots: DailySnapshots): DailyPlan {
  const nodes = new Map(city.nodes.map(n=>[n.id,n]));
  const plan: DailyPlan = {};
  for (const [index, person] of snapshots.morning.residents.entries()) {
    let at=person.origin;
    const legs: Leg[]=[];
    for (const slot of slots) {
      const sim=snapshots[slot.key], r=sim.residents.find(p=>p.id===person.id);
      if (!r) continue;
      const vehicle=r.mode==='ambulance';
      const dry=route(city,sim.roads,at,r.destination,vehicle,false);
      const open=route(city,sim.roads,at,r.destination,vehicle,true);
      let path=open, stopped=false, obstruction: MPRoad|undefined;
      for (let i=1;i<dry.length;i++) {
        const edge=sim.roads.find(e=>(e.from===dry[i-1]&&e.to===dry[i])||(e.to===dry[i-1]&&e.from===dry[i]));
        if (edge && (edge.blocked_manual || (vehicle ? edge.flooded_veh || edge.ambulance_width_fail : edge.flooded_ped))) {
          obstruction=edge;
          if (!open.length) {path=dry.slice(0,i);stopped=true;}
          break;
        }
      }
      if (!path.length) {path=[at];stopped=true;}
      const points: Point[]=path.flatMap(id=>{const n=nodes.get(id);return n ? [[n.x,n.z] as Point] : [];});
      const distance=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
      const start=slot.start+(index*7%27);
      const duration=distance/(Math.max(.7,vehicle ? 7 : r.walk_speed_mps)*60)*1.25;
      const arrival=Math.min(slot.end,start+duration);
      const destination=r.destination_label || nodes.get(r.destination)?.label || r.destination;
      let report: Report|undefined;
      if (obstruction) {
        let shared=0;
        while (shared < path.length && shared < dry.length && path[shared]===dry[shared]) shared++;
        const fraction=path.length>1 ? Math.max(0,shared-1)/(path.length-1) : 0;
        report={id:`${slot.key}-${person.id}`, minute:start+(arrival-start)*fraction,
          headline:`${person.name}: ${obstruction.name} is ${obstruction.blocked_manual ? 'closed' : obstruction.ambulance_width_fail && vehicle ? 'too narrow for the vehicle' : 'flooded'}; ${stopped ? 'trip interrupted' : 'taking a detour'}.`};
      } else if (r.clinic_rerouted) {
        report={id:`${slot.key}-${person.id}`,minute:arrival,headline:`${person.name}: local clinic is closed; travelling to the alternate hospital.`};
      }
      legs.push({start,arrival,path:points,destination,activity:r.destination===person.origin ? 'At home' : activityAt(r,destination,slot.key),report,stopped});
      at=path[path.length-1] || at;
    }
    plan[person.id]=legs;
  }
  return plan;
}

export function dailyState(plan: DailyPlan, id: string, minute: number): LifeState|undefined {
  const legs=plan[id];
  if (!legs?.length) return undefined;
  const leg=legs.filter(l=>l.start<=minute).at(-1);
  if (!leg) return {position:legs[0].path[0] || [0,0],heading:0,moving:false,activity:'At home',destination:'Home'};
  const report=leg.report && minute>=leg.report.minute ? leg.report : undefined;
  if (minute<leg.arrival && leg.arrival>leg.start) return {...positionOn(leg.path,(minute-leg.start)/(leg.arrival-leg.start)),moving:true,activity:'Travelling to '+leg.destination,destination:leg.destination,report};
  return {position:leg.path.at(-1) || [0,0],heading:0,moving:false,activity:leg.stopped ? 'Trip interrupted' : leg.activity,destination:leg.stopped ? 'Route blocked' : leg.destination,report};
}

export function dailyPath(plan: DailyPlan, id: string, minute: number): Point[] {
  return plan[id]?.filter(l=>l.start<=minute).at(-1)?.path || plan[id]?.[0]?.path.slice(0,1) || [];
}

export function reportsThrough(plan: DailyPlan, minute: number) {
  return Object.entries(plan).flatMap(([residentId,legs])=>legs.flatMap(l=>l.report && l.report.minute<=minute ? [{...l.report,residentId}] : []))
    .sort((a,b)=>a.minute-b.minute);
}
