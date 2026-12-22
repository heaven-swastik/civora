import type { Vec3 } from '../shared/math';

/** Written by the camera rig every frame, read by sky, fog, lights and clouds. Values are 0–1 sRGB. */
export const palette: { night: number; sky: [Vec3, Vec3, Vec3] } = {
  night: 0.25,
  sky: [[0.05, 0.1, 0.24], [0.31, 0.38, 0.59], [0.93, 0.71, 0.69]],
};
export const css = (c: Vec3) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
