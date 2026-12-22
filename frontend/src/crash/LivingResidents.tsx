import React, { useMemo, useRef } from "react";
import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { MPIncident, MPResident } from "./types";

export interface ThoughtBubble {
  action: string;
  quote: string;
  reported: boolean;
  provider: string;
}

interface Props {
  residents: MPResident[];
  activeIncident: MPIncident | null;
  selectedResidentId: string | null;
  followedResidentId?: string | null;
  followedThought?: ThoughtBubble | null;
  actionOverrides?: Record<string, string>;
  livePosRef?: React.MutableRefObject<Record<string, [number, number]>>;
  confirmedIds?: string[];
  onSelectResident: (r: MPResident) => void;
  simPlaying: boolean;
  simSpeed: number;
}

function samplePolyline(pts: Array<[number, number]>, t: number): { x: number; z: number; yaw: number; moving: boolean } {
  if (!pts.length) return { x: 0, z: 0, yaw: 0, moving: false };
  if (pts.length === 1) return { x: pts[0][0], z: pts[0][1], yaw: 0, moving: false };
  const clamped = ((t % 1) + 1) % 1;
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

function shortTag(r: MPResident): string {
  if (r.mode === "ambulance") return "AMB-01";
  if (r.id === "R-008") return "Dr. Bose";
  return r.name.split(" ")[0];
}

const SmoothHuman: React.FC<{
  r: MPResident;
  index: number;
  selected: boolean;
  isFollowed: boolean;
  thought?: ThoughtBubble | null;
  llmAction?: string;
  livePosRef?: React.MutableRefObject<Record<string, [number, number]>>;
  isConfirmed: boolean;
  simPlaying: boolean;
  simSpeed: number;
  onSelect: () => void;
}> = ({ r, index, selected, isFollowed, thought, llmAction, livePosRef, isConfirmed, simPlaying, simSpeed, onSelect }) => {
  const grp = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const haloRing = useRef<THREE.Mesh>(null);
  const phase = useRef(index * 0.13);
  const isChild = r.mobility === "child_assisted";
  const isSenior = r.mobility === "slow_cane" || r.mobility === "wheelchair_or_slow" || r.mobility === "standard_senior";
  const isMaternal = r.mobility === "maternal_priority";
  const isMedic = r.id === "R-008" || r.id === "R-012";
  const isMerchant = r.id === "R-011" || r.id === "R-013";
  const scale = isChild ? 0.98 : (r.height / 1.65) * 1.18;
  const haltedByMind = llmAction === "CANCEL_TRIP" || llmAction === "DELAY_DEPARTURE";

  const offset = useMemo(() => ({
    ox: ((index % 5) - 2) * 0.65,
    oz: (Math.floor(index / 5) - 1) * 0.65,
  }), [index]);

  useFrame(({ clock }, rawDt) => {
    const g = grp.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const pts = r.active_path && r.active_path.length ? r.active_path : r.normal_path;

    // PHYSICAL CONSEQUENCE: CANCEL_TRIP / DELAY_DEPARTURE actually halts the 3D character!
    if (simPlaying && pts.length > 1 && r.status !== "CUT_OFF" && !haltedByMind) {
      const rate = (r.mode === "ambulance" ? 0.055 : 0.024 * (r.walk_speed_mps / 1.3)) * simSpeed;
      phase.current = (phase.current + dt * rate) % 1;
    }

    const pos = llmAction === "CANCEL_TRIP" && pts.length > 0
      ? { x: pts[0][0], z: pts[0][1], yaw: 0, moving: false }
      : samplePolyline(pts, phase.current);
    const px = pos.x + offset.ox;
    const pz = pos.z + offset.oz;
    const bob = pos.moving && simPlaying && r.status !== "CUT_OFF" && !haltedByMind ? Math.abs(Math.sin(clock.getElapsedTime() * 7 + index)) * 0.08 : 0;
    g.position.set(px, bob, pz);
    g.rotation.y = pos.yaw;
    if (livePosRef) {
      livePosRef.current[r.id] = [px, pz];
    }

    if (beacon.current) {
      beacon.current.rotation.y = clock.getElapsedTime() * 8;
      (beacon.current.material as THREE.MeshBasicMaterial).color.set(
        Math.floor(clock.getElapsedTime() * 6) % 2 === 0 ? "#ef4444" : "#38bdf8"
      );
    }
    if (haloRing.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 4.5 + index) * 0.16;
      haloRing.current.scale.set(pulse, pulse, 1);
    }
  });

  if (r.mode === "ambulance") {
    return (
      <group ref={grp} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
        <mesh position={[0, 1.05, 0]} castShadow>
          <boxGeometry args={[2.15, 1.72, 4.45]} />
          <meshStandardMaterial color="#f5f3ee" roughness={0.32} metalness={0.12} />
        </mesh>
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[2.2, 0.34, 3.65]} />
          <meshBasicMaterial color="#e8503a" />
        </mesh>
        <mesh position={[0, 1.35, 1.65]}>
          <boxGeometry args={[1.78, 0.68, 1.22]} />
          <meshStandardMaterial color="#1f2937" roughness={0.18} metalness={0.35} />
        </mesh>
        <mesh ref={beacon} position={[0, 2.04, 1.15]}>
          <boxGeometry args={[0.92, 0.25, 0.4]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
        {[[-0.95, 0.36, 1.4], [0.95, 0.36, 1.4], [-0.95, 0.36, -1.4], [0.95, 0.36, -1.4]].map((wp, wi) => (
          <mesh key={wi} position={wp as [number, number, number]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.38, 0.38, 0.26, 12]} />
            <meshStandardMaterial color="#ffffff" roughness={0.8} />
          </mesh>
        ))}
        {/* Tiny permanent name badge OR expanded thought bubble when followed */}
        <Html position={[0, 2.95, 0]} center distanceFactor={isFollowed || selected ? 38 : 68} zIndexRange={[18, 30]} style={{ pointerEvents: "none" }}>
          {(selected || isFollowed) && thought ? (
            <div className={`w-[265px] rounded-xl border px-3 py-2 shadow-2xl backdrop-blur-md ${thought.reported ? "border-[#e8503a]/80 bg-[#ffffff]/90" : "border-[#2f4bd8]/80 bg-[#ffffff]/90"}`}>
              <div className="flex items-center justify-between font-mono text-[9.5px] font-bold text-white">
                <span>🚑 AMB-01 · {r.name}</span>
                {thought.reported && <span className="rounded bg-[#e8503a] px-1.5 py-0.5 text-[7px] text-[#fff]">SOS</span>}
              </div>
              <div className="mt-0.5 font-mono text-[8px] font-bold text-[#2a3fb8]">{thought.action}</div>
              <div className="mt-1 text-[10px] leading-snug text-[#1b2559]">“{thought.quote}”</div>
              <div className="mt-1 font-mono text-[7.5px] text-[#1b2559]/55">{thought.provider}</div>
            </div>
          ) : (
            <div className="whitespace-nowrap rounded-full border border-[#ef4444]/60 bg-[#ffffff]/90 px-2 py-0.5 font-mono text-[8px] font-bold text-[#b8321f] shadow">
              AMB-01
            </div>
          )}
        </Html>
      </group>
    );
  }

  const ringColor = isConfirmed
    ? "#1f9e7a"
    : r.status === "CUT_OFF"
    ? "#e8503a"
    : r.status === "REROUTED"
    ? "#2f4bd8"
    : selected || isFollowed
    ? "#12795d"
    : null;

  return (
    <group
      ref={grp}
      scale={[scale, scale, scale]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Status Halo Ring */}
      {ringColor && (
        <mesh ref={haloRing} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
          <ringGeometry args={[0.68, 0.98, 28]} />
          <meshBasicMaterial color={ringColor} transparent opacity={0.92} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Lower Body / Coat (distinct shape per archetype!) */}
      <mesh position={[0, 0.65, 0]} castShadow>
        {isMaternal ? (
          <coneGeometry args={[0.42, 1.3, 14]} />
        ) : (
          <cylinderGeometry args={[isSenior ? 0.28 : 0.24, isMedic ? 0.36 : 0.33, 1.15, 14]} />
        )}
        <meshStandardMaterial color={isMedic ? "#f1f5f9" : r.coat} roughness={0.68} />
      </mesh>

      {/* Torso */}
      <mesh position={[0, isSenior ? 1.32 : 1.38, isSenior ? 0.06 : 0]} rotation={[isSenior ? 0.14 : 0, 0, 0]} castShadow>
        <capsuleGeometry args={[isMaternal ? 0.33 : 0.28, isChild ? 0.42 : 0.52, 8, 14]} />
        <meshStandardMaterial color={isMedic ? "#f8fafc" : r.color} roughness={0.58} />
      </mesh>

      {/* Head */}
      <mesh position={[0, isSenior ? 1.92 : 2.02, isSenior ? 0.1 : 0]} castShadow>
        <sphereGeometry args={[isChild ? 0.29 : 0.26, 16, 16]} />
        <meshStandardMaterial color="#d8ad8a" roughness={0.55} />
      </mesh>

      {/* Hair / Cap / Archetype Silhouette Props */}
      <mesh position={[0, isSenior ? 2.01 : 2.11, isSenior ? 0.08 : -0.02]}>
        <sphereGeometry args={[isChild ? 0.285 : 0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color={isSenior ? "#d6dbe0" : isChild ? "#f59e0b" : "#1f1c19"} roughness={0.82} />
      </mesh>

      {/* STUDENT: Bright Yellow School Backpack */}
      {isChild && (
        <mesh position={[0, 1.32, -0.34]} castShadow>
          <boxGeometry args={[0.42, 0.52, 0.24]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.55} />
        </mesh>
      )}

      {/* SENIOR: Walking Cane */}
      {isSenior && (
        <mesh position={[0.42, 0.65, 0.28]} rotation={[0.12, 0, -0.08]} castShadow>
          <cylinderGeometry args={[0.04, 0.035, 1.3, 8]} />
          <meshStandardMaterial color="#5c4033" roughness={0.75} />
        </mesh>
      )}

      {/* MEDIC: Teal/Red Cross Badge */}
      {isMedic && (
        <group position={[0, 1.42, 0.28]}>
          <mesh>
            <boxGeometry args={[0.26, 0.08, 0.05]} />
            <meshBasicMaterial color={r.id === "R-008" ? "#e8503a" : "#1f9e7a"} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.08, 0.26, 0.05]} />
            <meshBasicMaterial color={r.id === "R-008" ? "#e8503a" : "#1f9e7a"} />
          </mesh>
        </group>
      )}

      {/* MATERNAL: Warm Gold Shoulder Sash / Halo */}
      {isMaternal && (
        <mesh position={[0, 1.55, 0]} rotation={[0.45, 0, 0.35]}>
          <torusGeometry args={[0.31, 0.06, 8, 20]} />
          <meshStandardMaterial color="#2a3fb8" roughness={0.4} />
        </mesh>
      )}

      {/* TRADER / MERCHANT: Brim Hat */}
      {isMerchant && (
        <mesh position={[0, 2.18, 0]} castShadow>
          <cylinderGeometry args={[0.42, 0.44, 0.08, 16]} />
          <meshStandardMaterial color="#8c6239" roughness={0.8} />
        </mesh>
      )}

      {/* COMMUTER: Messenger Bag */}
      {!isChild && !isSenior && !isMedic && !isMaternal && !isMerchant && (
        <mesh position={[0.33, 1.1, -0.05]} castShadow>
          <boxGeometry args={[0.16, 0.38, 0.36]} />
          <meshStandardMaterial color="#264653" roughness={0.6} />
        </mesh>
      )}

      {/* Clean label hygiene: always show full bubble on followed/selected; tiny pill only for disrupted/halted! */}
      {(selected || isFollowed || haltedByMind || r.status !== "CLEAR") && (
        <Html
          position={[0, 2.75, 0]}
          center
          distanceFactor={selected || isFollowed ? 38 : 74}
          zIndexRange={isFollowed || selected ? [22, 32] : [6, 14]}
          style={{ pointerEvents: "none" }}
        >
          {(selected || isFollowed) && thought ? (
            <div className={`w-[265px] rounded-xl border px-3 py-2 shadow-2xl backdrop-blur-md ${thought.reported ? "border-[#e8503a]/80 bg-[#ffffff]/90" : "border-white/25 bg-[#ffffff]/90"}`}>
              <div className="flex items-center justify-between gap-2 whitespace-nowrap font-mono text-[9.5px] font-bold text-white">
                <span>
                  <span style={{ color: r.color }}>●</span> {r.name}
                </span>
                {thought.reported && <span className="rounded bg-[#e8503a] px-1.5 py-0.5 text-[7px] text-[#fff]">REPORTED</span>}
              </div>
              <div className="mt-0.5 font-mono text-[8px] font-bold text-[#2a3fb8]">{thought.action}</div>
              <div className="mt-1 text-[10px] leading-snug text-[#1b2559]">“{thought.quote}”</div>
              <div className="mt-1 font-mono text-[7.5px] text-[#1b2559]/55">{thought.provider}</div>
            </div>
          ) : (
            <div className="flex items-center gap-1 whitespace-nowrap rounded-full border border-white/20 bg-[#ffffff]/80 px-1.5 py-0.5 font-mono text-[7.5px] font-bold text-white shadow">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: haltedByMind ? "#ef4444" : r.color }} />
              {shortTag(r)}{llmAction === "CANCEL_TRIP" ? " (HOME)" : llmAction === "DELAY_DEPARTURE" ? " (WAIT)" : ""}
            </div>
          )}
        </Html>
      )}
    </group>
  );
};

export const LivingResidents: React.FC<Props> = ({
  residents,
  activeIncident,
  selectedResidentId,
  followedResidentId,
  followedThought,
  actionOverrides,
  livePosRef,
  confirmedIds = [],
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
          isFollowed={followedResidentId === r.id}
          thought={followedResidentId === r.id ? followedThought : null}
          llmAction={actionOverrides?.[r.id]}
          livePosRef={livePosRef}
          isConfirmed={confirmedIds.includes(r.id)}
          simPlaying={simPlaying}
          simSpeed={simSpeed}
          onSelect={() => onSelectResident(r)}
        />
      ))}

      {blockedLinePts.length >= 2 && (
        <Line points={blockedLinePts} color="#e8503a" lineWidth={3.2} dashed dashSize={2.0} gapSize={1.2} />
      )}
      {detourLinePts.length >= 2 && (
        <Line points={detourLinePts} color="#1f9e7a" lineWidth={3.4} />
      )}

      {activeIncident && (
        <group position={[activeIncident.x, 0.25, activeIncident.z]}>
          <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.2, 3.85, 48]} />
            <meshBasicMaterial
              color={activeIncident.severity === "CRITICAL" ? "#e8503a" : "#2f4bd8"}
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
