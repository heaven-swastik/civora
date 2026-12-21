import React, { useMemo } from "react";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { getArchTextures } from "./textures";
import type { MPBuilding, MPNode, MPRoad } from "./types";

interface Props {
  buildings: MPBuilding[];
  plaza: { id: string; name: string; x: number; z: number; w: number; d: number };
  nodes: MPNode[];
  roads: MPRoad[];
  isNight: boolean;
  wetness: number; // 0 = dry, 1 = monsoon drenched
  clinicOpen: boolean;
  retentionPark: boolean;
  elevatedCorridor: boolean;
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
      {/* Plinth / foundation slab */}
      <mesh position={[0, 0.25, 0]} receiveShadow castShadow>
        <boxGeometry args={[b.w + 0.9, 0.5, b.d + 0.9]} />
        <meshStandardMaterial color="#8f897e" roughness={0.9} metalness={0.0} />
      </mesh>

      {/* Main textured architectural volume */}
      <mesh position={[0, totalH / 2 + 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w, totalH, b.d]} />
        <meshStandardMaterial
          color={selected ? "#e8c493" : b.color}
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          roughnessMap={wallTex.roughnessMap}
          roughness={0.86}
          metalness={0.0}
        />
      </mesh>

      {/* Floor cornice slabs & recessed dark window bands (reads unmistakably realistic!) */}
      {Array.from({ length: b.floors }, (_, i) => {
        const yFloor = 0.45 + (i + 1) * b.floor_h;
        const yWin = 0.45 + i * b.floor_h + b.floor_h * 0.55;
        return (
          <group key={i}>
            {/* Concrete slab ledge */}
            <mesh position={[0, yFloor - 0.08, 0]} castShadow>
              <boxGeometry args={[b.w + 0.55, 0.24, b.d + 0.55]} />
              <meshStandardMaterial color="#beb6a8" roughness={0.84} />
            </mesh>
            {/* Glazed window band on front & back */}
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
            {/* Side windows */}
            {[-1, 1].map((side) => (
              <mesh key={`s${side}`} position={[side * (b.w / 2 + 0.03), yWin, 0]}>
                <boxGeometry args={[0.08, b.floor_h * 0.40, b.d * 0.64]} />
                <meshStandardMaterial
                  color={glowingWindows ? "#f2c17d" : "#222933"}
                  emissive={glowingWindows ? "#d99242" : "#000000"}
                  emissiveIntensity={glowingWindows ? 0.4 : 0}
                  roughness={0.18}
                  metalness={0.15}
                />
              </mesh>
            ))}
            {/* Architectural balcony projections on residential facades */}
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
                <mesh position={[b.w * 0.22, yFloor - b.floor_h + 0.15, -b.d / 2 - 0.55]} castShadow>
                  <boxGeometry args={[b.w * 0.28, 0.2, 1.0]} />
                  <meshStandardMaterial color="#b9b1a3" roughness={0.85} />
                </mesh>
              </>
            )}
          </group>
        );
      })}

      {/* Rooftop parapet rim */}
      <mesh position={[0, totalH + 0.95, b.d / 2 - 0.2]} castShadow>
        <boxGeometry args={[b.w + 0.3, 0.85, 0.35]} />
        <meshStandardMaterial color={b.accent} roughness={0.82} />
      </mesh>
      <mesh position={[0, totalH + 0.95, -b.d / 2 + 0.2]} castShadow>
        <boxGeometry args={[b.w + 0.3, 0.85, 0.35]} />
        <meshStandardMaterial color={b.accent} roughness={0.82} />
      </mesh>

      {/* Rooftop stair headhouse + Sintex-style overhead water tank (authentic Kolkata detail!) */}
      {b.floors >= 2 && (
        <group position={[b.w * 0.24, totalH + 0.45, -b.d * 0.15]}>
          <mesh position={[0, 1.35, 0]} castShadow>
            <boxGeometry args={[4.4, 2.7, 3.8]} />
            <meshStandardMaterial color="#cfc8bc" roughness={0.86} />
          </mesh>
          <mesh position={[-3.2, 1.0, 0.6]} castShadow>
            <cylinderGeometry args={[0.95, 0.95, 1.9, 16]} />
            <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.1} />
          </mesh>
          <mesh position={[-5.4, 0.9, 0.6]} castShadow>
            <cylinderGeometry args={[0.85, 0.85, 1.7, 16]} />
            <meshStandardMaterial color="#2a4d69" roughness={0.45} metalness={0.1} />
          </mesh>
        </group>
      )}

      {/* Ground-floor Market Awning */}
      {b.kind === "market" && (
        <mesh position={[0, 3.3, b.d / 2 + 1.4]} rotation={[0.25, 0, 0]} castShadow>
          <boxGeometry args={[b.w * 0.92, 0.15, 2.9]} />
          <meshStandardMaterial color="#8c4a32" roughness={0.78} />
        </mesh>
      )}

      {/* Clinic 24x7 Canopy & Cross */}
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

      {/* Quiet editorial label for landmark buildings only */}
      {(b.kind === "school" || b.kind === "clinic" || b.kind === "market") && (
        <Html position={[0, totalH + (isClinic ? 5.2 : 3.6), 0]} center distanceFactor={85} zIndexRange={[1, 10]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded border border-[#eae5da]/25 bg-[#111317]/85 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#eae5da] uppercase backdrop-blur-sm">
            {isClinic
              ? `${clinicOpen ? "● 24×7" : "○ CLOSED"} · CHABI ANNEX`
              : b.kind === "school"
              ? "MODEL PRIMARY SCHOOL"
              : "CHOWRASTA MARKET"}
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
      <meshStandardMaterial color="#4a7051" roughness={0.90} />
    </mesh>
    <mesh position={[-1.1, 4.9, -0.7]} castShadow>
      <dodecahedronGeometry args={[1.3, 1]} />
      <meshStandardMaterial color="#325039" roughness={0.90} />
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
    {/* Cheap soft amber ground light-pool decal (60 FPS on Iris Xe!) */}
    {isNight && (
      <mesh position={[1.3, 0.11, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[5.8, 20]} />
        <meshBasicMaterial color="#e8b058" transparent opacity={0.14} depthWrite={false} />
      </mesh>
    )}
  </group>
);

export const ArchEnvironment: React.FC<Props> = ({
  buildings,
  plaza,
  nodes,
  roads,
  isNight,
  wetness,
  clinicOpen,
  retentionPark,
  elevatedCorridor,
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
  const asphaltRough = 0.84 - wetness * 0.42; // Wet asphalt sheen without turning black!

  const treeCoords: Array<[number, number, number]> = [
    [-70, -24, 1.15], [-34, -24, 0.95], [0, -26, 1.1], [32, -26, 1.0], [72, -22, 1.15],
    [-72, 24, 1.1], [-32, 24, 0.92], [32, 24, 0.95], [70, 22, 1.05], [-26, 2, 1.0], [-10, -4, 0.85],
    [-68, -48, 1.25], [2, -52, 1.2], [74, -46, 1.15], [72, 48, 1.2], [-66, 52, 1.2],
  ];

  return (
    <group name="ArchitecturalWorld">
      {/* Main Architectural Turf Base (clean matte sage green — blends smoothly into horizon fog!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[360, 320]} />
        <meshStandardMaterial
          color={isNight ? "#2a352c" : "#677362"}
          roughness={0.96}
          metalness={0.0}
        />
      </mesh>

      {/* Parcel Concrete Sidewalk Apron (warm architectural limestone/concrete!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[174, 120]} />
        <meshStandardMaterial
          color={isNight ? "#8a8f96" : "#d9d4c9"}
          map={tex.concrete.map}
          normalMap={tex.concrete.normalMap}
          normalScale={new THREE.Vector2(0.2, 0.2)}
          roughness={0.88 - wetness * 0.25}
          metalness={0.0}
        />
      </mesh>

      {/* Clean Asphalt Intersection Pads at EVERY Node (prevents any seam or curb clipping!) */}
      {nodes.map((n) => (
        <mesh key={`pad_${n.id}`} position={[n.x, 0.055, n.z]} receiveShadow>
          <boxGeometry args={[8.4, 0.11, 8.4]} />
          <meshStandardMaterial
            color={isNight ? "#4c5158" : wetness > 0.5 ? "#5a6068" : "#7c8187"}
            map={tex.asphalt.map}
            roughness={asphaltRough}
            metalness={0.0}
          />
        </mesh>
      ))}

      {/* Central Neighbourhood Plaza & Pond */}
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

      {/* Roads & Curbs (Separately addressable by permanent ROAD_ID!) */}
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
        const isElevated = elevatedCorridor && r.id === "ROAD_005";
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
        const curbLen = Math.max(2, len - 9.2); // Clipped cleanly BEFORE every intersection!

        return (
          <group
            key={r.id}
            name={r.id}
            position={[mx, isElevated ? 0.58 : 0.06, mz]}
            rotation={[0, angle, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectRoad(r);
            }}
          >
            {/* Raised asphalt / emergency corridor deck */}
            <mesh receiveShadow castShadow={isElevated}>
              <boxGeometry args={[r.width_m, isElevated ? 0.38 : 0.11, len]} />
              <meshStandardMaterial
                color={roadColor}
                map={isFoot ? tex.concrete.map : isElevated ? undefined : tex.asphalt.map}
                roughness={isElevated ? 0.42 : asphaltRough}
                metalness={isElevated ? 0.08 : 0.0}
              />
            </mesh>
            {/* Crisp clipped concrete curb borders (never slice across intersections!) */}
            {curbLen > 2 && [-1, 1].map((side) => (
              <mesh key={side} position={[side * (r.width_m / 2 + 0.25), 0.12, 0]}>
                <boxGeometry args={[0.42, isElevated ? 0.55 : 0.22, curbLen]} />
                <meshStandardMaterial color={isElevated ? "#f0ece4" : "#c4bdb0"} roughness={0.82} />
              </mesh>
            ))}
            {/* Dashed centerline for wider streets */}
            {r.width_m >= 6.0 && !isFoot && (
              Array.from({ length: Math.max(2, Math.floor(curbLen / 7)) }, (_, k) => (
                <mesh key={k} position={[0, 0.065, -curbLen / 2 + 2.5 + k * 7]}>
                  <boxGeometry args={[0.2, 0.03, 2.8]} />
                  <meshBasicMaterial color="#eae5da" transparent opacity={0.85} />
                </mesh>
              ))
            )}
            {/* Zebra crossing markings near School Crossing (JUNCTION_002) */}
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
            {/* Manual Block Barrier */}
            {r.blocked_manual && (
              <mesh position={[0, 0.75, 0]} castShadow>
                <boxGeometry args={[r.width_m * 0.9, 1.1, 0.7]} />
                <meshStandardMaterial color="#c0392b" roughness={0.5} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* DESIGN B PHYSICAL 3D INTERVENTION: Stepped Emerald Stormwater Retention Sponge Park at DRAIN_004! */}
      {retentionPark && (
        <group name="RETENTION_SPONGE_PARK" position={[14, 0.14, 8]}>
          <mesh position={[0, 0.0, 0]} receiveShadow>
            <cylinderGeometry args={[12.5, 13.0, 0.25, 36]} />
            <meshStandardMaterial color="#2d6a4f" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.14, 0]} receiveShadow>
            <cylinderGeometry args={[9.2, 9.8, 0.14, 36]} />
            <meshStandardMaterial color="#40916c" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[5.8, 6.2, 0.08, 32]} />
            <meshStandardMaterial color="#3b82a6" roughness={0.18} metalness={0.15} />
          </mesh>
          {/* Pedestrian timber footbridge with subtle steel handrails */}
          <mesh position={[0, 0.58, 0]} castShadow>
            <boxGeometry args={[24.5, 0.22, 3.2]} />
            <meshStandardMaterial color="#e6dfd3" roughness={0.7} />
          </mesh>
          {[-1.5, 1.5].map((rz) => (
            <mesh key={rz} position={[0, 1.05, rz]}>
              <boxGeometry args={[24.2, 0.12, 0.12]} />
              <meshStandardMaterial color="#264653" roughness={0.45} metalness={0.5} />
            </mesh>
          ))}
          <Html position={[0, 4.4, 0]} center distanceFactor={70} zIndexRange={[1, 10]} style={{ pointerEvents: "none" }}>
            <div className="whitespace-nowrap rounded border border-emerald-400/70 bg-[#111317]/95 px-2.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300 shadow-lg">
              ✓ DESIGN B · RETENTION SPONGE PARK (+22 m³/min)
            </div>
          </Html>
        </group>
      )}

      {/* 11 Realistically Detailed Kolkata Architectural Buildings */}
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

      {/* Tropical Trees */}
      {treeCoords.map(([x, z, s], i) => (
        <TropicalTree key={i} x={x} z={z} scale={s} />
      ))}

      {/* Streetlamps */}
      {[-56, -28, 0, 28, 56].map((lx) => (
        <ArchLamp key={lx} x={lx} z={13.5} isNight={isNight} />
      ))}
      {[-28, 0, 28].map((lx) => (
        <ArchLamp key={`n${lx}`} x={lx} z={-16.5} isNight={isNight} />
      ))}
    </group>
  );
};
