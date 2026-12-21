import React, { useMemo, useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getArchTextures } from "./textures";
import type { MPBuilding, MPNode, MPRoad } from "./types";

interface Props {
  buildings: MPBuilding[];
  plaza: { id: string; name: string; x: number; z: number; w: number; d: number };
  nodes: MPNode[];
  roads: MPRoad[];
  isNight: boolean;
  wetness: number;
  clinicOpen: boolean;
  retentionApproved: boolean;
  retentionGhost: boolean;
  boardwalkApproved: boolean;
  boardwalkGhost: boolean;
  corridorApproved: boolean;
  corridorGhost: boolean;
  selectedId: string | null;
  onSelectBuilding: (b: MPBuilding) => void;
  onSelectRoad: (r: MPRoad) => void;
}

const KolkataBuilding: React.FC<{
  b: MPBuilding;
  isNight: boolean;
  clinicOpen: boolean;
  selected: boolean;
  onSelect: () => void;
}> = ({ b, isNight, clinicOpen, selected, onSelect }) => {
  const tex = useMemo(() => getArchTextures(), []);
  const totalH = b.floors * b.floor_h;
  const isClinic = b.kind === "clinic";
  const isOffice = b.style === "glass_office";
  const isSocial = b.kind === "social";
  const isTransit = b.kind === "transit";
  const isBrick = b.style === "balcony_brick";
  const wallTex = isBrick ? tex.brick : tex.plaster;
  const glowingWindows = isNight && (b.kind !== "clinic" || clinicOpen) && b.kind !== "school";

  return (
    <group
      name={b.id}
      position={[b.x, 0, b.z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <mesh position={[0, 0.25, 0]} receiveShadow castShadow>
        <boxGeometry args={[b.w + 0.9, 0.5, b.d + 0.9]} />
        <meshStandardMaterial color="#8f897e" roughness={0.9} />
      </mesh>
      <mesh position={[0, totalH / 2 + 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, totalH, b.d]} />
        <meshStandardMaterial
          color={selected ? "#e8c493" : isOffice ? "#4a6578" : b.color}
          map={isOffice ? undefined : wallTex.map}
          normalMap={isOffice ? undefined : wallTex.normalMap}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          roughnessMap={isOffice ? undefined : wallTex.roughnessMap}
          roughness={isOffice ? 0.22 : 0.86}
          metalness={isOffice ? 0.55 : 0.0}
        />
      </mesh>
      {Array.from({ length: b.floors }, (_, i) => {
        const yFloor = 0.45 + (i + 1) * b.floor_h;
        const yWin = 0.45 + i * b.floor_h + b.floor_h * 0.55;
        return (
          <group key={i}>
            <mesh position={[0, yFloor - 0.08, 0]} castShadow>
              <boxGeometry args={[b.w + 0.55, 0.24, b.d + 0.55]} />
              <meshStandardMaterial color="#beb6a8" roughness={0.84} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[0, yWin, side * (b.d / 2 + 0.03)]}>
                <boxGeometry args={[b.w * 0.82, b.floor_h * 0.44, 0.08]} />
                <meshStandardMaterial
                  color={glowingWindows ? "#f2c17d" : "#222933"}
                  emissive={glowingWindows ? "#d99242" : "#000000"}
                  emissiveIntensity={glowingWindows ? 0.55 + ((i + b.x) % 2) * 0.35 : 0}
                  roughness={0.18}
                  metalness={0.15}
                />
              </mesh>
            ))}
            {[-1, 1].map((side) => (
              <mesh key={`s${side}`} position={[side * (b.w / 2 + 0.03), yWin, 0]}>
                <boxGeometry args={[0.08, b.floor_h * 0.4, b.d * 0.64]} />
                <meshStandardMaterial
                  color={glowingWindows ? "#f2c17d" : "#222933"}
                  emissive={glowingWindows ? "#d99242" : "#000000"}
                  emissiveIntensity={glowingWindows ? 0.4 : 0}
                  roughness={0.18}
                  metalness={0.15}
                />
              </mesh>
            ))}
            {b.kind === "residential" && i > 0 && (
              <>
                <mesh position={[-b.w * 0.22, yFloor - b.floor_h + 0.15, b.d / 2 + 0.55]} castShadow>
                  <boxGeometry args={[b.w * 0.28, 0.2, 1.0]} />
                  <meshStandardMaterial color="#b9b1a3" roughness={0.85} />
                </mesh>
                <mesh position={[-b.w * 0.22, yFloor - b.floor_h + 0.72, b.d / 2 + 0.98]}>
                  <boxGeometry args={[b.w * 0.28, 0.92, 0.08]} />
                  <meshStandardMaterial color="#2f353d" roughness={0.5} metalness={0.45} />
                </mesh>
              </>
            )}
          </group>
        );
      })}
      <mesh position={[0, totalH + 0.95, b.d / 2 - 0.2]} castShadow>
        <boxGeometry args={[b.w + 0.3, 0.85, 0.35]} />
        <meshStandardMaterial color={b.accent} roughness={0.82} />
      </mesh>
      <mesh position={[0, totalH + 0.95, -b.d / 2 + 0.2]} castShadow>
        <boxGeometry args={[b.w + 0.3, 0.85, 0.35]} />
        <meshStandardMaterial color={b.accent} roughness={0.82} />
      </mesh>
      {b.floors >= 2 && (
        <group position={[b.w * 0.24, totalH + 0.45, -b.d * 0.15]}>
          <mesh position={[0, 1.35, 0]} castShadow>
            <boxGeometry args={[4.4, 2.7, 3.8]} />
            <meshStandardMaterial color="#cfc8bc" roughness={0.86} />
          </mesh>
          <mesh position={[-3.2, 1.0, 0.6]} castShadow>
            <cylinderGeometry args={[0.95, 0.95, 1.9, 16]} />
            <meshStandardMaterial color="#1f2937" roughness={0.45} />
          </mesh>
          <mesh position={[-5.4, 0.9, 0.6]} castShadow>
            <cylinderGeometry args={[0.85, 0.85, 1.7, 16]} />
            <meshStandardMaterial color="#2a4d69" roughness={0.45} />
          </mesh>
        </group>
      )}
      {(b.kind === "market" || isSocial) && (
        <mesh position={[0, 3.3, b.d / 2 + 1.4]} rotation={[0.25, 0, 0]} castShadow>
          <boxGeometry args={[b.w * 0.92, 0.15, 2.9]} />
          <meshStandardMaterial
            color={isSocial ? "#d89b52" : "#8c4a32"}
            emissive={isSocial ? "#b57428" : "#000000"}
            emissiveIntensity={isSocial ? 0.25 : 0}
            roughness={0.72}
          />
        </mesh>
      )}
      {isSocial && (
        <group position={[0, 0, b.d / 2]}>
          {[-6, -2, 2, 6].map((lx) => (
            <mesh key={lx} position={[lx, 4.1, 2.5]}>
              <sphereGeometry args={[0.32, 10, 10]} />
              <meshBasicMaterial color="#ffd28a" />
            </mesh>
          ))}
        </group>
      )}
      {isTransit && (
        <mesh position={[0, totalH * 0.72, b.d / 2 + 2.2]} castShadow>
          <boxGeometry args={[b.w + 4.0, 0.55, 5.2]} />
          <meshStandardMaterial color="#2a9d8f" roughness={0.35} metalness={0.3} />
        </mesh>
      )}
      {isClinic && (
        <group position={[0, 0, b.d / 2]}>
          <mesh position={[0, 3.6, 1.7]} castShadow>
            <boxGeometry args={[9.0, 0.35, 3.4]} />
            <meshStandardMaterial color={clinicOpen ? "#2d6a4f" : "#4b5563"} roughness={0.55} />
          </mesh>
          <mesh position={[0, totalH + 1.9, -b.d / 2 + 0.5]}>
            <boxGeometry args={[2.4, 0.65, 0.32]} />
            <meshBasicMaterial color={clinicOpen ? "#34d399" : "#64748b"} />
          </mesh>
          <mesh position={[0, totalH + 1.9, -b.d / 2 + 0.5]}>
            <boxGeometry args={[0.65, 2.4, 0.32]} />
            <meshBasicMaterial color={clinicOpen ? "#34d399" : "#64748b"} />
          </mesh>
        </group>
      )}
      {(isClinic || isSocial || isTransit) && selected && (
        <Html position={[0, totalH + (isClinic ? 5.2 : 3.6), 0]} center distanceFactor={95} zIndexRange={[1, 10]} style={{ pointerEvents: "none" }}>
          <div className={`whitespace-nowrap rounded border px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-wider uppercase shadow-lg ${
            isSocial
              ? "border-[#d89b52]/70 bg-[#111317]/95 text-[#f0be7d]"
              : isTransit
              ? "border-[#2a9d8f]/70 bg-[#111317]/95 text-[#5eead4]"
              : "border-[#eae5da]/25 bg-[#111317]/95 text-[#eae5da]"
          }`}>
            {isClinic
              ? b.id === "PHARM_001"
                ? "● 24×7 PHARMACY"
                : `${clinicOpen ? "● OPEN" : "○ CLOSED"} · CHABI ANNEX`
              : isSocial
              ? "PARKSIDE CAFE · PARTY HUB"
              : "CHOWRASTA METRO HUB"}
          </div>
        </Html>
      )}
    </group>
  );
};

const TropicalTree: React.FC<{ x: number; z: number; scale?: number }> = ({ x, z, scale = 1 }) => (
  <group position={[x, 0, z]} scale={[scale, scale, scale]}>
    <mesh position={[0, 1.9, 0]} castShadow>
      <cylinderGeometry args={[0.22, 0.36, 3.8, 8]} />
      <meshStandardMaterial color="#4a3b30" roughness={0.95} />
    </mesh>
    <mesh position={[0, 4.6, 0]} castShadow>
      <dodecahedronGeometry args={[2.3, 1]} />
      <meshStandardMaterial color="#3b5e43" roughness={0.88} />
    </mesh>
    <mesh position={[1.2, 5.2, 0.8]} castShadow>
      <dodecahedronGeometry args={[1.5, 1]} />
      <meshStandardMaterial color="#4a7051" roughness={0.9} />
    </mesh>
  </group>
);

const ArchLamp: React.FC<{ x: number; z: number; isNight: boolean }> = ({ x, z, isNight }) => (
  <group position={[x, 0, z]}>
    <mesh position={[0, 3.2, 0]}>
      <cylinderGeometry args={[0.1, 0.14, 6.4, 8]} />
      <meshStandardMaterial color="#2f353d" roughness={0.4} metalness={0.65} />
    </mesh>
    <mesh position={[0.7, 6.3, 0]}>
      <boxGeometry args={[1.5, 0.16, 0.35]} />
      <meshStandardMaterial color="#2f353d" roughness={0.4} metalness={0.65} />
    </mesh>
    <mesh position={[1.3, 6.18, 0]}>
      <boxGeometry args={[0.55, 0.1, 0.28]} />
      <meshBasicMaterial color={isNight ? "#f7c873" : "#cbd5e1"} />
    </mesh>
    {isNight && (
      <mesh position={[1.3, 0.11, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[5.8, 20]} />
        <meshBasicMaterial color="#e8b058" transparent opacity={0.14} depthWrite={false} />
      </mesh>
    )}
  </group>
);

const MorphingInterventions: React.FC<{
  retentionApproved: boolean;
  retentionGhost: boolean;
  boardwalkApproved: boolean;
  boardwalkGhost: boolean;
  corridorGhost: boolean;
}> = ({ retentionApproved, retentionGhost, boardwalkApproved, boardwalkGhost, corridorGhost }) => {
  const bioswaleRef = useRef<THREE.Group>(null);
  const boardwalkRef = useRef<THREE.Group>(null);
  const bioMorph = useRef(0);
  const bwMorph = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const bioTarget = retentionApproved ? 1.0 : retentionGhost ? 0.42 : 0.0;
    bioMorph.current = THREE.MathUtils.damp(bioMorph.current, bioTarget, 5.0, dt);
    if (bioswaleRef.current) {
      bioswaleRef.current.visible = bioMorph.current > 0.01;
      bioswaleRef.current.scale.y = Math.max(0.01, bioMorph.current);
    }

    const bwTarget = boardwalkApproved ? 1.0 : boardwalkGhost ? 0.45 : 0.0;
    bwMorph.current = THREE.MathUtils.damp(bwMorph.current, bwTarget, 5.0, dt);
    if (boardwalkRef.current) {
      boardwalkRef.current.visible = bwMorph.current > 0.01;
      boardwalkRef.current.scale.y = Math.max(0.01, bwMorph.current);
    }
  });

  const bioIsGhost = !retentionApproved && retentionGhost;
  const bwIsGhost = !boardwalkApproved && boardwalkGhost;

  return (
    <>
      {/* Stepped Emerald Retention Bioswale at DRAIN_004 (always mounted for smooth morph!) */}
      <group ref={bioswaleRef} name="RETENTION_SPONGE_PARK" position={[14, 0.14, 8]} visible={false}>
        <mesh position={[0, 0.0, 0]} receiveShadow>
          <cylinderGeometry args={[12.5, 13.0, 0.25, 36]} />
          <meshStandardMaterial
            color={bioIsGhost ? "#5eead4" : "#2d6a4f"}
            wireframe={bioIsGhost}
            transparent={bioIsGhost}
            opacity={bioIsGhost ? 0.6 : 1.0}
            roughness={0.82}
          />
        </mesh>
        <mesh position={[0, 0.14, 0]} receiveShadow>
          <cylinderGeometry args={[9.2, 9.8, 0.14, 36]} />
          <meshStandardMaterial
            color={bioIsGhost ? "#2a9d8f" : "#40916c"}
            transparent={bioIsGhost}
            opacity={bioIsGhost ? 0.35 : 1.0}
            roughness={0.78}
          />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[5.8, 6.2, 0.08, 32]} />
          <meshStandardMaterial color="#3b82a6" transparent={bioIsGhost} opacity={bioIsGhost ? 0.3 : 1.0} roughness={0.18} metalness={0.15} />
        </mesh>
        {(retentionApproved || retentionGhost) && (
          <Html position={[0, 4.4, 0]} center distanceFactor={70} zIndexRange={[1, 10]} style={{ pointerEvents: "none" }}>
            <div className={`whitespace-nowrap rounded border px-2.5 py-0.5 font-mono text-[9px] font-bold shadow-lg ${bioIsGhost ? "border-[#d89b52]/80 bg-[#111317]/95 text-[#f0be7d]" : "border-emerald-400/70 bg-[#111317]/95 text-emerald-300"}`}>
              {bioIsGhost ? "PREVIEW · RETENTION BIOSWALE (25% PLAZA)" : "✓ RETENTION BIOSWALE · 1,250 m²"}
            </div>
          </Html>
        )}
      </group>

      {/* Raised Pedestrian Boardwalk across JUNCTION_002 (protects peds up to 0.28m!) */}
      <group ref={boardwalkRef} name="RAISED_BOARDWALK" position={[14, 0.22, 8]} visible={false}>
        <mesh position={[0, 0.48, 0]} castShadow>
          <boxGeometry args={[24.5, 0.22, 3.2]} />
          <meshStandardMaterial
            color={bwIsGhost ? "#d89b52" : "#e6dfd3"}
            wireframe={bwIsGhost}
            transparent={bwIsGhost}
            opacity={bwIsGhost ? 0.55 : 1.0}
            roughness={0.7}
          />
        </mesh>
        {[-1.5, 1.5].map((rz) => (
          <mesh key={rz} position={[0, 0.96, rz]}>
            <boxGeometry args={[24.2, 0.12, 0.12]} />
            <meshStandardMaterial color={bwIsGhost ? "#d89b52" : "#264653"} roughness={0.45} metalness={0.5} />
          </mesh>
        ))}
      </group>

      {/* Ghost clearance guide rails on ROAD_005 when hovering any widened-corridor proposal */}
      {corridorGhost && (
        <group position={[44, 0.5, -7]}>
          {[-2.4, 2.4].map((ox) => (
            <mesh key={ox} position={[ox, 0.4, 0]}>
              <boxGeometry args={[0.25, 0.8, 30]} />
              <meshBasicMaterial color="#5eead4" transparent opacity={0.55} />
            </mesh>
          ))}
        </group>
      )}
    </>
  );
};

export const ArchEnvironment: React.FC<Props> = ({
  buildings,
  plaza,
  nodes,
  roads,
  isNight,
  wetness,
  clinicOpen,
  retentionApproved,
  retentionGhost,
  boardwalkApproved,
  boardwalkGhost,
  corridorApproved,
  corridorGhost,
  selectedId,
  onSelectBuilding,
  onSelectRoad,
}) => {
  const tex = useMemo(() => getArchTextures(), []);
  const nodeMap = useMemo(() => Object.fromEntries(nodes.map((n) => [n.id, n])), [nodes]);

  const asphaltColor = useMemo(() => {
    const dry = new THREE.Color("#8b9096");
    const wet = new THREE.Color("#525962");
    return dry.lerp(wet, wetness);
  }, [wetness]);
  const asphaltRough = 0.84 - wetness * 0.42;

  const treeCoords: Array<[number, number, number]> = [
    [-70, -24, 1.15], [-34, -24, 0.95], [0, -26, 1.1], [32, -26, 1.0], [72, -22, 1.15],
    [-72, 24, 1.1], [-32, 24, 0.92], [32, 24, 0.95], [70, 22, 1.05], [-26, 2, 1.0], [-10, -4, 0.85],
    [-92, -62, 1.2], [-6, -58, 1.05], [56, -56, 1.15], [96, 8, 1.05], [108, 48, 1.15], [-88, 56, 1.1], [30, 62, 1.1],
  ];

  return (
    <group name="ArchitecturalWorld">
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[520, 460]} />
        <meshStandardMaterial color={isNight ? "#242f26" : "#677362"} roughness={0.96} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[254, 190]} />
        <meshStandardMaterial
          color={isNight ? "#4f555d" : "#cbc6bc"}
          roughness={0.93 - wetness * 0.22}
          metalness={0.02}
        />
      </mesh>
      {nodes.map((n) => (
        <mesh key={`pad_${n.id}`} position={[n.x, 0.055, n.z]} receiveShadow>
          <boxGeometry args={[8.4, 0.11, 8.4]} />
          <meshStandardMaterial
            color={isNight ? "#2f343c" : wetness > 0.5 ? "#3b414a" : "#4b515a"}
            roughness={asphaltRough}
          />
        </mesh>
      ))}
      <group position={[plaza.x, 0.04, plaza.z]}>
        <mesh receiveShadow>
          <boxGeometry args={[plaza.w, 0.14, plaza.d]} />
          <meshStandardMaterial color="#8c9484" roughness={0.88} />
        </mesh>
        <mesh position={[2, 0.09, 1]} receiveShadow>
          <boxGeometry args={[11, 0.06, 8.5]} />
          <meshStandardMaterial color={isNight ? "#1b3140" : "#3a6578"} roughness={0.18} metalness={0.12} />
        </mesh>
      </group>

      {roads.map((r) => {
        const u = nodeMap[r.from];
        const v = nodeMap[r.to];
        if (!u || !v) return null;
        const dx = v.x - u.x;
        const dz = v.z - u.z;
        const len = Math.hypot(dx, dz);
        const angle = Math.atan2(dx, dz);
        const mx = (u.x + v.x) / 2;
        const mz = (u.z + v.z) / 2;
        const isFoot = r.kind === "footpath";
        const isElevated = corridorApproved && r.id === "ROAD_005";
        const roadColor = r.blocked_manual
          ? "#c0392b"
          : r.flooded_veh
          ? "#4b6278"
          : isElevated
          ? "#2a9d8f"
          : r.ambulance_width_fail
          ? "#b86b52"
          : isFoot
          ? "#dfd9cd"
          : asphaltColor;
        const curbLen = Math.max(2, len - 9.2);

        return (
          <group
            key={r.id}
            name={r.id}
            position={[mx, isElevated ? 0.42 : 0.06, mz]}
            rotation={[0, angle, 0]}
            onClick={(e) => { e.stopPropagation(); onSelectRoad(r); }}
          >
            <mesh receiveShadow castShadow={isElevated}>
              <boxGeometry args={[r.width_m, isElevated ? 0.34 : 0.11, len]} />
              <meshStandardMaterial
                color={isFoot ? roadColor : isElevated ? roadColor : isNight ? "#2f343c" : wetness > 0.5 ? "#3b414a" : "#4c525b"}
                roughness={isElevated ? 0.42 : asphaltRough}
              />
            </mesh>
            {curbLen > 2 && [-1, 1].map((side) => (
              <mesh key={side} position={[side * (r.width_m / 2 + 0.25), 0.12, 0]}>
                <boxGeometry args={[0.42, isElevated ? 0.52 : 0.22, curbLen]} />
                <meshStandardMaterial color={isElevated ? "#f0ece4" : "#c4bdb0"} roughness={0.82} />
              </mesh>
            ))}
            {["ROAD_001", "ROAD_002", "ROAD_003", "ROAD_006", "ROAD_007", "ROAD_009", "ROAD_010", "ROAD_017", "ROAD_021", "ROAD_022"].includes(r.id) &&
              curbLen > 12 &&
              Array.from({ length: Math.max(2, Math.floor(curbLen / 8)) }, (_, k) => (
                <mesh key={k} position={[0, 0.065, -curbLen / 2 + 3.2 + k * 8]}>
                  <boxGeometry args={[0.2, 0.03, 2.8]} />
                  <meshBasicMaterial color="#eae5da" transparent opacity={0.78} />
                </mesh>
              ))}
            {(r.id === "ROAD_014" || r.id === "ROAD_002") && (
              <group position={[0, 0.075, len / 2 - 4.8]}>
                {[-2.2, -1.1, 0, 1.1, 2.2].map((zx) => (
                  <mesh key={zx} position={[zx, 0, 0]}>
                    <boxGeometry args={[0.55, 0.025, 2.8]} />
                    <meshBasicMaterial color="#f5f2eb" />
                  </mesh>
                ))}
              </group>
            )}
            {r.blocked_manual && (
              <mesh position={[0, 0.75, 0]} castShadow>
                <boxGeometry args={[r.width_m * 0.9, 1.1, 0.7]} />
                <meshStandardMaterial color="#c0392b" roughness={0.5} />
              </mesh>
            )}
          </group>
        );
      })}

      <MorphingInterventions
        retentionApproved={retentionApproved}
        retentionGhost={retentionGhost}
        boardwalkApproved={boardwalkApproved}
        boardwalkGhost={boardwalkGhost}
        corridorGhost={corridorGhost}
      />

      {buildings.map((b) => (
        <KolkataBuilding
          key={b.id}
          b={b}
          isNight={isNight}
          clinicOpen={clinicOpen}
          selected={selectedId === b.id}
          onSelect={() => onSelectBuilding(b)}
        />
      ))}
      {treeCoords.map(([x, z, s], i) => (
        <TropicalTree key={i} x={x} z={z} scale={s} />
      ))}
      {[-56, -28, 0, 28, 56].map((lx) => (
        <ArchLamp key={lx} x={lx} z={13.5} isNight={isNight} />
      ))}
      {[-28, 0, 28].map((lx) => (
        <ArchLamp key={`n${lx}`} x={lx} z={-16.5} isNight={isNight} />
      ))}
    </group>
  );
};
