import { hash } from '../shared/math';

export interface Box { p: [number, number, number]; s: [number, number, number]; c: string }

/** The whole ward as boxes. `hard` = crisp voxels, `soft` = rounded (tree crowns, tanks). */
export function buildCity() {
  const hard: Box[] = [], soft: Box[] = [], stage: Box[] = [];
  const add = (list: Box[], x: number, y: number, z: number, w: number, h: number, d: number, c: string) =>
    list.push({ p: [x, y, z], s: [w, h, d], c });
  const B = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => add(hard, x, y, z, w, h, d, c);
  const R = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => add(soft, x, y, z, w, h, d, c);

  // floating voxel island
  for (let x = -29; x <= 29; x += 2) for (let z = -23; z <= 23; z += 2) {
    const e = Math.max(Math.abs(x) / 30, Math.abs(z) / 24), r = hash(x, z), edge = Math.abs(x) > 25 || Math.abs(z) > 19;
    if (e > 0.9 && r > 0.72 && Math.abs(x) + Math.abs(z) > 44) continue;
    B(x, -0.6, z, 2, 1.2, 2, edge ? (r > 0.5 ? '#93b98f' : '#9fc29a') : '#e0d0cd');
    const depth = Math.max(1, Math.round((1 - e) * 11 + r * 3));
    B(x, -2.2, z, 2, 2, 2, r > 0.5 ? '#8a6a5c' : '#7b5d55');
    if (depth > 1) { const h = depth * 1.25; B(x, -3.2 - h / 2, z, 2, h, 2, ['#55506b', '#4a4763', '#615873'][Math.floor(r * 3)]); }
  }

  // roads
  const road = (x: number, z: number, w: number, d: number) => {
    B(x, 0.03, z, w, 0.08, d, '#ada0b4');
    B(x, 0.02, z, w + (w > d ? 0 : 1), 0.05, d + (w > d ? 1 : 0), '#ecdfdc');
  };
  road(0, 0, 5, 42); road(0, 0, 54, 5); road(-14, 0, 3, 36); road(15, 0, 3, 36); road(0.5, -13, 44, 3); road(0, 13, 44, 3);
  for (let k = -19; k <= 19; k += 3) if (Math.abs(k) > 4) B(0, 0.09, k, 0.18, 0.04, 1.3, '#2f3d78');
  for (let k = -25; k <= 25; k += 3) if (Math.abs(k) > 4) B(k, 0.09, 0, 1.3, 0.04, 0.18, '#2f3d78');
  for (let k = -2; k <= 2; k++) for (const side of [3.8, -3.8]) { B(k, 0.1, side, 0.5, 0.04, 1.6, '#f3ebe8'); B(side, 0.1, k, 1.6, 0.04, 0.5, '#f3ebe8'); }

  // park
  B(7.4, 0.08, 7.4, 7, 0.1, 7, '#b9cbb2');
  for (const [a, b] of [[6, 6], [8.4, 6], [6, 8.4]]) B(a, 0.16, b, 2.1, 0.08, 2.1, '#2c5161');

  // buildings: x, z, width, depth, floors, roof trim
  const buildings: [number, number, number, number, number, string][] = [
    [-20, 7, 7, 6, 3, '#c8892f'], [-7.8, 17.6, 6, 5, 6, '#122630'], [-8, 7, 5, 5, 3, '#4a4e55'], [-21, -6, 7, 6, 6, '#5b3a2e'],
    [-8, -6.5, 6, 5, 4, '#8a3322'], [-7, -17.6, 7, 5, 3, '#2e3846'], [8, -6.8, 6, 5, 3, '#6b4a35'], [7.6, -18, 6, 5, 7, '#9a4a35'],
    [21, -7, 6, 6, 5, '#7a2f20'], [21, 7, 6, 6, 6, '#8a2f1c'], [8.2, 18, 6, 5, 5, '#2b4a30'], [20, 17, 5, 5, 3, '#0d8c6a'],
    [-21, 17, 6, 5, 4, '#35543c'], [21, -18, 6, 5, 2, '#16977d'], [-21, -18, 6, 5, 3, '#55646c'],
  ];
  for (const [x, z, w, d, floors, trim] of buildings) {
    const wall = trim === '#122630' ? '#1d3038' : ['#dccbbb', '#d8c2b0', '#d9d0c8'][Math.floor(hash(x, z) * 3)];
    const h = floors * 1.5 + 0.4;
    B(x, h / 2, z, w, h, d, wall);
    for (let i = 0; i < floors; i++) {
      const y = 1.1 + i * 1.5;
      B(x, y, z, w + 0.08, 0.62, d * 0.82, '#6b7399');
      B(x, y, z, w * 0.84, 0.62, d + 0.08, '#6b7399');
      B(x, y + 0.66, z, w + 0.22, 0.13, d + 0.22, '#efe4df');
    }
    B(x, h + 0.12, z, w + 0.1, 0.24, d + 0.1, '#e6d6d1');
    B(x, h + 0.38, z + d / 2, w + 0.3, 0.45, 0.3, trim);
    B(x, h + 0.38, z - d / 2, w + 0.3, 0.45, 0.3, trim);
    B(x - 0.8, h + 0.75, z, 1.7, 1.1, 1.6, '#d3bfb1');
    R(x + 0.8, h + 0.65, z - 0.5, 0.75, 0.9, 0.75, '#173a55');
  }

  // voxel trees and streetlights
  const trees = [[-4, 9], [-4.2, 17], [4, 11], [4.2, -9], [4.4, 17], [11, 4], [12, 11], [-11, 4], [-11, -9], [-17, 11], [-25, 2], [-25, 12], [11.5, -16], [18, -12], [18, 2.8], [25, -1], [25, 12], [-4, -10], [-18, -13], [3.8, 7.8], [11, 18], [-14, 19]];
  for (const [x, z] of trees) {
    B(x, 1, z, 0.42, 2, 0.42, '#3d2a22');
    R(x, 2.6, z, 2, 1.5, 2, hash(x, z) > 0.5 ? '#2f5a30' : '#284f2a');
    R(x + 0.25, 3.6, z - 0.15, 1.25, 1, 1.25, '#3d6b38');
    R(x - 0.8, 2.3, z + 0.6, 1, 0.9, 1, '#356233');
  }
  for (const [x, z] of [[-3, 5.6], [3, -5.6], [-3, -14.8], [3, 14.8], [-12, 2.8], [12, -2.8], [-3, 11], [3, -11], [17, 14.8]]) {
    const k = x < 0 ? 1 : -1;
    B(x, 1.8, z, 0.16, 3.6, 0.16, '#3b3d52'); B(x + k * 0.35, 3.6, z, 0.9, 0.18, 0.28, '#3b3d52'); B(x + k * 0.65, 3.46, z, 0.32, 0.12, 0.24, '#fff0c2');
  }

  // drifting islets
  for (const [x, y, z, s] of [[-44, 4, -12, 3], [42, 9, -24, 2.4], [46, -6, 10, 3.4], [-38, -8, 22, 2], [14, 14, -46, 2.2], [-24, 15, -40, 1.6]]) {
    B(x, y, z, s * 2, s * 0.5, s * 2, '#93b98f'); B(x, y - s * 0.7, z, s * 1.6, s, s * 1.6, '#7b5d55'); B(x, y - s * 1.7, z, s * 0.8, s, s * 0.8, '#55506b');
    B(x, y + s * 0.8, z, 0.3, s, 0.3, '#3d2a22'); R(x, y + s * 1.5, z, s, s * 0.8, s, '#2f5a30');
  }

  // round stage for the introductions
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    const d = Math.hypot(x, z);
    if (d > 8.6) continue;
    add(stage, x, 7, 44 + z, 1, 0.8, 1, d > 7.6 ? '#8b7fa8' : d > 4.4 && d < 6.8 ? '#e0d0cd' : '#3b4266');
    add(stage, x, 6.3 - hash(x, z) - (8.6 - d) * 0.45, 44 + z, 1, 1 + (8.6 - d) * 0.9, 1, ['#55506b', '#4a4763', '#615873'][Math.floor(hash(z, x) * 3)]);
  }
  return { hard, soft, stage };
}
