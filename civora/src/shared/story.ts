import { useSyncExternalStore } from 'react';
import { clamp, smooth, type Vec3 } from './math';

/** `s` is story position: the integer part is the scene (0–9), the fraction is progress inside it. */
export const story = { s: 0, target: 0 };
const listeners = new Set<() => void>();
export const notifyStory = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Re-renders only when the selected (primitive) value changes. */
export function useStory<T extends string | number | boolean>(select: (s: number) => T): T {
  return useSyncExternalStore(subscribe, () => select(story.s));
}
/** Which of the six agents is being introduced, from progress through scene 3. */
export const focusedAgent = (f: number) => Math.min(5, Math.floor(clamp((f - 0.06) / 0.66) * 6));
export const RING_RADIUS = 5.6;
export const RING_Z = 44;
/** Continuous carousel position: holds on each agent, then glides to the next. */
export const turn = (f: number) => {
  const u = clamp((f - 0.06) / 0.66) * 6, k = Math.min(5, Math.floor(u));
  return k === 0 ? 0 : k - 1 + smooth(0, 0.28, u - k);
};
export const ringSpot = (i: number, rotation: number) => {
  const yaw = (i - rotation) * (Math.PI / 3);
  return { p: [Math.sin(yaw) * RING_RADIUS, 7.4, RING_Z + Math.cos(yaw) * RING_RADIUS] as Vec3, yaw };
};
export const isMobile = () => window.matchMedia('(max-width: 760px)').matches;
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
