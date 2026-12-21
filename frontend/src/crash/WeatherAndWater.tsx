import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { MPDrainCell } from "./types";

const WATER_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform float uWaterHeight;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = (sin(p.x * 0.55 + uTime * 1.9) * 0.018 + cos(p.y * 0.72 - uTime * 1.5) * 0.016) * clamp(uWaterHeight * 4.0, 0.15, 1.4);
    p.z += wave;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform float uWaterHeight;
  uniform vec3 uSkyTint;
  uniform float uSeverity;
  void main() {
    vec2 centered = vUv * 2.0 - 1.0;
    float dist = length(centered);
    float edgeWobble = sin(atan(centered.y, centered.x) * 5.0 + uTime * 0.25) * 0.09
                     + cos(atan(centered.y, centered.x) * 3.0) * 0.07;
    float alphaMask = smoothstep(0.95 + edgeWobble, 0.55 + edgeWobble, dist);

    float r1 = sin(dist * 28.0 - uTime * 5.0) * 0.5 + 0.5;
    float r2 = sin(length(centered - vec2(0.32, -0.25)) * 32.0 - uTime * 6.0) * 0.5 + 0.5;
    float ripple = (r1 * 0.14 + r2 * 0.10) * smoothstep(0.95, 0.2, dist);

    vec3 deepCol = mix(vec3(0.16, 0.28, 0.38), vec3(0.12, 0.26, 0.44), uSeverity);
    vec3 col = mix(deepCol, uSkyTint, 0.36 + ripple * 1.65);

    float visibility = smoothstep(0.005, 0.04, uWaterHeight);
    float opacity = alphaMask * clamp(0.55 + uWaterHeight * 1.15, 0.42, 0.88) * visibility;
    gl_FragColor = vec4(col, opacity);
  }
`;

const DampedWaterPuddle: React.FC<{
  cell: MPDrainCell;
  targetDepth: number;
  skyTint: THREE.Color;
  onSelect: () => void;
}> = ({ cell, targetDepth, skyTint, onSelect }) => {
  const grpRef = useRef<THREE.Group>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const currentDepthRef = useRef(targetDepth);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    currentDepthRef.current = THREE.MathUtils.damp(currentDepthRef.current, targetDepth, 3.5, dt);
    const d = currentDepthRef.current;

    if (shaderMatRef.current) {
      shaderMatRef.current.uniforms.uTime.value = clock.elapsedTime;
      shaderMatRef.current.uniforms.uWaterHeight.value = d;
      shaderMatRef.current.uniforms.uSkyTint.value = skyTint;
      shaderMatRef.current.uniforms.uSeverity.value = d >= cell.veh_threshold_m ? 1.0 : d >= cell.ped_threshold_m ? 0.65 : 0.2;
    }
    if (grpRef.current) {
      grpRef.current.visible = d > 0.004;
      grpRef.current.position.y = 0.085 + Math.min(d * 0.55, 0.26);
      const scaleXZ = 0.58 + Math.min(d * 2.1, 0.92);
      grpRef.current.scale.set(scaleXZ, 1, scaleXZ);
    }
    if (ringRef.current) {
      ringRef.current.visible = d >= cell.ped_threshold_m;
      (ringRef.current.material as THREE.MeshBasicMaterial).color.set(
        d >= cell.veh_threshold_m ? "#c0392b" : "#d89b52"
      );
    }
  });

  return (
    <group ref={grpRef} position={[cell.x, 0.09, cell.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
        <circleGeometry args={[cell.radius_m, 40]} />
        <shaderMaterial
          ref={shaderMatRef}
          transparent
          depthWrite={false}
          vertexShader={WATER_VERT}
          fragmentShader={WATER_FRAG}
          uniforms={{
            uTime: { value: 0 },
            uWaterHeight: { value: targetDepth },
            uSkyTint: { value: skyTint },
            uSeverity: { value: targetDepth >= cell.veh_threshold_m ? 1.0 : 0.4 },
          }}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[cell.radius_m * 0.88, cell.radius_m * 0.915, 64]} />
        <meshBasicMaterial color="#d89b52" transparent opacity={0.78} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

import { Html } from "@react-three/drei";

const FloodDepthGauge: React.FC<{ x: number; z: number; depth: number; limit: number }> = ({ x, z, depth, limit }) => {
  const safe = depth < limit;
  const col = depth >= 0.2 ? "#ef4444" : depth >= limit ? "#f59e0b" : "#10b981";
  const barH = Math.max(0.25, Math.min(depth * 14.0, 6.2));
  return (
    <group position={[x + 8.5, 0, z - 6.5]}>
      {/* Steel gauge post */}
      <mesh position={[0, 3.4, 0]} castShadow>
        <boxGeometry args={[0.32, 6.8, 0.32]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.5} />
      </mesh>
      {/* Dynamic liquid fill column */}
      <mesh position={[0, barH / 2, 0.22]}>
        <boxGeometry args={[0.58, barH, 0.16]} />
        <meshBasicMaterial color={col} />
      </mesh>
      {/* 0.10m Limit Tick */}
      <mesh position={[0, limit * 14.0, 0.28]}>
        <boxGeometry args={[1.1, 0.12, 0.18]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <Html position={[0, 7.6, 0]} center distanceFactor={64} zIndexRange={[12, 18]} style={{ pointerEvents: "none" }}>
        <div
          className="whitespace-nowrap rounded-lg border px-2 py-0.5 font-mono text-[8.5px] font-extrabold shadow-xl"
          style={{ borderColor: col, backgroundColor: "rgba(11,15,22,0.92)", color: col }}
        >
          {depth.toFixed(2)}m {safe ? "SAFE" : "FLOOD"}
        </div>
      </Html>
    </group>
  );
};

export const FloodWaterShader: React.FC<{
  cells: MPDrainCell[];
  overrideDepths?: Record<string, number> | null;
  isNight: boolean;
  raining: boolean;
  onSelectCell: (c: MPDrainCell) => void;
}> = ({ cells, overrideDepths, isNight, raining, onSelectCell }) => {
  const skyTint = useMemo(
    () => new THREE.Color(isNight ? "#4b627d" : raining ? "#9db8d4" : "#c7dbe8"),
    [isNight, raining]
  );

  const d4 = cells.find((c) => c.id === "DRAIN_004");
  const d4Depth = d4 ? (overrideDepths && "DRAIN_004" in overrideDepths ? overrideDepths.DRAIN_004 : d4.water_depth_m) : 0;

  return (
    <group name="FloodWaterLayers">
      {cells.map((c) => {
        const targetDepth = overrideDepths && c.id in overrideDepths ? overrideDepths[c.id] : c.water_depth_m;
        return (
          <DampedWaterPuddle
            key={c.id}
            cell={c}
            targetDepth={targetDepth}
            skyTint={skyTint}
            onSelect={() => onSelectCell(c)}
          />
        );
      })}
      {d4 && <FloodDepthGauge x={d4.x} z={d4.z} depth={d4Depth} limit={d4.ped_threshold_m} />}
    </group>
  );
};

export const CinematicRain: React.FC<{ rainMmHr: number }> = ({ rainMmHr }) => {
  const count = rainMmHr > 100 ? 1100 : rainMmHr > 60 ? 750 : rainMmHr > 10 ? 320 : 0;
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const drops = useMemo(
    () =>
      Array.from({ length: 1100 }, () => ({
        x: (Math.random() - 0.5) * 280,
        y: Math.random() * 64,
        z: (Math.random() - 0.5) * 220,
        speed: 32 + Math.random() * 14,
        len: 1.4 + Math.random() * 1.1,
      })),
    []
  );

  useFrame((_, rawDelta) => {
    const mesh = ref.current;
    if (!mesh || count === 0) return;
    const dt = Math.min(rawDelta, 0.05);
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y -= d.speed * dt;
      d.x -= 2.8 * dt;
      if (d.y < 0) {
        d.y = 64;
        d.x = (Math.random() - 0.5) * 280;
      }
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, 0, -0.09);
      dummy.scale.set(0.055, d.len, 0.055);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (count === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#cbd5e1" transparent opacity={0.32} depthWrite={false} />
    </instancedMesh>
  );
};
