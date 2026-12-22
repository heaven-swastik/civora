import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { ArchEnvironment } from "./ArchBuildings";
import type { MasterplanData, MPResident, SimSnapshot } from "./types";

type V = [number, number, number];
function Oval({ at, size, color }: { at: V; size: V; color: string }) {
  return <mesh position={at} scale={size} castShadow><sphereGeometry args={[1, 14, 12]}/><meshStandardMaterial color={color} roughness={0.75}/></mesh>;
}
const skins = ["#b97851", "#d49a70", "#995f43", "#c78c62", "#ad704c"];
function Human({ resident: r, index, selected, onSelect, animate }: {
  resident: MPResident; index: number; selected: boolean; onSelect: () => void; animate: boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null), rightLeg = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null), rightArm = useRef<THREE.Group>(null);
  const phase = useRef(index * 0.17);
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
  useFrame((_, dt) => {
    const g = root.current;
    if (!g || !points.length) return;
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
  if (r.mode === "ambulance") return <group position={[points[0]?.[0] || 0, .4, points[0]?.[1] || 0]} onClick={e => {e.stopPropagation(); onSelect();}}>
    <mesh position={[0, 1.2, 0]} castShadow><boxGeometry args={[2, 2, 4]}/><meshStandardMaterial color="#f5eee7"/></mesh>
    <mesh position={[0, 1.35, 0]}><boxGeometry args={[2.04,.32,4.05]}/><meshStandardMaterial color="#d65445"/></mesh>
    <mesh position={[0,2.25,1]}><boxGeometry args={[.8,.22,.4]}/><meshStandardMaterial color="#f06b51"/></mesh>
  </group>;
  return <group ref={root} onClick={e => {e.stopPropagation(); onSelect();}} onPointerOver={() => {document.body.style.cursor = "pointer";}} onPointerOut={() => {document.body.style.cursor = "";}}>
    <group scale={child ? .76 : 1}>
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

function Focus({ city, sim, selected, reset }: { city: MasterplanData; sim: SimSnapshot; selected: string | null; reset: number }) {
  const { camera } = useThree();
  const controls = useRef<any>(null);
  const goal = useRef<{p: THREE.Vector3; t: THREE.Vector3} | null>(null);
  useEffect(() => {
    const r = sim.residents.find(x => x.id === selected);
    const b = city.buildings.find(x => x.id === selected);
    const c = sim.drain_cells.find(x => x.id === selected);
    const road = sim.roads.find(x => x.id === selected);
    const node = city.nodes.find(x => x.id === road?.from);
    const index = r ? sim.residents.findIndex(x => x.id === r.id) : 0;
    const point = r?.active_path?.[0] ? {x:r.active_path[0][0]+((index%4)-1.5)*.55, z:r.active_path[0][1]+(Math.floor(index/4)-1)*.5} : b || c || node;
    goal.current = point && selected ? {
      p:new THREE.Vector3(point.x+(r?4:24), r?4:20, point.z+(r?6:28)),
      t:new THREE.Vector3(point.x, r?1.05:1, point.z)
    } :
      {p:new THREE.Vector3(145,160,205), t:new THREE.Vector3(0,0,0)};
  }, [city, sim, selected, reset]);
  useFrame((_,dt) => {
    if (!goal.current || !controls.current) return;
    const f = 1-Math.exp(-Math.min(dt,.05)*5);
    camera.position.lerp(goal.current.p,f); controls.current.target.lerp(goal.current.t,f); controls.current.update();
    if (camera.position.distanceTo(goal.current.p)<.12) goal.current = null;
  });
  return <OrbitControls ref={controls} makeDefault enableDamping minDistance={2} maxDistance={420} maxPolarAngle={Math.PI/2.08} onStart={() => {goal.current=null;}}/>;
}

function Scene({ city, sim, selected, onSelect, animate, minute, reset }: {
  city: MasterplanData; sim: SimSnapshot; selected: string | null; onSelect: (id: string) => void; animate: boolean; minute: number; reset: number;
}) {
  const snap = sim.water_timeline.filter(s => s.minute <= minute).at(-1) || sim.water_timeline[0];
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
    {selected && sim.residents.find(r => r.id === selected)?.active_path.length! > 1 &&
      <Line points={sim.residents.find(r => r.id === selected)!.active_path.map(p => [p[0],.55,p[1]] as V)} color="#ffd9a0" lineWidth={3}/>}
    {sim.residents.map((r,i) => <Human key={r.id} resident={r} index={i} selected={selected===r.id} onSelect={() => onSelect(r.id)} animate={animate}/>)}
    <Focus city={city} sim={sim} selected={selected} reset={reset}/>
  </>;
}
export function CityScene(props: Parameters<typeof Scene>[0]) {
  return <Canvas shadows camera={{position:[145,160,205], fov:42, near:1, far:1000}} dpr={[1,1.5]} gl={{alpha:true}} onCreated={({gl}) => gl.setClearColor("#7486a7",0)}>
    <Scene {...props}/>
  </Canvas>;
}
