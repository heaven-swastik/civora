import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { ArchEnvironment } from "./ArchBuildings";
import type { MasterplanData, MPResident, SimSnapshot } from "./types";
import { dailyPath, dailyState, type DailyPlan, type LifeState } from "./dailyLife";
import { plannerLife, type Issue, type Layer, type PlannerLeg, type Observation } from "./plannerTypes";

type V = [number, number, number];
function Oval({ at, size, color }: { at: V; size: V; color: string }) {
  return <mesh position={at} scale={size} castShadow><sphereGeometry args={[1, 14, 12]}/><meshStandardMaterial color={color} roughness={0.75}/></mesh>;
}
const skins = ["#b97851", "#d49a70", "#995f43", "#c78c62", "#ad704c"];
function Human({ resident: r, index, selected, onSelect, animate, life, showName, showActivity }: {
  resident: MPResident; index: number; selected: boolean; onSelect: () => void; animate: boolean; life?: LifeState; showName?:boolean; showActivity?:boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null), rightLeg = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null), rightArm = useRef<THREE.Group>(null);
  const phase = useRef(index * 0.17);
  const invalidate=useThree(s=>s.invalidate);
  useEffect(()=>{invalidate();},[invalidate,animate,life?.position[0],life?.position[1],life?.heading,life?.activity]);
  useEffect(() => { if (selected) phase.current = 0; }, [selected]);
  const skin = skins[index % skins.length], hair = r.age >= 65 ? "#aaa39c" : index % 3 === 0 ? "#39231e" : "#211b20";
  const shirt = r.color || "#657e9f", trousers = ["#293747", "#414353", "#42404a"][index % 3];
  const child = r.mobility === "child_assisted";
  const points = useMemo(() => r.active_path.length ? r.active_path : r.normal_path, [r.active_path, r.normal_path]);
  const lengths = useMemo(() => {
    const a = [0];
    for (let i = 1; i < points.length; i++) a.push(a[i-1] + Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]));
    return a;
  }, [points]);
  useFrame(({invalidate}, dt) => {
    if(animate)invalidate();
    const g = root.current;
    if (!g || !points.length) return;
    if (life) {
      const ox=((index%4)-1.5)*.36, oz=(Math.floor(index/4)-1)*.36;
      const target = new THREE.Vector3(life.position[0]+ox,.35,life.position[1]+oz);
      if (animate && g.position.distanceTo(target)<25) g.position.lerp(target,1-Math.exp(-Math.min(dt,.05)*14));
      else g.position.copy(target);
      const work = !life.moving && life.activity!=="At home" && life.activity!=="Trip interrupted";
      g.rotation.y = life.moving ? life.heading : index*1.7 + (animate?Math.sin(phase.current*.4)*.12:0);
      if (animate) phase.current += Math.min(dt,.05)*(life.moving ? 8 : 2);
      const swing = life.moving && animate ? Math.sin(phase.current) * .48 : 0;
      const gesture = work && animate ? Math.sin(phase.current)*.16 : 0;
      if (leftLeg.current) leftLeg.current.rotation.x = swing;
      if (rightLeg.current) rightLeg.current.rotation.x = -swing;
      if (leftArm.current) leftArm.current.rotation.x = -swing*.8 - gesture*.5;
      if (rightArm.current) rightArm.current.rotation.x = swing*.8 + gesture;
      return;
    }
    const total = lengths[lengths.length-1];
    const moving = animate && total > 0 && r.status !== "CUT_OFF" && r.status !== "AT_HOME";
    // This is a route preview. The model provides paths, not per-frame pedestrian positions.
    if (moving) phase.current = (phase.current + Math.min(dt, 0.05) * 0.012) % 2;
    const u = phase.current <= 1 ? phase.current : 2-phase.current;
    const d = total * u;
    let i = 1;
    while (i < lengths.length-1 && lengths[i] < d) i++;
    const a = points[Math.max(0,i-1)] || points[0], b = points[Math.min(i,points.length-1)] || a;
    const span = (lengths[i] || 0) - (lengths[i-1] || 0);
    const f = span ? (d-(lengths[i-1] || 0))/span : 0;
    const ox = ((index % 4)-1.5)*0.55, oz = (Math.floor(index/4)-1)*0.5;
    g.position.set(a[0]+(b[0]-a[0])*f+ox, 0.35, a[1]+(b[1]-a[1])*f+oz);
    if (span) g.rotation.y = Math.atan2(b[0]-a[0], b[1]-a[1]) + (phase.current > 1 ? Math.PI : 0);
    const swing = moving ? Math.sin(phase.current * 110) * 0.48 : 0;
    if (leftLeg.current) leftLeg.current.rotation.x = swing;
    if (rightLeg.current) rightLeg.current.rotation.x = -swing;
    if (leftArm.current) leftArm.current.rotation.x = -swing * 0.8;
    if (rightArm.current) rightArm.current.rotation.x = swing * 0.8;
  });
  const label=showName && <Html position={[0,r.mode==="ambulance"?3.5:2.35,0]} center zIndexRange={[9,0]}>
    <button className={"resident-tag "+(selected?"is-selected":"")} title={r.role} onClick={e=>{e.stopPropagation();onSelect();}}>
      {r.name}{showActivity && life && <span>{life.moving?"Travelling":life.activity==="At home"?"At home":"At "+life.destination}</span>}
    </button>
  </Html>;
  if (r.mode === "ambulance") return <group ref={root} onClick={e => {e.stopPropagation(); onSelect();}}>
    {label}
    <mesh position={[0, 1.2, 0]} castShadow><boxGeometry args={[2, 2, 4]}/><meshStandardMaterial color="#f5eee7"/></mesh>
    <mesh position={[0, 1.35, 0]}><boxGeometry args={[2.04,.32,4.05]}/><meshStandardMaterial color="#d65445"/></mesh>
    <mesh position={[0,2.25,1]}><boxGeometry args={[.8,.22,.4]}/><meshStandardMaterial color="#f06b51"/></mesh>
  </group>;
  return <group ref={root} onClick={e => {e.stopPropagation(); onSelect();}} onPointerOver={() => {document.body.style.cursor = "pointer";}} onPointerOut={() => {document.body.style.cursor = "";}}>
    {label}
    <group scale={child ? .76 : (r.height || 1.75)/1.75}>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,.015,0]}><circleGeometry args={[.4,24]}/><meshBasicMaterial color="#1b2540" transparent opacity={.24} depthWrite={false}/></mesh>
      {selected && <mesh rotation={[-Math.PI/2,0,0]} position={[0,.03,0]}><ringGeometry args={[.48,.59,32]}/><meshBasicMaterial color="#ffd9a0" side={THREE.DoubleSide}/></mesh>}
      {([-1,1] as const).map((k,n) => <group key={k} ref={n ? rightLeg : leftLeg} position={[k*.115,.86,0]}>
        <Oval at={[0,-.24,0]} size={[.112,.32,.12]} color={trousers}/>
        <Oval at={[0,-.61,0]} size={[.087,.27,.09]} color={trousers}/>
        <Oval at={[0,-.81,.065]} size={[.095,.065,.19]} color="#28232b"/>
      </group>)}
      <Oval at={[0,.91,0]} size={[.235,.16,.15]} color={trousers}/>
      <mesh position={[0,1.19,0]} castShadow><cylinderGeometry args={[.245,.19,.48,12]}/><meshStandardMaterial color={shirt}/></mesh>
      <Oval at={[0,1.39,0]} size={[.25,.12,.145]} color={shirt}/>
      <Oval at={[0,1.44,.09]} size={[.105,.055,.075]} color={shirt}/>
      <Oval at={[0,1.48,0]} size={[.087,.12,.085]} color={skin}/>
      <Oval at={[0,1.65,.008]} size={[.147,.196,.145]} color={skin}/>
      {[-1,1].map(k => <Oval key={k} at={[k*.145,1.64,0]} size={[.035,.056,.035]} color={skin}/>)}
      <mesh position={[0,1.69,-.018]} scale={[.155,.19,.153]}><sphereGeometry args={[1,16,12,0,Math.PI*2,0,Math.PI*.54]}/><meshStandardMaterial color={hair}/></mesh>
      <Oval at={[0,1.73,-.09]} size={[.143,.13,.09]} color={hair}/>
      {index % 3 === 1 && <Oval at={[0,1.59,-.135]} size={[.1,.17,.075]} color={hair}/>}
      {[-1,1].map(k => <Oval key={k} at={[k*.055,1.665,.139]} size={[.018,.019,.012]} color="#302329"/>)}
      <Oval at={[0,1.628,.15]} size={[.026,.038,.031]} color={skin}/>
      <Oval at={[0,1.578,.135]} size={[.042,.009,.012]} color="#845444"/>
      {([-1,1] as const).map((k,n) => <group key={k} ref={n ? rightArm : leftArm} position={[k*.245,1.38,0]} rotation={[0,0,k*.1]}>
        <Oval at={[0,-.14,0]} size={[.093,.2,.1]} color={shirt}/>
        <Oval at={[0,-.34,0]} size={[.065,.16,.07]} color={skin}/>
        <Oval at={[0,-.48,.01]} size={[.064,.09,.057]} color={skin}/>
      </group>)}
      {index % 3 === 0 && <Oval at={[0,1.2,-.16]} size={[.17,.23,.11]} color="#655547"/>}
    </group>
  </group>;
}

function Focus({ city, sim, selected, reset, position, issues, focusKey, story, fitAssets, follow }: { city: MasterplanData; sim: SimSnapshot; selected: string | null; reset: number; position?: [number,number]; issues?:Issue[]; focusKey?:string; story?:{observation?:Observation; role?:string}; fitAssets?:string[]; follow?:boolean }) {
  const { camera, invalidate } = useThree();
  const controls = useRef<any>(null);
  const goal = useRef<{p: THREE.Vector3; t: THREE.Vector3} | null>(null);
  const latestPosition = useRef(position);
  latestPosition.current = position;
  const trackedPosition=useRef<[number,number]|undefined>(undefined);
  const latestIssues = useRef(issues);
  latestIssues.current = issues;
  const latestStory=useRef(story);
  latestStory.current=story;
  const latestAssets=useRef(fitAssets);
  latestAssets.current=fitAssets;
  useEffect(() => {
    invalidate();
    trackedPosition.current=undefined;
    const ids=latestAssets.current || [];
    const points=ids.flatMap<{x:number;z:number}>(id=>{
      const cell=sim.drain_cells.find(c=>c.id===id);
      const road=sim.roads.find(r=>r.id===id);
      const ends=road ? city.nodes.filter(n=>n.id===road.from || n.id===road.to) : [];
      const building=id==="CLINIC_001"?city.buildings.find(b=>/clinic|health/i.test(b.name)):undefined;
      return cell?[cell]:building?[building]:ends;
    });
    if(points.length){
      const x=points.reduce((n,p)=>n+p.x,0)/points.length, z=points.reduce((n,p)=>n+p.z,0)/points.length;
      const radius=Math.max(12,...points.map(p=>Math.hypot(p.x-x,p.z-z)));
      goal.current={p:new THREE.Vector3(x+radius*1.1,Math.max(25,radius*1.6),z+radius*1.5),t:new THREE.Vector3(x,1,z)};
      return;
    }
    const evidence=latestStory.current;
    if(evidence?.observation && (evidence.role==="mobility" || evidence.role==="equity")){
      const o=evidence.observation;
      const routePoints=[...o.route,[o.x,o.z] as [number,number]];
      const x=routePoints.reduce((n,p)=>n+p[0],0)/routePoints.length;
      const z=routePoints.reduce((n,p)=>n+p[1],0)/routePoints.length;
      const radius=Math.max(12,...routePoints.map(p=>Math.hypot(p[0]-x,p[1]-z)));
      goal.current={p:new THREE.Vector3(x+radius*1.1,Math.max(32,radius*1.8),z+radius*1.5),t:new THREE.Vector3(x,1,z)};
      return;
    }
    const r = sim.residents.find(x => x.id === selected);
    const b = city.buildings.find(x => x.id === selected);
    const c = sim.drain_cells.find(x => x.id === selected);
    const road = sim.roads.find(x => x.id === selected);
    const incident = sim.incidents.find(x => x.id === selected) || latestIssues.current?.find(x=>x.id===selected);
    const node = city.nodes.find(x => x.id === road?.from);
    const index = r ? sim.residents.findIndex(x => x.id === r.id) : 0;
    const pos = latestPosition.current;
    const point = incident ? {x:incident.x,z:incident.z} : pos && r ? {x:pos[0],z:pos[1]} : r?.active_path?.[0] ? {x:r.active_path[0][0]+((index%4)-1.5)*.55, z:r.active_path[0][1]+(Math.floor(index/4)-1)*.5} : b || c || node;
    goal.current = point && selected ? {
      p:new THREE.Vector3(point.x+(r?(follow?11:14):22), r?(follow?30:32):36, point.z+(r?(follow?16:20):30)),
      t:new THREE.Vector3(point.x, r?1.05:1, point.z)
    } :
      {p:new THREE.Vector3(105,115,148), t:new THREE.Vector3(0,0,0)};
  }, [city, selected, reset, focusKey, follow, invalidate]);
  useFrame((_,dt) => {
    if (!controls.current) return;
    const pos=latestPosition.current;
    if(follow && pos){
      const last=trackedPosition.current;
      if(last){
        const delta=new THREE.Vector3(pos[0]-last[0],0,pos[1]-last[1]);
        if(goal.current){goal.current.p.add(delta);goal.current.t.add(delta);}
        else {camera.position.add(delta);controls.current.target.add(delta);controls.current.update();}
      }
      trackedPosition.current=pos;
    }
    if (!goal.current) return;
    const f = 1-Math.exp(-Math.min(dt,.05)*5);
    camera.position.lerp(goal.current.p,f); controls.current.target.lerp(goal.current.t,f); controls.current.update();
    if (camera.position.distanceTo(goal.current.p)<.12) goal.current = null;
    else invalidate();
  });
  return <OrbitControls ref={controls} makeDefault enableDamping minDistance={2} maxDistance={420} maxPolarAngle={Math.PI/2.08} onStart={() => {goal.current=null;}}/>;
}

function Scene({ city, sim, selected, onSelect, animate, minute, reset, daily, dayMinute, plannerLegs, issues, layer, changedAssets, plannedAssets, story, focusKey, follow=false, showNames=true, showActivities=false, deployed = true, showReports = false }: {
  city: MasterplanData; sim: SimSnapshot; selected: string | null; onSelect: (id: string) => void; animate: boolean; minute: number; reset: number;
  daily?: DailyPlan; dayMinute?: number;
  plannerLegs?: PlannerLeg[]; issues?: Issue[]; layer?: Layer;
  changedAssets?: string[];
  plannedAssets?: string[];
  story?: {observation?:Observation; role?:string};
  focusKey?:string;
  showNames?:boolean;
  showActivities?:boolean;
  follow?:boolean;
  deployed?: boolean;
  showReports?: boolean;
}) {
  const snap = sim.water_timeline.filter(s => s.minute <= minute).at(-1) || sim.water_timeline[0];
  const selectedLeg = selected && plannerLegs && dayMinute !== undefined
    ? plannerLegs.filter(l=>l.resident_id===selected && l.start<=dayMinute).at(-1) : undefined;
  const selectedPath = selectedLeg?.path || (selected && daily && dayMinute !== undefined ? dailyPath(daily,selected,dayMinute) : sim.residents.find(r=>r.id===selected)?.active_path || []);
  const incident = sim.incidents.find(i=>i.id===selected);
  const selectedIssue = issues?.find(i=>i.id===selected);
  const selectedPosition = useMemo(() => selected && plannerLegs && dayMinute !== undefined
    ? plannerLife(plannerLegs,selected,dayMinute)?.position
    : selected && daily && dayMinute !== undefined ? dailyState(daily,selected,dayMinute)?.position : undefined, [selected,daily,dayMinute,plannerLegs]);
  return <>
    <hemisphereLight args={["#f3e9e4","#9aa4c7",1.8]}/>
    <directionalLight position={[40,100,30]} intensity={2.2} castShadow shadow-mapSize={[2048,2048]}
      shadow-camera-left={-120} shadow-camera-right={120} shadow-camera-top={120} shadow-camera-bottom={-120} shadow-camera-far={400} shadow-bias={-.0003}/>
    <ArchEnvironment buildings={city.buildings} plaza={city.plaza} nodes={city.nodes} roads={sim.roads}
      isNight={sim.time_of_day === "night"} wetness={Math.min(1,sim.rain_mm_hr/100)} clinicOpen={sim.metrics.clinic_open}
      retentionApproved={!!sim.preset_visuals.retention_park} retentionGhost={false}
      boardwalkApproved={!!sim.preset_visuals.boardwalk_enabled} boardwalkGhost={false}
      corridorApproved={!!sim.preset_visuals.elevated_corridor} corridorGhost={false} selectedId={selected}
      onSelectBuilding={b => onSelect(b.id)} onSelectRoad={r => onSelect(r.id)}/>
    {sim.drain_cells.map(c => {
      const depth = snap?.cells[c.id] ?? c.water_depth_m;
      return depth > .035 ? <mesh key={c.id} position={[c.x,.32,c.z]} rotation={[-Math.PI/2,0,0]} onClick={e => {e.stopPropagation(); onSelect(c.id);}}>
        <circleGeometry args={[Math.max(3, Math.min(13,c.radius_m || 6)),32]}/>
        <meshStandardMaterial color="#69c9ed" transparent opacity={Math.min(.74,.32+depth)} roughness={.18}/>
      </mesh> : null;
    })}
    {selected && selectedPath.length > 1 && <Line points={selectedPath.map(p => [p[0],.55,p[1]] as V)} color={follow?"#67e4bd":"#ffd9a0"} lineWidth={3}/>}
    {incident && <>
      {incident.blocked_path.length>1 && <Line points={incident.blocked_path.map(p=>[p[0],.65,p[1]] as V)} color="#ff786a" lineWidth={4}/>}
      {incident.detour_path.length>1 && <Line points={incident.detour_path.map(p=>[p[0],.7,p[1]] as V)} color="#8de5bb" lineWidth={3}/>}
      <mesh position={[incident.x,.5,incident.z]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[2,3,32]}/><meshBasicMaterial color="#ff786a" side={THREE.DoubleSide}/></mesh>
      <Html position={[incident.x,5,incident.z]} center zIndexRange={[20,0]}><div className="map-callout">Incident location</div></Html>
    </>}
    {selectedIssue && <>
      {plannerLegs?.filter(l=>selectedIssue.resident_ids.includes(l.resident_id) && l.slot===selectedIssue.slot && l.path.length>1)
        .map(l=><Line key={l.resident_id} points={l.path.map(p=>[p[0],.7,p[1]] as V)} color="#87dfbb" lineWidth={3}/>)}
      {selectedIssue.kind==="flood" && <mesh position={[selectedIssue.x,.36,selectedIssue.z]} rotation={[-Math.PI/2,0,0]}>
        <circleGeometry args={[4,32]}/><meshBasicMaterial color="#62bcd8" transparent opacity={.45}/></mesh>}
    </>}
    {story?.observation && <>
      {story.observation.usual_route.length>1 && <Line points={story.observation.usual_route.map(p=>[p[0],.72,p[1]] as V)} color="#ff846c" lineWidth={4} dashed dashSize={1.5} gapSize={1}/>}
      {story.observation.route.length>1 && <Line points={story.observation.route.map(p=>[p[0],.82,p[1]] as V)} color="#67e4bd" lineWidth={4}/>}
      <mesh position={[story.observation.x,.88,story.observation.z]} rotation={[-Math.PI/2,0,0]}>
        <ringGeometry args={[3.2,4.1,48]}/><meshBasicMaterial color="#ff846c" side={THREE.DoubleSide}/>
      </mesh>
      <Html position={[story.observation.x,5,story.observation.z]} center zIndexRange={[15,0]}>
        <div className="map-event-label"><b>{story.role==="environment"?"Street condition":story.role==="equity"?"Access impact":story.role==="mobility"?"Travel impact":"Encounter"}</b>
          <span>{story.observation.location}</span>
          {story.role==="environment" && story.observation.kind==="flood" && <span>{Math.round(Number(story.observation.facts.water_depth_m)*1000)} mm modeled water</span>}
          {story.role==="environment" && story.observation.kind==="width" && <span>{String(story.observation.facts.width_m)} m lane width</span>}
        </div>
      </Html>
    </>}
    {deployed && (!layer || layer==="residents" || layer==="movement" || layer==="accessibility" || !!story || layer==="issues" || layer==="verified") && sim.residents.map((r,i) => <Human key={r.id} resident={r} index={i} selected={selected===r.id || story?.observation?.resident_id===r.id} showName={showNames} showActivity={showActivities} onSelect={() => onSelect(r.id)} animate={animate} life={plannerLegs && dayMinute !== undefined ? plannerLife(plannerLegs,r.id,dayMinute) : daily && dayMinute !== undefined ? dailyState(daily,r.id,dayMinute) : undefined}/>)}
    {issues?.filter(i=>i.id!==story?.observation?.issue_id && (showReports || layer==="issues" || layer==="verified" && i.status==="verified" || selected===i.id)).map(i=>
      <group key={i.id} position={[i.x,.6,i.z]} onClick={e=>{e.stopPropagation();onSelect(i.id);}}>
        <mesh rotation={[-Math.PI/2,0,0]}><ringGeometry args={[2.2,3,40]}/><meshBasicMaterial color={i.status==="verified"?"#87dfbb":"#ff9577"} side={THREE.DoubleSide}/></mesh>
        <mesh position={[0,2,0]}><sphereGeometry args={[.7,16,12]}/><meshStandardMaterial color={i.status==="verified"?"#87dfbb":"#ff9577"}/></mesh>
        {selected===i.id && <Html position={[0,4,0]} center><div className="map-callout">{i.title}</div></Html>}
      </group>)}
    {layer==="facilities" && city.buildings.filter(b=>/school|clinic|health|hospital|market/i.test(b.kind+" "+b.name)).map(b=>
      <Html key={b.id} position={[b.x,b.floors*b.floor_h+2,b.z]} center><button className="map-callout" onClick={()=>onSelect(b.id)}>{b.name}</button></Html>)}
    {layer==="movement" && plannerLegs?.filter(l=>dayMinute!==undefined && l.start<=dayMinute && l.arrival>=dayMinute && l.path.length>1).map(l=>
      <Line key={l.resident_id} points={l.path.map(p=>[p[0],.6,p[1]] as V)} color="#87dfbb" lineWidth={2}/>)}
    {layer==="accessibility" && sim.roads.filter(r=>r.flooded_ped || r.ambulance_width_fail).map(r=>{
      const a=city.nodes.find(n=>n.id===r.from), b=city.nodes.find(n=>n.id===r.to);
      return a && b ? <Line key={r.id} points={[[a.x,.65,a.z],[b.x,.65,b.z]]} color="#ff9577" lineWidth={5}/> : null;
    })}
    {changedAssets?.map(id=>{
      const road=sim.roads.find(r=>r.id===id);
      const cell=sim.drain_cells.find(c=>c.id===id);
      const a=road && city.nodes.find(n=>n.id===road.from), b=road && city.nodes.find(n=>n.id===road.to);
      const clinic=id==="CLINIC_001" && city.buildings.find(x=>/clinic|health/i.test(x.name));
      return <group key={id}>
        {a && b && <Line points={[[a.x,.8,a.z],[b.x,.8,b.z]]} color="#92efc2" lineWidth={6}/>}
        {a && b && road && <mesh position={[(a.x+b.x)/2,.78,(a.z+b.z)/2]} rotation={[0,Math.atan2(b.x-a.x,b.z-a.z),0]}>
          <boxGeometry args={[road.width_m+.8,.06,Math.hypot(b.x-a.x,b.z-a.z)]}/>
          <meshBasicMaterial color="#76dcb3" transparent opacity={.3} depthWrite={false}/>
        </mesh>}
        {cell && <mesh position={[cell.x,.65,cell.z]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[3,4,40]}/><meshBasicMaterial color="#92efc2" side={THREE.DoubleSide}/></mesh>}
        {clinic && <Html position={[clinic.x,clinic.floors*clinic.floor_h+3,clinic.z]} center><div className="map-callout">Updated clinic hours</div></Html>}
      </group>;
    })}
    {plannedAssets?.map(id=>{
      const road=sim.roads.find(r=>r.id===id);
      const cell=sim.drain_cells.find(c=>c.id===id);
      const a=road && city.nodes.find(n=>n.id===road.from), b=road && city.nodes.find(n=>n.id===road.to);
      const clinic=id==="CLINIC_001" ? city.buildings.find(x=>x.id===id) : undefined;
      return <group key={id}>
        {a && b && <Line points={[[a.x,.84,a.z],[b.x,.84,b.z]]} color="#f5c17b" lineWidth={5} dashed dashSize={1.5} gapSize={1}/>}
        {a && b && road && <mesh position={[(a.x+b.x)/2,.79,(a.z+b.z)/2]} rotation={[0,Math.atan2(b.x-a.x,b.z-a.z),0]}>
          <boxGeometry args={[road.width_m+.8,.06,Math.hypot(b.x-a.x,b.z-a.z)]}/>
          <meshBasicMaterial color="#f5c17b" transparent opacity={.25} depthWrite={false}/>
        </mesh>}
        {cell && <mesh position={[cell.x,.85,cell.z]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[3,4,40]}/><meshBasicMaterial color="#f5c17b" side={THREE.DoubleSide}/></mesh>}
        {clinic && <Html position={[clinic.x,clinic.floors*clinic.floor_h+3,clinic.z]} center><div className="map-event-label"><b>Planned change</b><span>Clinic hours</span></div></Html>}
      </group>;
    })}
    <Focus city={city} sim={sim} selected={selected} reset={reset} position={selectedPosition} issues={issues} focusKey={focusKey} story={story} fitAssets={plannedAssets || changedAssets} follow={follow}/>
  </>;
}
export function CityScene(props: Parameters<typeof Scene>[0]) {
  return <Canvas shadows frameloop="demand" camera={{position:[105,115,148], fov:42, near:1, far:1000}} dpr={[1,1.25]} gl={{alpha:true}} onCreated={({gl}) => gl.setClearColor("#7486a7",0)}>
    <Scene {...props}/>
  </Canvas>;
}
