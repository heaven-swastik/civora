import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { AGENTS } from '../sim/data';
import { smooth } from '../shared/math';
import { boxGeometry, softGeometry } from './geometry';
import Label from './Label';
import { agentPose } from './poses';

const CORE = new THREE.Vector3(-8, 13.5, -6.5);
const PACKETS = 30;

/** Data packets arcing between a moving agent and the core. */
function Stream({ agent, getS, color, inbound }: { agent: number; getS: () => number; color: string; inbound: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const from = useMemo(() => new THREE.Vector3(), []);
  const to = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const s = getS();
    const amount = inbound
      ? (s > 5.75 && s < 7.85 ? smooth(5.8 + agent * 0.04, 6.3 + agent * 0.04, s) : 0)
      : (s > 7.75 && s < 8.7 ? smooth(7.8, 8.25, s) : 0);
    mesh.visible = amount > 0;
    if (!amount) return;
    const [x, y, z] = agentPose(agent, s, clock.elapsedTime).p;
    (inbound ? from : to).set(x, y + 3, z);
    (inbound ? to : from).copy(CORE);
    for (let k = 0; k < PACKETS; k++) {
      const u = (k / PACKETS + clock.elapsedTime * 0.28 + agent * 0.13) % 1;
      dummy.position.lerpVectors(from, to, u);
      dummy.position.y += Math.sin(u * Math.PI) * 7;
      dummy.rotation.y = u * 9;
      dummy.scale.setScalar(u > amount ? 0 : 0.14 + 0.2 * Math.sin(u * Math.PI));
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[boxGeometry, undefined, PACKETS]} frustumCulled={false}>
      <meshBasicMaterial color={color} toneMapped={false} />
    </instancedMesh>
  );
}

export default function ParentAI({ getS }: { getS: () => number }) {
  const core = useRef<THREE.Mesh>(null);
  const orbit = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const s = getS(), t = clock.elapsedTime;
    const grow = smooth(5.8, 6.2, s) * 0.6 + smooth(6.8, 7.2, s) * 0.4;
    if (core.current) { core.current.rotation.set(0.6, t * 0.5, 0); core.current.scale.setScalar(1.5 + grow); }
    if (orbit.current) { orbit.current.rotation.y = -t * 0.25; orbit.current.scale.setScalar(1 + grow * 0.5); }
  });

  return (
    <group>
      <mesh ref={core} geometry={softGeometry} position={CORE}>
        <meshBasicMaterial color="#ff8a63" />
      </mesh>
      <group ref={orbit} position={CORE}>
        {Array.from({ length: 12 }, (_, k) => {
          const a = (k / 12) * Math.PI * 2;
          return (
            <mesh key={k} geometry={softGeometry} position={[Math.cos(a) * 3, 0, Math.sin(a) * 3]} rotation-y={-a} scale={[0.35, 0.35, 1.1]}>
              <meshBasicMaterial color={k % 3 ? '#ff6a4d' : '#ffd9a0'} />
            </mesh>
          );
        })}
      </group>
      {AGENTS.map((a, i) => <Stream key={a.name} agent={i} getS={getS} color={i ? '#9fe3ff' : '#ff6a4d'} inbound />)}
      {[0, 2, 3].map((i) => <Stream key={i} agent={i} getS={getS} color="#ffd9a0" inbound={false} />)}
      <Label get={() => {
        const s = getS();
        return { position: [CORE.x, CORE.y + 4, CORE.z], text: s < 7 ? 'PARENT AI · RECEIVING' : 'PARENT AI · DECIDING', visible: s > 5.9 && s < 8, tone: 'bad' };
      }} />
    </group>
  );
}
