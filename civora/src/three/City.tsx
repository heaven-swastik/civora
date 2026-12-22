import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildCity, type Box } from './cityData';
import { boxGeometry, softGeometry } from './geometry';

/** One draw call per list, however many boxes. */
function Voxels({ boxes, geometry }: { boxes: Box[]; geometry: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    boxes.forEach((box, i) => {
      dummy.position.set(...box.p);
      dummy.scale.set(...box.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(box.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [boxes]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, boxes.length]} castShadow receiveShadow frustumCulled={false}>
      <meshLambertMaterial />
    </instancedMesh>
  );
}

export default function City({ getS }: { getS: () => number }) {
  const { hard, soft, stage } = useMemo(buildCity, []);
  const stageRef = useRef<THREE.Group>(null);
  useFrame(() => { const s = getS(); if (stageRef.current) stageRef.current.visible = s >= 2.8 && s < 4.3; });
  return (
    <group>
      <Voxels boxes={hard} geometry={boxGeometry} />
      <Voxels boxes={soft} geometry={softGeometry} />
      <group ref={stageRef}><Voxels boxes={stage} geometry={boxGeometry} /></group>
    </group>
  );
}
