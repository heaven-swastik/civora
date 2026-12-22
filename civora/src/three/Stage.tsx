import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { RING_RADIUS, RING_Z } from '../shared/story';

/** Floor rings, pulse and spotlight for the carousel. */
export default function Stage({ getS }: { getS: () => number }) {
  const root = useRef<THREE.Group>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const s = getS();
    if (root.current) root.current.visible = s >= 2.8 && s < 4;
    if (light.current) light.current.intensity = s >= 2.8 && s < 4 ? 60 : 0;
    if (!pulse.current) return;
    const k = (clock.elapsedTime * 0.8) % 1;
    pulse.current.scale.setScalar(1 + k * 2.6);
    (pulse.current.material as THREE.MeshBasicMaterial).opacity = 1 - k;
  });
  const ring = (radius: number, y: number, z: number, color: string, opacity: number) => (
    <mesh rotation-x={-Math.PI / 2} position={[0, y, z]} scale={radius}>
      <ringGeometry args={[0.93, 1, 72]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
  return (
    <>
    {/* stays outside the hidden group: changing the light count would recompile every material mid-scroll */}
    <pointLight ref={light} position={[0, 11, RING_Z + RING_RADIUS + 2]} color="#ffdcb8" distance={14} intensity={0} />
    <group ref={root}>
      {ring(RING_RADIUS + 1.1, 7.45, RING_Z, '#ffd9a0', 0.55)}
      {ring(8.4, 7.45, RING_Z, '#9fe3ff', 0.35)}
      {ring(1.5, 7.46, RING_Z + RING_RADIUS, '#ff6a4d', 0.95)}
      <mesh ref={pulse} rotation-x={-Math.PI / 2} position={[0, 7.47, RING_Z + RING_RADIUS]}>
        <ringGeometry args={[0.93, 1, 72]} />
        <meshBasicMaterial color="#ffd9a0" transparent depthWrite={false} />
      </mesh>
      <mesh position={[0, 11.4, RING_Z + RING_RADIUS]}>
        <cylinderGeometry args={[0.5, 1.8, 8, 32, 1, true]} />
        <meshBasicMaterial color="#ffe9c8" transparent opacity={0.09} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
    </group>
    </>
  );
}
