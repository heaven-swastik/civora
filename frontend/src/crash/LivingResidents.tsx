import React, { useMemo, useRef } from "react";
import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { MPIncident, MPResident } from "./types";

interface Props {
  residents: MPResident[];
  activeIncident: MPIncident | null;
  selectedResidentId: string | null;
  onSelectResident: (r: MPResident) => void;
  simPlaying: boolean;
  simSpeed: number;
}

function samplePolyline(pts: Array<[number, number]>, t: number): { x: number; z: number; yaw: number; moving: boolean } {
  if (!pts.length) return { x: 0, z: 0, yaw: 0, moving: false };
  if (pts.length === 1) return { x: pts[0][0], z: pts[0][1], yaw: 0, moving: false };
  const clamped = ((t % 1) + 1) % 1;
  // Ping-pong along path so residents continuously traverse their daily corridor
  const u = clamped < 0.5 ? clamped * 2 : (1 - clamped) * 2;
  const segF = u * (pts.length - 1);
  const idx = Math.min(Math.floor(segF), pts.length - 2);
  const f = segF - idx;
  const ax = pts[idx][0], az = pts[idx][1];
  const bx = pts[idx + 1][0], bz = pts[idx + 1][1];
  return {
    x: ax + (bx - ax) * f,
    z: az + (bz - az) * f,
    yaw: Math.atan2(bx - ax, bz - az),
    moving: true,
  };
}

const SmoothHuman: React.FC<{
  r: MPResident;
  index: number;
  selected: boolean;
  isIncidentFocus: boolean;
  simPlaying: boolean;
  simSpeed: number;
  onSelect: () => void;
}> = ({ r, index, selected, isIncidentFocus, simPlaying, simSpeed, onSelect }) => {
  const grp = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const phase = useRef(index * 0.13);
  const scale = (r.height / 1.65) * 1.18; // Slightly scaled (~1.18×) so figures read cleanly from 45° aerial!

  const offset = useMemo(() => ({
    ox: ((index % 5) - 2) * 0.65,
    oz: (Math.floor(index / 5) - 1) * 0.65,
  }), [index]);

  useFrame(({ clock }, rawDt) => {
    const g = grp.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const pts = r.active_path && r.active_path.length ? r.active_path : r.normal_path;

    if (simPlaying && pts.length > 1 && r.status !== "CUT_OFF") {
      const rate = (r.mode === "ambulance" ? 0.065 : 0.028 * (r.walk_speed_mps / 1.3)) * simSpeed;
      phase.current = (phase.current + dt * rate) % 1;
    }

    const pos = samplePolyline(pts, phase.current);
    const bob = pos.moving && simPlaying && r.status !== "CUT_OFF" ? Math.abs(Math.sin(clock.getElapsedTime() * 8 + index)) * 0.08 : 0;
    g.position.set(pos.x + offset.ox, bob, pos.z + offset.oz);
    g.rotation.y = pos.yaw;

    if (beacon.current) {
      beacon.current.rotation.y = clock.getElapsedTime() * 8;
      (beacon.current.material as THREE.MeshBasicMaterial).color.set(
        Math.floor(clock.getElapsedTime() * 6) % 2 === 0 ? "#ef4444" : "#38bdf8"
      );
    }
  });

  if (r.mode === "ambulance") {
    return (
      <group ref={grp} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
        <mesh position={[0, 1.05, 0]} castShadow>
          <boxGeometry args={[2.1, 1.7, 4.4]} />
          <meshStandardMaterial color="#f0ede6" roughness={0.35} metalness={0.12} />
        </mesh>
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[2.15, 0.34, 3.6]} />
          <meshBasicMaterial color="#c0392b" />
        </mesh>
        <mesh position={[0, 1.35, 1.65]}>
          <boxGeometry args={[1.75, 0.68, 1.2]} />
          <meshStandardMaterial color="#1f2937" roughness={0.18} metalness={0.35} />
        </mesh>
        <mesh ref={beacon} position={[0, 2.02, 1.15]}>
          <boxGeometry args={[0.9, 0.24, 0.4]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
        {/* Wheels */}
        {[[-0.95, 0.36, 1.4], [0.95, 0.36, 1.4], [-0.95, 0.36, -1.4], [0.95, 0.36, -1.4]].map((wp, wi) => (
          <mesh key={wi} position={wp as [number, number, number]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.38, 0.38, 0.26, 12]} />
            <meshStandardMaterial color="#111317" roughness={0.8} />
          </mesh>
        ))}
        {(selected || isIncidentFocus) && (
          <Html position={[0, 3.1, 0]} center distanceFactor={62} zIndexRange={[15, 25]} style={{ pointerEvents: "none" }}>
            <div className="whitespace-nowrap rounded border border-[#d89b52]/70 bg-[#111317]/95 px-2 py-0.5 font-mono text-[9px] font-bold text-[#eae5da]">
              AMB-01 · {r.name}
            </div>
          </Html>
        )}
      </group>
    );
  }

  const ringColor = r.status === "CUT_OFF" ? "#c0392b" : r.status === "REROUTED" ? "#d89b52" : selected ? "#2a9d8f" : null;

  return (
    <group
      ref={grp}
      scale={[scale, scale, scale]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Subtle architectural status disc at feet */}
      {ringColor && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
          <ringGeometry args={[0.62, 0.85, 24]} />
          <meshBasicMaterial color={ringColor} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* Smooth cylindrical/capsule figure (architectural scale-model aesthetic, NOT voxels!) */}
      <mesh position={[0, 0.65, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.34, 1.15, 14]} />
        <meshStandardMaterial color={r.coat} roughness={0.72} />
      </mesh>
      <mesh position={[0, 1.38, 0]} castShadow>
        <capsuleGeometry args={[0.28, 0.52, 8, 14]} />
        <meshStandardMaterial color={r.color} roughness={0.62} />
      </mesh>
      <mesh position={[0, 2.02, 0]} castShadow>
        <sphereGeometry args={[0.26, 16, 16]} />
        <meshStandardMaterial color="#d8ad8a" roughness={0.58} />
      </mesh>
      {/* Subtle dark hair cap */}
      <mesh position={[0, 2.11, -0.02]}>
        <sphereGeometry args={[0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color="#1f1c19" roughness={0.85} />
      </mesh>

      {/* Show clean editorial callout ONLY on selected/focused resident */}
      {(selected || isIncidentFocus) && (
        <Html position={[0, 3.05, 0]} center distanceFactor={60} zIndexRange={[18, 28]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded border border-[#eae5da]/30 bg-[#111317]/95 px-2 py-0.5 font-mono text-[9px] font-bold text-[#eae5da] shadow-lg">
            <span className={r.status === "CUT_OFF" ? "text-[#ef4444]" : r.status === "REROUTED" ? "text-[#d89b52]" : "text-[#2a9d8f]"}>
              ●
            </span>{" "}
            {r.id} · {r.name.split(" ")[0].toUpperCase()}
          </div>
        </Html>
      )}
    </group>
  );
};

export const LivingResidents: React.FC<Props> = ({
  residents,
  activeIncident,
  selectedResidentId,
  onSelectResident,
  simPlaying,
  simSpeed,
}) => {
  const pulseRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!pulseRef.current) return;
    const s = 1 + Math.sin(clock.getElapsedTime() * 3.4) * 0.14;
    pulseRef.current.scale.set(s, s, 1);
  });

  const blockedLinePts = useMemo(
    () => (activeIncident?.blocked_path || []).map(([x, z]) => new THREE.Vector3(x, 0.42, z)),
    [activeIncident]
  );
  const detourLinePts = useMemo(
    () => (activeIncident?.detour_path || []).map(([x, z]) => new THREE.Vector3(x, 0.48, z)),
    [activeIncident]
  );

  return (
    <group name="DynamicResidentsAndRoutes">
      {residents.map((r, i) => (
        <SmoothHuman
          key={r.id}
          r={r}
          index={i}
          selected={selectedResidentId === r.id}
          isIncidentFocus={activeIncident?.resident_id === r.id}
          simPlaying={simPlaying}
          simSpeed={simSpeed}
          onSelect={() => onSelectResident(r)}
        />
      ))}

      {/* Crisp fine route overlay for ACTIVE Black-Box Incident (Red = blocked, Teal = safe detour!) */}
      {blockedLinePts.length >= 2 && (
        <Line points={blockedLinePts} color="#c0392b" lineWidth={3.2} dashed dashSize={2.0} gapSize={1.2} />
      )}
      {detourLinePts.length >= 2 && (
        <Line points={detourLinePts} color="#2a9d8f" lineWidth={3.4} />
      )}

      {/* Pulsing Amber Spatial Marker at Exact Incident Node */}
      {activeIncident && (
        <group position={[activeIncident.x, 0.25, activeIncident.z]}>
          <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.4, 4.1, 48]} />
            <meshBasicMaterial
              color={activeIncident.severity === "CRITICAL" ? "#c0392b" : "#d89b52"}
              transparent
              opacity={0.9}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 4.2, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 8.2, 8]} />
            <meshBasicMaterial color={activeIncident.severity === "CRITICAL" ? "#c0392b" : "#d89b52"} transparent opacity={0.7} />
          </mesh>
          <Html position={[0, 9.0, 0]} center distanceFactor={68} zIndexRange={[20, 30]} style={{ pointerEvents: "none" }}>
            <div className="whitespace-nowrap rounded border border-[#d89b52]/80 bg-[#111317]/95 px-3 py-1.5 font-mono text-[9.5px] font-bold tracking-wide text-[#eae5da] shadow-2xl">
              <div className="text-[#f0be7d]">{activeIncident.node_id} · {activeIncident.id}</div>
              {activeIncident.water_depth_m > 0 && (
                <div className="mt-0.5 text-[8.5px] text-[#cbd5e1]">
                  DEPTH {activeIncident.water_depth_m.toFixed(2)}M / LIMIT {activeIncident.threshold_m.toFixed(2)}M
                </div>
              )}
              {(!activeIncident.detour_path || activeIncident.detour_path.length < 2) && (
                <div className="mt-0.5 text-[8.5px] text-[#f87171]">✕ NO PASSABLE DETOUR</div>
              )}
            </div>
          </Html>
        </group>
      )}
    </group>
  );
};
