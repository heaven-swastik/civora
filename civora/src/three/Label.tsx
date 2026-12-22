import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';

interface Props {
  get: () => { position: [number, number, number]; text: string; visible: boolean; tone?: 'plain' | 'bad' | 'good' };
}
const TONE = { plain: '', bad: '!bg-[#1c1018] !text-alert border border-alert', good: '!bg-[#0e2233] !text-calm border border-calm' };

/** A DOM label pinned to a moving point, updated without React re-renders. */
export default function Label({ get }: Props) {
  const group = useRef<THREE.Group>(null);
  const el = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const { position, text, visible, tone = 'plain' } = get();
    group.current?.position.set(...position);
    if (!el.current) return;
    el.current.style.display = visible ? '' : 'none';
    el.current.textContent = text;
    el.current.className = `world-label ${TONE[tone]}`;
  });
  return (
    <group ref={group}>
      <Html center zIndexRange={[10, 0]}><div ref={el} className="world-label" style={{ display: 'none' }} /></Html>
    </group>
  );
}
