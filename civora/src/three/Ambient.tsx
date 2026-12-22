import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { hash, smooth } from '../shared/math';
import { boxGeometry, softGeometry } from './geometry';

type Place = (dummy: THREE.Object3D, i: number, t: number, s: number) => void;

function Swarm({ count, color, place, getS }: { count: number; color: string; place: Place; getS: () => number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      dummy.rotation.set(0, 0, 0);
      place(dummy, i, clock.elapsedTime, getS());
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[boxGeometry, undefined, count]} frustumCulled={false}>
      <meshBasicMaterial color={color} />
    </instancedMesh>
  );
}

const birds: Place = (d, i, t) => {
  const bird = Math.floor(i / 2), wing = i % 2 ? 1 : -1;
  const a = t * (0.12 + hash(bird) * 0.08) + bird * 0.9, r = 26 + hash(bird, 2) * 18;
  const flap = Math.abs(Math.sin(t * 7 + bird)) * 0.25;
  d.position.set(Math.cos(a) * r - Math.sin(a) * 0.3 * wing, 15 + hash(bird, 3) * 9 + flap, Math.sin(a) * r + Math.cos(a) * 0.3 * wing);
  d.rotation.y = -a + Math.PI / 2;
  d.scale.set(0.22, 0.07, 0.6);
};
const embers: Place = (d, i, t) => {
  const u = (t * (0.02 + hash(i, 4) * 0.03) + hash(i)) % 1;
  d.position.set((hash(i, 5) - 0.5) * 74, -6 + u * 30, (hash(i, 6) - 0.5) * 62);
  d.rotation.y = t + i;
  d.scale.setScalar(0.07 + hash(i, 7) * 0.1);
};
const rain: Place = (d, i, t, s) => {
  const level = smooth(0.7, 1.25, s) * (s < 6 ? 1 : 0);
  const u = (t * 1.4 + hash(i, 8)) % 1;
  d.position.set((hash(i, 9) - 0.5) * 18, 11 * (1 - u), (hash(i, 10) - 0.5) * 18);
  d.scale.set(0.03 * level, 0.7 * level, 0.03 * level);
};

const CARS: [number, number, number, string][] = [[-14, 0, 0, '#e2603a'], [15, 0, 0.5, '#2b6f9e'], [0, 13, 0.25, '#ffd9a0'], [0, -13, 0.75, '#12927c']];

/** Traffic stays on the outer roads, away from the flooded junction. */
function Cars() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    CARS.forEach(([x, z, phase], i) => {
      const car = refs.current[i];
      if (!car) return;
      const alongX = i > 1, length = alongX ? 42 : 34;
      const at = (((clock.elapsedTime * 0.07 + phase) % 1) * length - length / 2) * (i % 2 ? -1 : 1);
      car.position.set(alongX ? at : x, 0.55, alongX ? z : at);
      car.rotation.y = alongX ? Math.PI / 2 : 0;
    });
  });
  return (
    <>
      {CARS.map(([, , , color], i) => (
        <group key={color} ref={(g) => { refs.current[i] = g; }}>
          <mesh geometry={softGeometry} scale={[1.1, 0.6, 2]} castShadow><meshLambertMaterial color={color} /></mesh>
          <mesh geometry={softGeometry} position={[0, 0.45, -0.1]} scale={[0.95, 0.45, 1]}><meshLambertMaterial color="#233b5c" /></mesh>
        </group>
      ))}
    </>
  );
}

export default function Ambient({ getS }: { getS: () => number }) {
  return (
    <>
      <Cars />
      <Swarm count={28} color="#f4f1ec" place={birds} getS={getS} />
      <Swarm count={70} color="#ffd9a0" place={embers} getS={getS} />
      <Swarm count={90} color="#cfe4ff" place={rain} getS={getS} />
    </>
  );
}
