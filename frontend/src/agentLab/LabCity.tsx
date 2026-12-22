import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Line } from "@react-three/drei";
import { ArchEnvironment } from "../crash/ArchBuildings";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { MasterplanData, SimSnapshot } from "../crash/types";

function Walker({ path, color, onSelect }: { path: [number, number][]; color: string; onSelect: () => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const lengths = useMemo(() => {
    const out = [0];
    for (let i = 1; i < path.length; i++) out.push(out[i - 1] + Math.hypot(path[i][0] - path[i-1][0], path[i][1] - path[i-1][1]));
    return out;
  }, [path]);
  useFrame(({ clock }) => {
    if (!ref.current || !path.length) return;
    const total = lengths[lengths.length - 1];
    const d = total ? (clock.elapsedTime * 3) % total : 0;
    let i = 1;
    while (i < lengths.length - 1 && lengths[i] < d) i++;
    const a = path[Math.max(0, i - 1)], b = path[Math.min(i, path.length - 1)];
    const f = ((lengths[i] || 0) - lengths[i-1]) ? (d - lengths[i-1]) / (lengths[i] - lengths[i-1]) : 0;
    ref.current.position.set(a[0] + (b[0]-a[0])*f, 2, a[1] + (b[1]-a[1])*f);
  });
  return <mesh ref={ref} onClick={e => { e.stopPropagation(); onSelect(); }}><sphereGeometry args={[1.1, 10, 10]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} /></mesh>;
}

function Scene({ city, sim, selected, onSelect }: { city: MasterplanData; sim: SimSnapshot | null; selected: string | null; onSelect: (id: string) => void }) {
  const nodes = useMemo(() => Object.fromEntries(city.nodes.map(n => [n.id, n])), [city]);
  return <>
    <ambientLight intensity={1.5} />
    <directionalLight position={[40, 100, 30]} intensity={2.1} />
    <ArchEnvironment buildings={city.buildings} plaza={city.plaza} nodes={city.nodes}
      roads={sim?.roads || city.roads} isNight={sim?.time_of_day === "night"}
      wetness={sim?.rain_mm_hr ? Math.min(1, sim.rain_mm_hr / 100) : 0}
      clinicOpen={sim?.metrics.clinic_open ?? true}
      retentionApproved={!!sim?.preset_visuals.retention_park} retentionGhost={false}
      boardwalkApproved={!!sim?.preset_visuals.boardwalk_enabled} boardwalkGhost={false}
      corridorApproved={!!sim?.preset_visuals.elevated_corridor} corridorGhost={false}
      selectedId={selected} onSelectBuilding={b => onSelect(b.id)} onSelectRoad={r => onSelect(r.id)} />
    {(sim?.drain_cells || []).filter(c => c.water_depth_m > .04).map(c => <mesh key={c.id} position={[c.x, .31, c.z]} rotation={[-Math.PI/2,0,0]} onClick={e => { e.stopPropagation(); onSelect(c.id); }}>
      <circleGeometry args={[Math.max(3, Math.min(13, c.radius_m || 6)), 32]} />
      <meshStandardMaterial color="#45c8ed" transparent opacity={.65} />
    </mesh>)}
    {(sim?.residents || []).filter(r => r.active_path.length > 1).map(r => <group key={r.id}>
      {selected === r.id && <Line points={r.active_path.map(p => [p[0], 1, p[1]] as [number,number,number])} color="#5af5d1" lineWidth={3} />}
      <Walker path={r.active_path} color={r.color || "#ffce77"} onSelect={() => onSelect(r.id)} />
    </group>)}
    <OrbitControls makeDefault maxPolarAngle={Math.PI/2.1} minDistance={55} maxDistance={320} target={[0,0,0]} />
  </>;
}

export function LabCity({ city, sim, selected, onSelect }: { city: MasterplanData; sim: SimSnapshot | null; selected: string | null; onSelect: (id: string) => void }) {
  return <Canvas camera={{ position: [145, 160, 205], fov: 42, near: 1, far: 1000 }} onCreated={({ gl }) => { gl.setClearColor("#182c35"); }}>
    <Scene city={city} sim={sim} selected={selected} onSelect={onSelect} />
  </Canvas>;
}

