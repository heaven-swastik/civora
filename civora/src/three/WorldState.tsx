import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { getSim, isVerified } from '../sim/store';
import { smooth } from '../shared/math';
import { boxGeometry, softGeometry } from './geometry';
import Label from './Label';

/** 0 = still flooded, 1 = drained. */
function drainAt(s: number, live: boolean) {
  const verified = isVerified(getSim());
  if (live) return verified ? 1 : 0;
  return verified ? smooth(8.2, 8.3, s) : smooth(8.25, 8.75, s);
}

const AMBULANCE: [number, number, number][][] = [
  [[0, 0.85, 0], [1.5, 1.15, 2.5]], [[0, 0.75, 1.5], [1.4, 0.95, 0.8]], [[0, 0.8, 0], [1.54, 0.2, 2.4]],
  [[0.75, 0.3, 0.85], [0.2, 0.5, 0.5]], [[-0.75, 0.3, 0.85], [0.2, 0.5, 0.5]], [[0.75, 0.3, -0.8], [0.2, 0.5, 0.5]], [[-0.75, 0.3, -0.8], [0.2, 0.5, 0.5]],
];
const AMBULANCE_COLORS = ['#f1ece6', '#f1ece6', '#ff6a4d', '#171a26', '#171a26', '#171a26', '#171a26'];
const DASHES = Array.from({ length: 22 }, (_, i) => -18 + i * 1.7);
const DETOUR: [number, number, number, number][] = [[-7.7, 13, 13, 0.28], [-14, 0, 0.28, 26], [-7, -13, 14, 0.28]];

export default function WorldState({ getS, live }: { getS: () => number; live: boolean }) {
  const water = useRef<THREE.Mesh>(null);
  const alertRing = useRef<THREE.Mesh>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const routes = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const s = getS(), t = clock.elapsedTime, drain = drainAt(s, live);
    const level = smooth(0.7, 1.25, s) * (1 - drain);
    if (water.current) {
      water.current.visible = level > 0.01;
      water.current.scale.setScalar(7 * Math.sqrt(Math.max(level, 0.0001)) * (1 + Math.sin(t * 2) * 0.006));
    }
    const flagged = s >= 1 && drain < 0.95 && (s < 5 || s >= 5.55);
    const cleared = drain > 0.3 && s < 9;
    if (alertRing.current) {
      alertRing.current.visible = flagged || cleared;
      (alertRing.current.material as THREE.MeshBasicMaterial).color.set(drain > 0.6 ? '#9fe3ff' : '#ff6a4d');
    }
    if (pulse.current) {
      const k = (t * 0.6) % 1;
      pulse.current.visible = flagged;
      pulse.current.scale.setScalar(2 + k * 6);
      (pulse.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * (1 - drain);
    }
    if (routes.current) routes.current.visible = s > 1;
  });

  const badRoute = (z: number) => Math.abs(z) < 6;

  return (
    <group>
      <mesh ref={water} rotation-x={-Math.PI / 2} position-y={0.22}>
        <circleGeometry args={[1, 64]} />
        <meshLambertMaterial color="#335a8e" transparent opacity={0.86} depthWrite={false} />
      </mesh>
      <mesh ref={alertRing} rotation-x={-Math.PI / 2} position-y={0.3} scale={7.6}>
        <ringGeometry args={[0.92, 1, 72]} />
        <meshBasicMaterial color="#ff6a4d" toneMapped={false} />
      </mesh>
      <mesh ref={pulse} rotation-x={-Math.PI / 2} position-y={0.32}>
        <ringGeometry args={[0.93, 1, 72]} />
        <meshBasicMaterial color="#ff6a4d" transparent depthWrite={false} />
      </mesh>

      <group ref={routes}>
        {DASHES.map((z) => (
          <mesh key={z} geometry={boxGeometry} position={[1.2, 0.17, z]} scale={[0.22, 0.06, 1]}>
            <meshBasicMaterial color={badRoute(z) ? '#ff6a4d' : '#d9ccd6'} />
          </mesh>
        ))}
        {DETOUR.map(([x, z, w, d]) => (
          <mesh key={`${x}:${z}`} geometry={boxGeometry} position={[x, 0.2, z]} scale={[w, 0.07, d]}>
            <meshBasicMaterial color="#3fd0a6" />
          </mesh>
        ))}
      </group>

      <group position={[1.3, 0, -8.6]}>
        {AMBULANCE.map(([p, s], i) => (
          <mesh key={i} geometry={softGeometry} position={p} scale={s} castShadow>
            <meshLambertMaterial color={AMBULANCE_COLORS[i]} />
          </mesh>
        ))}
      </group>

      <Label get={() => {
        const s = getS(), drain = drainAt(s, live), verified = isVerified(getSim());
        const text = drain > 0.6 ? (verified ? 'VERIFIED CLEAR' : 'SIMULATED CLEAR · UNVERIFIED') : `${(getSim().issue.depth * (1 - drain)).toFixed(2)}m FLOOD`;
        const visible = (s > 1 && s < 2.75) || (s >= 5.55 && s < 6.95) || (s >= 8 && s < 9);
        return { position: [0, 4.2, 0], text, visible, tone: drain > 0.6 ? 'good' : 'bad' };
      }} />
      <Label get={() => {
        const s = getS();
        return { position: [1.3, 2.8, -8.6], text: 'AMB-01', visible: (s > 1 && s < 2.75) || (s >= 5.55 && s < 6.95) };
      }} />
    </group>
  );
}
