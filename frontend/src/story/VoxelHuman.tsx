import React, { useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { StoryResident } from "./castData";

interface Props {
  resident: StoryResident;
  targetX: number;
  targetZ: number;
  activity: string;
  alert: string | null;
  liveThought?: string;
  selected: boolean;
  weatherSlowFactor: number;
  onSelect: (res: StoryResident, worldPos: THREE.Vector3) => void;
  posRegistry: React.MutableRefObject<Record<string, THREE.Vector3>>;
}

export const VoxelHuman: React.FC<Props> = ({
  resident,
  targetX,
  targetZ,
  activity,
  alert,
  liveThought,
  selected,
  weatherSlowFactor,
  onSelect,
  posRegistry,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const phaseRef = useRef(Math.random() * Math.PI * 2);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const g = rootRef.current;
    if (!g) return;

    const dx = targetX - g.position.x;
    const dz = targetZ - g.position.z;
    const dist = Math.hypot(dx, dz);
    const moving = dist > 0.18;

    if (moving) {
      const step = Math.min(dist, resident.speed * weatherSlowFactor * dt);
      g.position.x += (dx / dist) * step;
      g.position.z += (dz / dist) * step;
      const targetYaw = Math.atan2(dx, dz);
      g.rotation.y += (targetYaw - g.rotation.y) * Math.min(1, dt * 7);
      phaseRef.current += dt * (resident.prop === "cane" ? 5.2 : 9.0);
    } else {
      phaseRef.current *= 0.9;
    }

    const swing = moving ? Math.sin(phaseRef.current) * 0.55 : 0;
    if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
    if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.8;
    if (rightArmRef.current) rightArmRef.current.rotation.x = resident.prop === "cane" ? -0.35 : swing * 0.8;

    posRegistry.current[resident.id] = g.position.clone();
  });

  const s = resident.scale;
  const showFullBubble = Boolean(liveThought || selected);
  const bubbleText = liveThought || (selected ? alert || activity : null);
  const isError = Boolean(alert && !liveThought);

  return (
    <group
      ref={rootRef}
      position={[targetX + (Math.random() - 0.5) * 1.5, 0, targetZ + (Math.random() - 0.5) * 1.5]}
      scale={[s, s, s]}
      onClick={(e) => {
        e.stopPropagation();
        const pos = rootRef.current ? rootRef.current.position.clone() : new THREE.Vector3(targetX, 0, targetZ);
        onSelect(resident, pos);
      }}
    >
      {/* Selection ring on ground */}
      {(selected || isError) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.48, 0.66, 24]} />
          <meshBasicMaterial color={selected ? "#2dd4bf" : "#ef4444"} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Legs */}
      <mesh ref={leftLegRef} position={[-0.14, 0.36, 0]} castShadow>
        <boxGeometry args={[0.24, 0.72, 0.26]} />
        <meshLambertMaterial color={resident.role.includes("Child") ? "#334155" : "#1e293b"} />
      </mesh>
      <mesh ref={rightLegRef} position={[0.14, 0.36, 0]} castShadow>
        <boxGeometry args={[0.24, 0.72, 0.26]} />
        <meshLambertMaterial color={resident.role.includes("Child") ? "#334155" : "#1e293b"} />
      </mesh>

      {/* Torso */}
      <mesh position={[0, 1.08, 0]} castShadow>
        <boxGeometry args={[0.56, 0.74, 0.32]} />
        <meshLambertMaterial color={resident.shirt} />
      </mesh>

      {/* Arms */}
      <mesh ref={leftArmRef} position={[-0.4, 1.08, 0]} castShadow>
        <boxGeometry args={[0.2, 0.68, 0.22]} />
        <meshLambertMaterial color={resident.shirt} />
      </mesh>
      <mesh ref={rightArmRef} position={[0.4, 1.08, 0]} castShadow>
        <boxGeometry args={[0.2, 0.68, 0.22]} />
        <meshLambertMaterial color={resident.shirt} />
      </mesh>

      {/* Head + Hair + Eyes (classic readable Minecraft silhouette!) */}
      <group position={[0, 1.72, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.5, 0.5, 0.5]} />
          <meshLambertMaterial color={resident.skin} />
        </mesh>
        <mesh position={[0, 0.16, -0.02]}>
          <boxGeometry args={[0.53, 0.24, 0.53]} />
          <meshLambertMaterial color={resident.hair} />
        </mesh>
        <mesh position={[-0.1, 0.02, 0.26]}>
          <boxGeometry args={[0.07, 0.07, 0.02]} />
          <meshBasicMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0.1, 0.02, 0.26]}>
          <boxGeometry args={[0.07, 0.07, 0.02]} />
          <meshBasicMaterial color="#0f172a" />
        </mesh>
      </group>

      {/* Role Props */}
      {resident.prop === "backpack" && (
        <mesh position={[0, 1.12, -0.25]}>
          <boxGeometry args={[0.42, 0.48, 0.2]} />
          <meshLambertMaterial color="#f43f5e" />
        </mesh>
      )}
      {resident.prop === "briefcase" && (
        <mesh position={[0.42, 0.7, 0.05]}>
          <boxGeometry args={[0.12, 0.3, 0.4]} />
          <meshLambertMaterial color="#78350f" />
        </mesh>
      )}
      {resident.prop === "cane" && (
        <mesh position={[0.44, 0.42, 0.16]} rotation={[0.12, 0, 0]}>
          <boxGeometry args={[0.06, 0.88, 0.06]} />
          <meshLambertMaterial color="#92400e" />
        </mesh>
      )}
      {resident.prop === "coat" && (
        <mesh position={[0, 1.14, 0.17]}>
          <boxGeometry args={[0.14, 0.14, 0.03]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
      )}
      {resident.prop === "shawl" && (
        <mesh position={[0, 1.25, 0]}>
          <boxGeometry args={[0.62, 0.22, 0.38]} />
          <meshLambertMaterial color="#f59e0b" />
        </mesh>
      )}
      {resident.prop === "bag" && (
        <mesh position={[0, 1.1, -0.24]}>
          <boxGeometry args={[0.38, 0.44, 0.18]} />
          <meshLambertMaterial color="#1d4ed8" />
        </mesh>
      )}

      {/* Clean Nameplate + Live Speech / Problem Bubble */}
      <Html
        position={[0, 2.38, 0]}
        center
        distanceFactor={24}
        zIndexRange={showFullBubble ? [20, 30] : [5, 12]}
        style={{ pointerEvents: "none" }}
      >
        <div className="flex flex-col items-center gap-0.5 select-none">
          {showFullBubble && bubbleText && (
            <div
              className={`min-w-[160px] max-w-[230px] rounded-lg border px-2.5 py-1.5 text-center text-[10px] font-semibold leading-snug shadow-xl ${
                liveThought
                  ? "border-teal-400 bg-slate-900/95 text-teal-100"
                  : isError
                  ? "border-red-400 bg-red-950/95 text-red-100"
                  : "border-slate-500 bg-slate-900/95 text-slate-100"
              }`}
            >
              {bubbleText}
            </div>
          )}
          <div
            className={`flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-bold shadow ${
              selected
                ? "bg-teal-600 text-white"
                : isError
                ? "border border-red-400/80 bg-red-950/90 text-red-100"
                : "bg-slate-950/85 text-slate-200"
            }`}
          >
            <span>{resident.name.split(" ")[0]}</span>
            {!showFullBubble && isError && (
              <span className="inline-block h-3 w-3 rounded-full bg-red-500 text-center text-[8px] font-black leading-3 text-white">
                !
              </span>
            )}
          </div>
        </div>
      </Html>
    </group>
  );
};
