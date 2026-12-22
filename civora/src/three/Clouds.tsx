import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { hash, lerp, smooth } from '../shared/math';
import { isMobile } from '../shared/story';
import { palette } from './palette';

interface Puff { x: number; y: number; z: number; size: number; seed: number; alpha: number; front: boolean }

function makePuffs(density: number) {
  const puffs: Puff[] = [];
  const cluster = (x: number, y: number, z: number, size: number, n: number, front: boolean) => {
    for (let i = 0; i < n; i++) {
      const r = (k: number) => hash(puffs.length + k, i + (front ? 1 : 0)) - 0.5;
      puffs.push({ x: x + r(1) * size * 2.4, y: y + r(2) * size * 0.6, z: z + r(3) * size * 1.4, size: size * (0.55 + hash(i, x) * 0.55), seed: hash(i + x, z), alpha: 0.5 + hash(z, i) * 0.35, front });
    }
  };
  const ringCount = Math.round(34 * density);
  for (let i = 0; i < ringCount; i++) { const a = (i / ringCount) * Math.PI * 2, r = 50 + hash(i) * 45; cluster(Math.cos(a) * r, -17 + hash(i, 2) * 10, Math.sin(a) * r, 8 + hash(i, 3) * 6, 10, false); }
  for (let i = 0; i < 22 * density; i++) cluster((hash(i, 5) - 0.5) * 120, -30 - hash(i, 6) * 8, (hash(i, 7) - 0.5) * 120, 13, 8, false);
  for (let i = 0; i < 14 * density; i++) cluster((i % 2 ? 1 : -1) * (5 + hash(i, 8) * 34), -4 + hash(i, 9) * 18, 38 + hash(i, 10) * 24, 6 + hash(i, 11) * 4, 11, true);
  return puffs;
}

const vertex = /* glsl */ `
attribute vec4 aPos; attribute vec2 aInfo;
varying vec2 vUv; varying vec2 vInfo; varying float vDepth;
void main() {
  vec4 v = viewMatrix * vec4(aPos.xyz, 1.0);
  v.xy += position.xy * aPos.w;
  vUv = position.xy; vInfo = aInfo; vDepth = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const fragment = /* glsl */ `
uniform vec3 uTop; uniform vec3 uBottom; uniform float uDensity; uniform float uTime;
varying vec2 vUv; varying vec2 vInfo; varying float vDepth;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
void main() {
  vec2 u = vUv * 2.3 + vInfo.x * 31.0;
  float k = noise(u + uTime * 0.04) * 0.6 + noise(u * 2.3) * 0.28 + noise(u * 5.1) * 0.12;
  float a = smoothstep(1.0, 0.15, length(vUv) + (k - 0.5) * 0.85) * vInfo.y * uDensity * smoothstep(3.0, 22.0, vDepth);
  gl_FragColor = vec4(mix(uBottom, uTop, clamp(vUv.y * 0.75 + 0.55 + (k - 0.5) * 0.5, 0.0, 1.0)), a);
}`;

/** Camera-facing puffs clustered in 3D, sorted back to front each frame. */
export default function Clouds({ getS }: { getS: () => number }) {
  const puffs = useMemo(() => makePuffs(isMobile() ? 0.55 : 1), []);
  const order = useRef(puffs.map((_, i) => ({ i, x: 0, depth: 0 })));
  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(puffs.length * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(puffs.length * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = puffs.length;
    return g;
  }, [puffs]);
  const uniforms = useMemo(() => ({ uTop: { value: new THREE.Vector3(1, 1, 1) }, uBottom: { value: new THREE.Vector3(0.5, 0.55, 0.7) }, uDensity: { value: 0.6 }, uTime: { value: 0 } }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ camera, clock }) => {
    const s = getS(), t = clock.elapsedTime, apart = smooth(0.45, 1.15, s);
    const m = camera.matrixWorldInverse.elements;
    for (const item of order.current) {
      const q = puffs[item.i];
      item.x = q.x + (q.front ? Math.sign(q.x) * apart * 70 : 0) + Math.sin(t * 0.05 + q.seed * 9) * 2;
      item.depth = item.x * m[2] + q.y * m[6] + q.z * m[10];
    }
    order.current.sort((a, b) => a.depth - b.depth);
    const pos = geometry.getAttribute('aPos') as THREE.InstancedBufferAttribute;
    const info = geometry.getAttribute('aInfo') as THREE.InstancedBufferAttribute;
    order.current.forEach((item, n) => {
      const q = puffs[item.i];
      pos.setXYZW(n, item.x, q.y, q.z, q.size);
      info.setXY(n, q.seed, q.alpha * (q.front ? 1 - smooth(0.9, 1.2, s) : 1));
    });
    pos.needsUpdate = true;
    info.needsUpdate = true;

    const night = palette.night;
    uniforms.uTop.value.fromArray(palette.sky[2].map((v) => lerp(v, 1, lerp(0.5, 0.02, night))));
    uniforms.uBottom.value.fromArray(palette.sky[1].map((v, k) => lerp(v, palette.sky[2][k], 0.3)));
    uniforms.uDensity.value = lerp(0.55, 0.82, smooth(0.4, 1, s));
    uniforms.uTime.value = t;
  });

  return (
    <mesh geometry={geometry} frustumCulled={false} renderOrder={5}>
      <shaderMaterial vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} />
    </mesh>
  );
}
