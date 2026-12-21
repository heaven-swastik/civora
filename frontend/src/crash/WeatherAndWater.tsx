import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { MPDrainCell } from "./types";

const WATER_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(p.x * 0.55 + uTime * 1.9) * 0.018 + cos(p.y * 0.72 - uTime * 1.5) * 0.016;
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
  uniform float uDepth;
  uniform vec3 uSkyTint;
  uniform float uSeverity;
  void main() {
    vec2 centered = vUv * 2.0 - 1.0;
    float dist = length(centered);
    // Soft organic puddle silhouette
    float edgeWobble = sin(atan(centered.y, centered.x) * 5.0 + uTime * 0.25) * 0.09
                     + cos(atan(centered.y, centered.x) * 3.0) * 0.07;
    float alphaMask = smoothstep(0.95 + edgeWobble, 0.58 + edgeWobble, dist);

    // Subtle raindrop ripple rings
    float r1 = sin(dist * 28.0 - uTime * 5.0) * 0.5 + 0.5;
    float r2 = sin(length(centered - vec2(0.32, -0.25)) * 32.0 - uTime * 6.0) * 0.5 + 0.5;
    float ripple = (r1 * 0.14 + r2 * 0.10) * smoothstep(0.95, 0.2, dist);

    vec3 deepCol = mix(vec3(0.18, 0.30, 0.38), vec3(0.22, 0.38, 0.49), uSeverity);
    vec3 col = mix(deepCol, uSkyTint, 0.34 + ripple * 1.4);

    float opacity = alphaMask * clamp(0.42 + uDepth * 1.05, 0.30, 0.72);
    gl_FragColor = vec4(col, opacity);
  }
`;

export const FloodWaterShader: React.FC<{
  cells: MPDrainCell[];
  isNight: boolean;
  raining: boolean;
  onSelectCell: (c: MPDrainCell) => void;
}> = ({ cells, isNight, raining, onSelectCell }) => {
  const matsRef = useRef<Record<string, THREE.ShaderMaterial | null>>({});

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    Object.values(matsRef.current).forEach((m) => {
      if (m) m.uniforms.uTime.value = t;
    });
  });

  const skyTint = useMemo(
    () => new THREE.Color(isNight ? "#4b627d" : raining ? "#9fb3c8" : "#c7dbe8"),
    [isNight, raining]
  );

  return (
    <group name="FloodWaterLayers">
      {cells.map((c) => {
        const visibleDepth = c.water_depth_m;
        if (visibleDepth < 0.025 && !raining) return null;
        const r = Math.max(4.5, c.radius_m * (0.65 + Math.min(visibleDepth * 2.2, 0.95)));
        const sev = c.status === "FLOODED_SEVERE" ? 1.0 : c.status === "FLOODED_PED" ? 0.65 : 0.2;
        const yPos = 0.09 + Math.min(visibleDepth * 0.55, 0.22);

        return (
          <group key={c.id} position={[c.x, yPos, c.z]}>
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onSelectCell(c);
              }}
            >
              <circleGeometry args={[r, 36]} />
              <shaderMaterial
                ref={(el) => { matsRef.current[c.id] = el; }}
                transparent
                depthWrite={false}
                vertexShader={WATER_VERT}
                fragmentShader={WATER_FRAG}
                uniforms={{
                  uTime: { value: 0 },
                  uDepth: { value: Math.max(visibleDepth, 0.04) },
                  uSkyTint: { value: skyTint },
                  uSeverity: { value: sev },
                }}
              />
            </mesh>
            {/* Subtle thin architectural contour ring around failed drain cell */}
            {c.water_depth_m >= c.ped_threshold_m && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
                <ringGeometry args={[r * 0.90, r * 0.935, 64]} />
                <meshBasicMaterial
                  color={c.status === "FLOODED_SEVERE" ? "#c0392b" : "#d89b52"}
                  transparent
                  opacity={0.78}
                  side={THREE.DoubleSide}
                />
              </mesh>
            )}
          </group>
        );
      })}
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
        x: (Math.random() - 0.5) * 190,
        y: Math.random() * 52,
        z: (Math.random() - 0.5) * 150,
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
        d.y = 52;
        d.x = (Math.random() - 0.5) * 190;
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
      <meshBasicMaterial color="#cbd5e1" transparent opacity={0.34} depthWrite={false} />
    </instancedMesh>
  );
};
