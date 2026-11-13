// 奶油莫兰迪晨光色彩定调（统一驱动截图、实时漫游与电影渲染）。
import * as THREE from 'three';

export const LOOK = {
  exposure: 20.5,
  ext: 0.22,
  extHdr: 0.55,
  vib: 0.26,
  bloom: 0.085,
  vignette: 0.14,
  grain: 0.011,
  sat: 1.06,
  contrast: 1.01,
  peak: 1000,
  ao: 1.0,
  aoRadius: 0.16,
  shadowTint: [0.94, 0.96, 1.05],
  midTint: [1.0, 0.994, 0.982],
  highTint: [1.02, 1.0, 0.965],
  wb: [0.965, 0.988, 1.035],
};

export function applyLook(pipe, over = {}) {
  const L = { ...LOOK, ...over };
  for (const k of Object.keys(L)) {
    if (Array.isArray(L[k])) pipe.look[k] = new THREE.Color(L[k][0], L[k][1], L[k][2]);
    else pipe.look[k] = L[k];
  }
}
