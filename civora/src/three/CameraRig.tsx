import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { clamp, lerp, mix3, smooth, type Vec3 } from '../shared/math';
import { isMobile } from '../shared/story';
import { pointer, updatePointer } from '../shared/pointer';
import { css, palette } from './palette';

interface Key { t: Vec3; d: number; a: number; e: number; sx: number; sy: number; n: number; sky: [string, string, string] }
// target, distance, azimuth, elevation, screen shift x/y, night, sky gradient — one per scene
const KEYS: Key[] = [
  { t: [0, 0, 0], d: 104, a: 0.52, e: 0.34, sx: 0, sy: -0.52, n: 0.25, sky: ['#0d1a3d', '#4f6196', '#eeb6b2'] },
  { t: [0, 0, 0], d: 96, a: 0.2, e: 0.56, sx: -0.3, sy: -0.05, n: 0.1, sky: ['#16254e', '#5d73a8', '#d9c0cc'] },
  { t: [0, 1, 0], d: 78, a: -0.62, e: 0.62, sx: -0.4, sy: 0, n: 0.15, sky: ['#101d44', '#3f5689', '#b7a8c4'] },
  { t: [0, 8.9, 49], d: 15, a: 0, e: 0.13, sx: 0.3, sy: -0.02, n: 0.22, sky: ['#070d24', '#1d2c57', '#6c6796'] },
  { t: [0, 4, 13], d: 92, a: 0.35, e: 0.45, sx: 0.28, sy: -0.04, n: 0.3, sky: ['#0f1c42', '#465c91', '#d8aebb'] },
  { t: [-1.5, 1, 2], d: 23, a: -0.08, e: 0.48, sx: 0.3, sy: -0.02, n: 0.3, sky: ['#132249', '#526b9e', '#e3bdbd'] },
  { t: [-5, 5, -3], d: 70, a: 0.3, e: 0.36, sx: -0.32, sy: 0, n: 0.9, sky: ['#050a1d', '#14224a', '#40487a'] },
  { t: [-8, 11, -6], d: 46, a: -0.12, e: 0.16, sx: -0.38, sy: -0.02, n: 1, sky: ['#03071a', '#0e1a3d', '#2c3466'] },
  { t: [0, 1, 0], d: 74, a: 0.62, e: 0.6, sx: 0.3, sy: 0, n: 0.25, sky: ['#1a2c58', '#7591c0', '#f2cdb4'] },
  { t: [0, 0, 0], d: 132, a: 0.52, e: 0.4, sx: 0, sy: -0.34, n: 0.12, sky: ['#24407a', '#86a8d6', '#ffe0c0'] },
];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Vec3;

export default function CameraRig({ getS, skyEl }: { getS: () => number; skyEl: React.RefObject<HTMLDivElement> }) {
  const sunRef = useMemo(() => new THREE.DirectionalLight(), []);
  const hemi = useMemo(() => new THREE.HemisphereLight('#e8ecff', '#8d86a8', 1.8), []);

  useFrame(({ camera, scene, size, clock }, dt) => {
    updatePointer(Math.min(dt, 0.1));
    const s = getS(), i = Math.min(9, Math.floor(s)), f = s - i, t = i < 9 ? smooth(0.5, 1, f) : 0;
    const A = KEYS[i], B = KEYS[Math.min(9, i + 1)];
    let d = lerp(A.d, B.d, t), a = lerp(A.a, B.a, t), sx = lerp(A.sx, B.sx, t), sy = lerp(A.sy, B.sy, t);
    let e = lerp(A.e, B.e, t);
    const target = mix3(A.t, B.t, t);
    if (i === 0) d *= 1 - 0.06 * smooth(0, 0.7, f);
    if (i === 4) d = lerp(62, d, smooth(0, 0.6, f));
    if (i === 5) { a += f * 0.22; d *= 1 - 0.12 * smooth(0.2, 0.6, f); }
    if (i === 8) a -= f * 0.3;
    if (isMobile()) { sy = Math.abs(sx) > 0.1 ? 0.34 : sy * 0.3; sx = 0; d *= i === 3 ? 1.15 : 1.55; }
    else d *= clamp(1.55 / (size.width / size.height), 1, 1.6);
    a += Math.sin(clock.elapsedTime * 0.17) * 0.025 + pointer.sx * 0.09 + pointer.drag;
    e = clamp(e + pointer.sy * 0.05, 0.06, 1.2);

    camera.position.set(target[0] + Math.sin(a) * Math.cos(e) * d, target[1] + Math.sin(e) * d, target[2] + Math.cos(a) * Math.cos(e) * d);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    const cam = camera as THREE.PerspectiveCamera;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -sx; // shift the city on screen without rotating it
    cam.projectionMatrix.elements[9] = -sy;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    palette.night = lerp(A.n, B.n, t);
    palette.sky = [0, 1, 2].map((k) => mix3(rgb(A.sky[k]), rgb(B.sky[k]), t)) as [Vec3, Vec3, Vec3];
    if (skyEl.current) skyEl.current.style.background = `linear-gradient(180deg, ${css(palette.sky[0])}, ${css(palette.sky[1])} 52%, ${css(palette.sky[2])})`;

    if (!scene.fog) scene.fog = new THREE.Fog('#000', 80, 220);
    const fog = scene.fog as THREE.Fog;
    fog.color.setRGB(...palette.sky[1], THREE.SRGBColorSpace);
    fog.near = d * 0.9;
    fog.far = d * 2.4;

    // one sun whose shadow box follows the action
    const centre: Vec3 = s >= 2.8 && s < 4.3 ? [0, 4, 30] : [0, 0, 0];
    sunRef.position.set(centre[0] - 45, centre[1] + 68, centre[2] + 40);
    sunRef.target.position.set(...centre);
    sunRef.target.updateMatrixWorld();
    sunRef.intensity = lerp(2.1, 0.9, palette.night);
    sunRef.color.set('#ffe6cf').lerp(new THREE.Color('#7f96e0'), palette.night);
    hemi.intensity = lerp(1.9, 1.0, palette.night);
  });

  const shadow = isMobile() ? 1024 : 2048;
  return (
    <>
      <primitive object={hemi} />
      <primitive object={sunRef} castShadow shadow-mapSize={[shadow, shadow]} shadow-bias={-0.0006}
        shadow-camera-left={-46} shadow-camera-right={46} shadow-camera-top={46} shadow-camera-bottom={-46} shadow-camera-near={1} shadow-camera-far={220} />
      <primitive object={sunRef.target} />
    </>
  );
}
