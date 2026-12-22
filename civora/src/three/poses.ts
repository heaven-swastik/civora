import { AGENTS } from '../sim/data';
import { clamp, mix3, smooth, type Vec3 } from '../shared/math';
import { focusedAgent, ringSpot, turn } from '../shared/story';

export interface Pose { p: Vec3; yaw: number; gait: number; amp: number; squash: number; wave: boolean }

function walking(i: number, time: number): Pose {
  const [px, pz] = AGENTS[i].post;
  const w = time * 0.45 + i * 2, r = 1.5, odd = i % 2 === 1, forward = Math.cos(w) > 0;
  return {
    p: [px + (odd ? Math.sin(w) * r : 0), 0.1, pz + (odd ? 0 : Math.sin(w) * r)],
    yaw: odd ? (forward ? 1.5708 : -1.5708) : forward ? 0 : Math.PI,
    gait: time * 6 + i, amp: 0.55, squash: 1, wave: false,
  };
}

/** Where agent `i` is at story position `s`. Pure, so scrolling backwards works. */
export function agentPose(i: number, s: number, time: number): Pose {
  const spot = ringSpot(i, s < 4 ? turn(s - 3) : 5);
  const stage = spot.p;
  const still = { amp: 0, gait: 0, squash: 1, wave: false };

  if (s >= 2.8 && s < 4) {
    const on = s >= 3 && focusedAgent(s - 3) === i;
    // the agent arriving at the front jumps, spins once and waves
    const l = clamp((clamp((s - 3.06) / 0.66) * 6 - i - (i ? 0.3 : 0.05)) / 0.45), hop = on ? Math.sin(l * Math.PI) : 0;
    return {
      p: [stage[0], stage[1] + hop * 1.5, stage[2]],
      yaw: spot.yaw + (on ? smooth(0, 1, l) * Math.PI * 2 + Math.sin(time * 0.9) * 0.3 : 0),
      gait: time * (on ? 3 : 2) + i, amp: on ? 0.18 : 0.04,
      squash: on && l > 0.9 ? 1 - 0.2 * Math.sin((l - 0.9) * 31.4) : 1, wave: on,
    };
  }
  if (s >= 4 && s < 5) {
    const f = s - 4, start = 0.12 + i * 0.075, u = clamp((f - start) / 0.3), end = walking(i, time);
    if (u <= 0) return { ...still, p: stage, yaw: spot.yaw, squash: 1 - 0.12 * smooth(start - 0.07, start, f) };
    if (u < 1) {
      const p = mix3(stage, end.p, u);
      p[1] += Math.sin(u * Math.PI) * 14;
      return { p, yaw: Math.PI + u * Math.PI * 2, gait: u * 9, amp: 0.9, squash: 1.08, wave: true };
    }
    const land = (f - start - 0.3) / 0.12;
    if (land < 1) return { ...still, p: end.p, yaw: 0, squash: 1 - 0.35 * Math.sin(clamp(land) * Math.PI) * (1 - clamp(land) * 0.5) };
    return end;
  }
  const pose = walking(i, time);
  if (i === 0 && s >= 5 && s < 8) {
    const u = smooth(5.05, 5.4, s);
    return { p: mix3([-2.2, 0.1, 13], [-1.6, 0.1, 6.2], u), yaw: Math.PI, amp: u > 0 && u < 1 ? 0.6 : 0, gait: u * 30, squash: s > 5.42 && s < 5.6 ? 0.86 : 1, wave: false };
  }
  if (s >= 8 && s < 9 && i < 3) {
    const spots: Vec3[] = [[-1.6, 0.1, 6.2], [2.6, 0.1, 6], [-6, 0.1, -1.4]];
    return { ...pose, p: mix3(pose.p, spots[i], smooth(8.45, 8.8, s)) };
  }
  return pose;
}
