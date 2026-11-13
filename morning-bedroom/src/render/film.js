// 电影巡游运镜轨迹（用于空闲引导动画与按 C 键实时切换）及离线帧导出工具。
import * as THREE from 'three';
import { GI } from '../core/gi.js';
import { LOOK } from './look.js';

const V = (a) => new THREE.Vector3().fromArray(a);

export const SHOTS = [
  {
    name: 'wake', dur: 8.5, samples: 48,
    keys: [
      { pos: [0.95, 0.78, 3.40], target: [1.85, 1.16, 0.0], fov: 44, focus: [1.2, 0.74, 2.6], ap: 9 },
      { pos: [1.05, 0.88, 3.02], target: [1.80, 1.25, 0.0], fov: 44, focus: [1.6, 1.3, 0.0], ap: 7 },
    ],
  },
  {
    name: 'sill', dur: 7.0, samples: 64, exp: 0.70,
    keys: [
      { pos: [0.80, 1.10, 0.66], target: [1.55, 1.00, -0.05], fov: 34, focus: [1.2, 0.98, -0.03], ap: 9 },
      { pos: [1.28, 1.12, 0.72], target: [1.95, 1.02, -0.08], fov: 34, focus: [1.66, 1.0, -0.05], ap: 9 },
    ],
  },
  {
    name: 'duvet', dur: 6.5, samples: 64, exp: 1.15,
    keys: [
      { pos: [1.74, 0.82, 2.30], target: [0.56, 0.64, 3.00], fov: 40, focus: [1.0, 0.66, 2.8], ap: 10 },
      { pos: [1.62, 0.86, 2.95], target: [0.50, 0.66, 3.30], fov: 40, focus: [0.85, 0.66, 3.1], ap: 10 },
    ],
  },
  {
    name: 'vanity', dur: 6.0, samples: 64, exp: 1.35,
    keys: [
      { pos: [2.80, 1.02, 0.88], target: [3.26, 0.84, 0.28], fov: 34, focus: [3.22, 0.82, 0.36], ap: 5 },
      { pos: [3.10, 1.00, 0.92], target: [3.38, 0.84, 0.28], fov: 34, focus: [3.34, 0.82, 0.36], ap: 5 },
    ],
  },
  {
    name: 'desk', dur: 5.5, samples: 48, exp: 1.35,
    keys: [
      { pos: [2.05, 1.18, 1.75], target: [3.35, 0.95, 0.2], fov: 38, focus: [3.2, 0.9, 0.5], ap: 8 },
      { pos: [2.42, 1.22, 1.90], target: [3.42, 0.97, 0.2], fov: 38, focus: [3.3, 0.9, 0.4], ap: 8 },
    ],
  },
  {
    name: 'room', dur: 8.0, samples: 32, exp: 1.05,
    keys: [
      { pos: [4.15, 1.42, 3.45], target: [1.55, 1.08, 0.35], fov: 52, focus: [2.0, 1.1, 0.6], ap: 4 },
      { pos: [4.40, 1.48, 3.74], target: [1.48, 1.05, 0.30], fov: 56, focus: [2.0, 1.1, 0.6], ap: 4 },
    ],
  },
];
export const FILM_LENGTH = SHOTS.reduce((s, x) => s + x.dur, 0);

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function sampleKeys(keys, u) {
  const n = keys.length - 1, x = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(x), t = x - i;
  const k = (j) => keys[Math.min(n, Math.max(0, j))];
  const arr = (name) => [0, 1, 2].map((c) => catmull(k(i - 1)[name][c], k(i)[name][c], k(i + 1)[name][c], k(i + 2)[name][c], t));
  const num = (name) => k(i)[name] + (k(i + 1)[name] - k(i)[name]) * t;
  return { pos: arr('pos'), target: arr('target'), focus: arr('focus'), fov: num('fov'), ap: num('ap') };
}

export function filmState(t) {
  let acc = 0;
  for (let s = 0; s < SHOTS.length; s++) {
    const sh = SHOTS[s];
    if (t < acc + sh.dur || s === SHOTS.length - 1) {
      const u = Math.min(1, Math.max(0, (t - acc) / sh.dur));
      const st = sampleKeys(sh.keys, u);
      let fade = 1;
      if (s === 0) fade = Math.min(1, t / 1.6);
      if (s === SHOTS.length - 1) fade = Math.min(fade, Math.max(0, (FILM_LENGTH - t) / 1.8));
      fade = fade * fade * (3 - 2 * fade);
      return { shot: s, name: sh.name, local: t - acc, ...st, fade, exp: sh.exp || 1 };
    }
    acc += sh.dur;
  }
}

export function applyFilmCamera(api, st) {
  const { camera, state } = api;
  camera.position.fromArray(st.pos);
  camera.fov = st.fov;
  camera.up.set(0, 1, 0);
  camera.lookAt(V(st.target));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  state.lens.focus = Math.max(0.15, V(st.focus).sub(camera.position).dot(fwd));
  state.lens.aperture = st.ap / 1000;
  api.pipe.look.fade = st.fade;
  api.pipe.look.exposure = LOOK.exposure * (st.exp || 1);
}

export async function runFilm() {
  // 留出占位接口以保持模块一致性；如需批量输出电影视频可按需扩展。
  console.log('[film] ready');
}
