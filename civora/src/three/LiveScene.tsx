import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import City from './City';
import Humans from './Humans';
import WorldState from './WorldState';

const getS = () => 2; // flooded ward, residents walking

export default function LiveScene() {
  return (
    <Canvas flat shadows="soft" dpr={[1, 1.5]} camera={{ position: [34, 34, 44], fov: 35 }}>
      <hemisphereLight args={['#e8ecff', '#8d86a8', 1.8]} />
      <directionalLight position={[-45, 68, 40]} intensity={2} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-46} shadow-camera-right={46} shadow-camera-top={46} shadow-camera-bottom={-46} shadow-camera-far={220} />
      <City getS={getS} />
      <Humans getS={getS} />
      <WorldState getS={getS} live />
      <OrbitControls enableDamping minDistance={18} maxDistance={120} maxPolarAngle={1.45} />
    </Canvas>
  );
}
