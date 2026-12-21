import React, { useMemo, useRef } from "react";
import { Html, OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  STORY_RESIDENTS,
  WORLD_PLACES,
  computeTarget,
  type StoryResident,
  type WorldPlace,
} from "./castData";
import { VoxelHuman } from "./VoxelHuman";
import type { TimeSlot, WeatherMode } from "../types/contract";

interface WorldProps {
  timeSlot: TimeSlot;
  weatherMode: WeatherMode;
  clinic24x7Fixed: boolean;
  selectedId: string | null;
  followMode: boolean;
  thoughts: Record<string, string>;
  onSelectResident: (res: StoryResident) => void;
}

const Tree: React.FC<{ x: number; z: number; h?: number }> = ({ x, z, h = 1.6 }) => (
  <group position={[x, 0, z]}>
    <mesh position={[0, h / 2, 0]} castShadow>
      <boxGeometry args={[0.42, h, 0.42]} />
      <meshLambertMaterial color="#78350f" />
    </mesh>
    <mesh position={[0, h + 0.65, 0]} castShadow>
      <boxGeometry args={[1.6, 1.3, 1.6]} />
      <meshLambertMaterial color="#15803d" />
    </mesh>
    <mesh position={[0, h + 1.45, 0]}>
      <boxGeometry args={[1.0, 0.7, 1.0]} />
      <meshLambertMaterial color="#22c55e" />
    </mesh>
  </group>
);

const StreetLamp: React.FC<{ x: number; z: number; isNight: boolean }> = ({ x, z, isNight }) => (
  <group position={[x, 0, z]}>
    <mesh position={[0, 1.7, 0]}>
      <boxGeometry args={[0.14, 3.4, 0.14]} />
      <meshLambertMaterial color="#334155" />
    </mesh>
    <mesh position={[0, 3.45, 0]}>
      <boxGeometry args={[0.42, 0.25, 0.42]} />
      <meshBasicMaterial color={isNight ? "#fde68a" : "#94a3b8"} />
    </mesh>
    {isNight && <pointLight position={[0, 3.2, 0]} color="#fbbf24" intensity={10} distance={10} />}
  </group>
);

const BuildingBlock: React.FC<{
  place: WorldPlace;
  isNight: boolean;
  clinicClosed: boolean;
  clinicFixed: boolean;
}> = ({ place, isNight, clinicClosed, clinicFixed }) => {
  if (place.kind === "park") {
    return (
      <group position={[place.x, 0, place.z]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <boxGeometry args={[place.w, 0.08, place.d]} />
          <meshLambertMaterial color="#4ade80" />
        </mesh>
        {/* Pond inside Behala Park */}
        <mesh position={[0.4, 0.09, 0.2]}>
          <boxGeometry args={[2.3, 0.04, 1.8]} />
          <meshLambertMaterial color="#38bdf8" />
        </mesh>
        <Tree x={-1.7} z={-1.2} h={1.2} />
        <Tree x={-1.5} z={1.3} h={1.0} />
        <Html position={[0, 1.6, 0]} center distanceFactor={28} zIndexRange={[1, 10]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded bg-emerald-950/90 px-2 py-0.5 text-[10px] font-bold text-emerald-200 shadow">
            {place.label}
          </div>
        </Html>
      </group>
    );
  }

  const wallCol = place.kind === "clinic" && clinicClosed ? "#64748b" : place.color;
  const roofCol = place.kind === "clinic" && clinicFixed ? "#16a34a" : place.roofColor;
  const winGlow = isNight && !clinicClosed;

  return (
    <group position={[place.x, 0, place.z]}>
      <mesh position={[0, place.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[place.w, place.h, place.d]} />
        <meshLambertMaterial color={wallCol} />
      </mesh>
      {/* Roof slab */}
      <mesh position={[0, place.h + 0.22, 0]} castShadow>
        <boxGeometry args={[place.w + 0.4, 0.44, place.d + 0.4]} />
        <meshLambertMaterial color={roofCol} />
      </mesh>
      {/* Medical Cross on Hospital / Clinic */}
      {(place.kind === "hospital" || place.kind === "clinic") && (
        <group position={[0, place.h + 0.9, 0]}>
          <mesh><boxGeometry args={[0.9, 0.28, 0.22]} /><meshBasicMaterial color={clinicClosed ? "#475569" : "#ef4444"} /></mesh>
          <mesh><boxGeometry args={[0.28, 0.9, 0.22]} /><meshBasicMaterial color={clinicClosed ? "#475569" : "#ef4444"} /></mesh>
        </group>
      )}
      {/* Windows (glow warmly at night when open!) */}
      {[-1.1, 0, 1.1].map((wx) => (
        <mesh key={wx} position={[wx, place.h * 0.58, place.z < 0 ? place.d / 2 + 0.03 : -place.d / 2 - 0.03]}>
          <boxGeometry args={[0.58, 0.62, 0.05]} />
          <meshBasicMaterial color={winGlow ? "#fef08a" : "#334155"} />
        </mesh>
      ))}
      {/* Door */}
      <mesh position={[0, 0.65, place.z < 0 ? place.d / 2 + 0.03 : -place.d / 2 - 0.03]}>
        <boxGeometry args={[0.75, 1.3, 0.06]} />
        <meshLambertMaterial color={clinicClosed ? "#1e293b" : "#451a03"} />
      </mesh>

      <Html position={[0, place.h + (place.kind === "hospital" ? 2.0 : 1.35), 0]} center distanceFactor={30} zIndexRange={[1, 10]} style={{ pointerEvents: "none" }}>
        <div className="flex flex-col items-center whitespace-nowrap">
          <span
            className={`rounded px-2 py-0.5 text-[10px] font-extrabold shadow-lg ${
              place.kind === "clinic" && clinicClosed
                ? "border border-red-400 bg-red-950/95 text-red-200"
                : place.kind === "clinic" && clinicFixed
                ? "border border-emerald-400 bg-emerald-950/95 text-emerald-200"
                : place.kind === "hospital"
                ? "border border-teal-400 bg-teal-950/95 text-teal-100"
                : "bg-slate-950/90 text-slate-100"
            }`}
          >
            {place.label}
          </span>
          <span className="mt-0.5 rounded bg-slate-900/80 px-1.5 text-[8.5px] font-semibold text-slate-300">
            {place.kind === "clinic" && clinicClosed
              ? "CLOSED (opens 10:30)"
              : place.kind === "clinic" && clinicFixed
              ? "✓ UPGRADED 24×7 OPEN!"
              : place.sublabel}
          </span>
        </div>
      </Html>
    </group>
  );
};

const MovingAmbulance: React.FC<{ blocked: boolean }> = ({ blocked }) => {
  const ref = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    if (blocked) {
      // Flashing stuck inside narrow monsoon lane!
      ref.current.position.set(1.2 + Math.sin(t * 14) * 0.04, 0, -2.1);
    } else {
      ref.current.position.set(((t * 4.5) % 36) - 18, 0, -1.6);
    }
    if (lightRef.current) {
      (lightRef.current.material as THREE.MeshBasicMaterial).color.set(
        Math.floor(t * 6) % 2 === 0 ? "#ef4444" : "#3b82f6"
      );
    }
  });
  return (
    <group ref={ref} position={[0, 0, -1.6]}>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[2.5, 1.15, 1.3]} />
        <meshLambertMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, 0.75, 0.66]}>
        <boxGeometry args={[1.4, 0.22, 0.04]} />
        <meshBasicMaterial color="#ef4444" />
      </mesh>
      <mesh ref={lightRef} position={[0.4, 1.4, 0]}>
        <boxGeometry args={[0.35, 0.22, 0.6]} />
        <meshBasicMaterial color="#ef4444" />
      </mesh>
      {blocked && (
        <Html position={[0, 2.25, 0]} center distanceFactor={25} zIndexRange={[5, 14]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded border border-red-400 bg-red-950/95 px-2 py-0.5 text-[9.5px] font-bold text-red-100 shadow-lg">
            🚨 Ambulance Blocked (Narrow Lane!)
          </div>
        </Html>
      )}
    </group>
  );
};

const MonsoonRain: React.FC = () => {
  const count = 420;
  const ref = useRef<THREE.InstancedMesh>(null);
  const drops = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 44,
        y: Math.random() * 18,
        z: (Math.random() - 0.5) * 32,
        speed: 14 + Math.random() * 8,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      drops[i].y -= drops[i].speed * dt;
      if (drops[i].y < 0) drops[i].y = 18;
      dummy.position.set(drops[i].x, drops[i].y, drops[i].z);
      dummy.scale.set(0.05, 0.85, 0.05);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#93c5fd" transparent opacity={0.55} />
    </instancedMesh>
  );
};

const CameraFollower: React.FC<{
  selectedId: string | null;
  followMode: boolean;
  posRegistry: React.MutableRefObject<Record<string, THREE.Vector3>>;
  controlsRef: React.RefObject<any>;
}> = ({ selectedId, followMode, posRegistry, controlsRef }) => {
  const { camera } = useThree();
  useFrame((_, rawDelta) => {
    if (!followMode || !selectedId) return;
    const p = posRegistry.current[selectedId];
    if (!p || !controlsRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    controlsRef.current.target.lerp(new THREE.Vector3(p.x, 1.2, p.z), dt * 4.5);
    camera.position.lerp(new THREE.Vector3(p.x + 6.5, 8.0, p.z + 9.5), dt * 3.2);
  });
  return null;
};

export const BehalaVoxelWorld: React.FC<WorldProps> = ({
  timeSlot,
  weatherMode,
  clinic24x7Fixed,
  selectedId,
  followMode,
  thoughts,
  onSelectResident,
}) => {
  const posRegistry = useRef<Record<string, THREE.Vector3>>({});
  const controlsRef = useRef<any>(null);

  const isNight = timeSlot === "night";
  const isEvening = timeSlot === "evening_peak";
  const clinicClosed = (isNight || isEvening) && !clinic24x7Fixed;
  const skyColor =
    isNight ? "#0b1120" : weatherMode === "monsoon_rain" ? "#475569" : weatherMode === "heatwave" ? "#f59e0b" : isEvening ? "#fb923c" : "#bae6fd";
  const sunIntensity = isNight ? 0.35 : weatherMode === "monsoon_rain" ? 0.75 : 1.55;
  const weatherSlow = weatherMode === "monsoon_rain" ? 0.65 : weatherMode === "heatwave" ? 0.78 : 1.0;

  return (
    <>
      <color attach="background" args={[skyColor]} />
      <fog attach="fog" args={[skyColor, 38, 78]} />

      <ambientLight intensity={isNight ? 0.42 : 0.78} color={isNight ? "#93c5fd" : "#ffffff"} />
      <directionalLight
        position={[isNight ? -12 : 16, isNight ? 18 : 22, 14]}
        intensity={sunIntensity}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />

      {/* Grass Voxel Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[52, 38]} />
        <meshLambertMaterial color={isNight ? "#14532d" : weatherMode === "heatwave" ? "#a3a355" : "#4d7c0f"} />
      </mesh>

      {/* Main Arterial Road (NH12 / Diamond Harbour Rd) */}
      <mesh position={[0, 0.03, -1.6]} receiveShadow>
        <boxGeometry args={[48, 0.06, 5.4]} />
        <meshLambertMaterial color={weatherMode === "monsoon_rain" ? "#1e293b" : "#334155"} />
      </mesh>
      {/* Dashed center lane markings */}
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[-20 + i * 3.6, 0.07, -1.6]}>
          <boxGeometry args={[1.6, 0.02, 0.16]} />
          <meshBasicMaterial color="#e2e8f0" />
        </mesh>
      ))}

      {/* Narrow Monsoon-Prone Cross Lane (connects north-south homes to clinics) */}
      <mesh position={[0.8, 0.03, 0]} receiveShadow>
        <boxGeometry args={[2.8, 0.06, 26]} />
        <meshLambertMaterial color={weatherMode === "monsoon_rain" ? "#0369a1" : "#475569"} />
      </mesh>

      {/* Road Label */}
      <Html position={[-15.8, 0.5, -3.4]} center distanceFactor={28} zIndexRange={[1, 8]} style={{ pointerEvents: "none" }}>
        <div className="whitespace-nowrap rounded bg-slate-950/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
          NH12 / Diamond Harbour Rd
        </div>
      </Html>

      {/* Streetlamps (light up at night!) */}
      {[-15, -7, 1, 9, 16].map((lx) => (
        <StreetLamp key={lx} x={lx} z={-4.6} isNight={isNight || isEvening} />
      ))}

      {/* Decorative Behala Trees */}
      <Tree x={-19} z={-11} />
      <Tree x={-19} z={10} h={1.8} />
      <Tree x={1.2} z={-11.5} h={1.4} />
      <Tree x={19.5} z={-10} h={1.5} />
      <Tree x={20} z={2} h={1.7} />
      <Tree x={-18} z={1} h={1.4} />

      {/* 9 Labeled 3D Voxel Buildings */}
      {WORLD_PLACES.map((p) => (
        <BuildingBlock
          key={p.id}
          place={p}
          isNight={isNight}
          clinicClosed={p.kind === "clinic" && clinicClosed}
          clinicFixed={p.kind === "clinic" && clinic24x7Fixed}
        />
      ))}

      {/* Live Ambulance (blocked in narrow lane during Evening/Monsoon!) */}
      <MovingAmbulance blocked={weatherMode === "monsoon_rain" || isEvening} />

      {/* Monsoon 3D Rain Streaks */}
      {weatherMode === "monsoon_rain" && <MonsoonRain />}

      {/* 12 Named Living Residents */}
      {STORY_RESIDENTS.map((res) => {
        const tgt = computeTarget(res, timeSlot, weatherMode, clinic24x7Fixed);
        return (
          <VoxelHuman
            key={res.id}
            resident={res}
            targetX={tgt.x}
            targetZ={tgt.z}
            activity={tgt.activity}
            alert={tgt.alert}
            liveThought={thoughts[res.id]}
            selected={selectedId === res.id}
            weatherSlowFactor={weatherSlow}
            onSelect={(r) => onSelectResident(r)}
            posRegistry={posRegistry}
          />
        );
      })}

      <OrbitControls ref={controlsRef} maxPolarAngle={Math.PI / 2.18} minDistance={7} maxDistance={56} target={[0.5, 0.8, -0.5]} />
      <CameraFollower selectedId={selectedId} followMode={followMode} posRegistry={posRegistry} controlsRef={controlsRef} />
    </>
  );
};
