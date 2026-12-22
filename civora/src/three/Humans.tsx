import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { AGENTS } from '../sim/data';
import type { Agent } from '../sim/types';
import { taps } from '../shared/pointer';
import { focusedAgent } from '../shared/story';
import { softGeometry } from './geometry';
import Label from './Label';
import { agentPose } from './poses';

type V = [number, number, number];
function Part({ p, s, c }: { p: V; s: V; c: string }) {
  return (
    <mesh geometry={softGeometry} position={p} scale={s} castShadow userData={{ base: c }}>
      <meshLambertMaterial color={c} />
    </mesh>
  );
}

interface HumanProps { agent: Agent; index: number; getS: () => number; onSelect?: (index: number) => void }
function Human({ agent, index, getS, onSelect }: HumanProps) {
  const tapped = useRef(false);
  const root = useRef<THREE.Group>(null);
  const legs = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const arms = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const dimmed = useRef(false);

  useFrame(({ clock }) => {
    const g = root.current;
    if (!g) return;
    const s = getS(), pose = agentPose(index, s, clock.elapsedTime);
    const front = s >= 3 && s < 4 && focusedAgent(s - 3) === index;
    const size = s >= 2.8 && s < 4 ? (front ? 1.85 : 1.3) : 1.45;
    // a tap starts a jump on the next frame, so it uses the render clock
    if (tapped.current) { tapped.current = false; taps[index] = clock.elapsedTime; }
    const since = (clock.elapsedTime - (taps[index] ?? -9)) / 0.7;
    const jump = since >= 0 && since < 1 ? Math.sin(since * Math.PI) : 0;
    g.position.set(pose.p[0], pose.p[1] + jump * 1.6, pose.p[2]);
    g.rotation.y = pose.yaw;
    g.scale.set(size, size * pose.squash, size);
    const swing = Math.sin(pose.gait) * pose.amp;
    [-1, 1].forEach((k, n) => {
      if (legs[n].current) legs[n].current!.rotation.x = swing * k;
      if (arms[n].current) arms[n].current!.rotation.x = (pose.wave || jump > 0.05) && k > 0 ? -2.6 + Math.sin(pose.gait * 3) * 0.2 : -swing * k;
    });
    // spotlight the agent being introduced by dimming the others
    const dim = s >= 3 && s < 4 && focusedAgent(s - 3) !== index;
    if (dim !== dimmed.current) {
      dimmed.current = dim;
      g.traverse((o) => {
        if (o instanceof THREE.Mesh && o.userData.base) (o.material as THREE.MeshLambertMaterial).color.set(o.userData.base).multiplyScalar(dim ? 0.45 : 1);
      });
    }
  });

  return (
    <>
      <group ref={root}
        onClick={(e) => { e.stopPropagation(); tapped.current = true; onSelect?.(index); }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}>
        {[-1, 1].map((k, n) => (
          <group key={`leg${k}`} ref={legs[n]} position={[k * 0.13, 0.78, 0]}>
            <Part p={[0, -0.34, 0]} s={[0.21, 0.7, 0.24]} c="#1d2136" />
            <Part p={[0, -0.72, 0.06]} s={[0.23, 0.14, 0.38]} c="#0f1220" />
          </group>
        ))}
        {[-1, 1].map((k, n) => (
          <group key={`arm${k}`} ref={arms[n]} position={[k * 0.37, 1.38, 0]}>
            <Part p={[0, -0.26, 0]} s={[0.17, 0.56, 0.19]} c={agent.shirt} />
            <Part p={[0, -0.6, 0]} s={[0.15, 0.18, 0.16]} c="#b98562" />
          </group>
        ))}
        <Part p={[0, 1.1, 0]} s={[0.54, 0.68, 0.32]} c={agent.shirt} />
        <Part p={[0, 0.8, 0]} s={[0.56, 0.1, 0.34]} c="#141729" />
        <Part p={[0, 1.49, 0]} s={[0.16, 0.12, 0.16]} c="#b98562" />
        <Part p={[0, 1.77, 0]} s={[0.46, 0.46, 0.44]} c="#c99470" />
        <Part p={[0, 2.0, -0.02]} s={[0.52, 0.18, 0.5]} c={agent.hair} />
        <Part p={[0, 1.8, -0.19]} s={[0.52, 0.4, 0.14]} c={agent.hair} />
        <Part p={[-0.11, 1.78, 0.222]} s={[0.065, 0.075, 0.03]} c="#191316" />
        <Part p={[0.11, 1.78, 0.222]} s={[0.065, 0.075, 0.03]} c="#191316" />
        <Part p={[0, 1.64, 0.222]} s={[0.13, 0.035, 0.03]} c="#7c4a3c" />
      </group>
      <Label get={() => {
        const s = getS();
        const [x, y, z] = root.current?.position.toArray() ?? [0, 0, 0];
        const visible = (s > 0.6 && s < 2.8) || (s >= 4.45 && s < 6.9) || (s >= 8 && s <= 9.05);
        return { position: [x, y + 3.5, z], text: agent.name, visible };
      }} />
    </>
  );
}

export default function Humans({ getS, onSelect }: { getS: () => number; onSelect?: (index: number) => void }) {
  return <>{AGENTS.map((a, i) => <Human key={a.name} agent={a} index={i} getS={getS} onSelect={onSelect} />)}</>;
}
