import { Canvas, useFrame } from '@react-three/fiber';
import { story, notifyStory, reducedMotion } from '../shared/story';
import Ambient from './Ambient';
import CameraRig from './CameraRig';
import City from './City';
import Clouds from './Clouds';
import Humans from './Humans';
import ParentAI from './ParentAI';
import Stage from './Stage';
import WorldState from './WorldState';

const getS = () => story.s;

/** Eases the story position towards the scroll position, once per frame, before anything reads it. */
function Director() {
  useFrame((_, dt) => {
    story.s = reducedMotion() ? story.target : story.s + (story.target - story.s) * (1 - Math.exp(-Math.min(dt, 0.1) * 5.5));
    notifyStory();
  });
  return null;
}

interface Props { skyEl: React.RefObject<HTMLDivElement>; onSelect: (index: number) => void }
export default function StoryScene({ skyEl, onSelect }: Props) {
  return (
    <Canvas eventSource={document.getElementById('root')!} eventPrefix="client" flat shadows="soft" dpr={[1, 1.5]} camera={{ fov: 35.5, near: 0.5, far: 600 }} style={{ pointerEvents: 'none' }}>
      <Director />
      <CameraRig getS={getS} skyEl={skyEl} />
      <City getS={getS} />
      <Humans getS={getS} onSelect={onSelect} />
      <Stage getS={getS} />
      {!reducedMotion() && <Ambient getS={getS} />}
      <WorldState getS={getS} live={false} />
      <ParentAI getS={getS} />
      <Clouds getS={getS} />
    </Canvas>
  );
}
