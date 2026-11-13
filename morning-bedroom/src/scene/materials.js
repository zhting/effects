// 女性奶油莫兰迪卧室全套程序化 PBR / GI 材质库。
import * as THREE from 'three';
import { giPatch } from '../core/gi.js';
import { RNG, clamp, lerp, fbm2, worley2, hash2 } from '../core/rng.js';
import { MAX_ANISO, makeCanvas, field, normalTex, dataTex, canvasTex, avgColor } from '../core/tex.js';

export function sc(r, g, b) {
  return new THREE.Color(r, g, b).convertSRGBToLinear();
}

export function pbr(c, r = 0.5, m = 0, extra = {}) {
  let params, opts;
  if (c && typeof c === 'object' && !Array.isArray(c) && !c.isColor) {
    params = { ...c };
    opts = typeof r === 'object' && r !== null ? r : {};
  } else {
    const { bake, back, trans, key, onCompile, box, ...std } = extra || {};
    params = {
      color: Array.isArray(c) ? sc(c[0], c[1], c[2]) : c,
      roughness: r,
      metalness: m,
      ...std,
    };
    opts = { bake, back, trans, key, onCompile, box };
  }
  const { bake, back, trans, key, onCompile, box, phys } = opts || {};
  const MatClass = phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mat = new MatClass(params);
  if (bake) mat.userData.bake = bake;
  giPatch(mat, { back: !!back, trans, key: key || (back ? 'back' : 'std'), onCompile, box });
  return mat;
}

export function fabric(c, transCol, opts = {}) {
  const col = Array.isArray(c) ? sc(c[0], c[1], c[2]) : c.clone();
  const tc = Array.isArray(transCol)
    ? sc(transCol[0], transCol[1], transCol[2])
    : (transCol || col.clone().multiplyScalar(0.45));
  const transAmt = opts.trans !== undefined ? opts.trans : 0.25;
  const thruAmt = opts.thru || 0;
  const { bake: userBake, side, trans: _t, thru: _th, ...rest } = opts;
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    roughness: opts.roughness !== undefined ? opts.roughness : 0.9,
    metalness: 0,
    side: side !== undefined ? side : THREE.DoubleSide,
    ...rest,
  });
  const alb = (userBake && userBake.albedo) || [col.r, col.g, col.b];
  mat.userData.bake = {
    albedo: alb,
    trans: transAmt,
    transColor: [tc.r, tc.g, tc.b],
    twoSided: mat.side === THREE.DoubleSide,
    thru: thruAmt,
    ...(userBake || {}),
  };
  giPatch(mat, {
    back: true,
    trans: new THREE.Color(tc.r * transAmt, tc.g * transAmt, tc.b * transAmt),
    key: 'fabric',
  });
  return mat;
}

// 鸡蛋壳奶油微肌理墙面法线
function wallNormal() {
  const N = 256;
  const h = field(N, N, (u, v) => {
    const f1 = fbm2(u * 14, v * 14, { oct: 3, seed: 11, period: 14 });
    const f2 = hash2(Math.floor(u * N), Math.floor(v * N), 71) * 0.25;
    return f1 * 0.75 + f2 * 0.25;
  });
  return normalTex(h, N, N, 0.85, { repeat: [6, 6] });
}

function wallFx() {
  const N = 512;
  const canvas = makeCanvas(N, N), ctx = canvas.getContext('2d');
  const rc = makeCanvas(N, N), rctx = rc.getContext('2d');
  const img = ctx.createImageData(N, N), rimg = rctx.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const w = fbm2(u * 5, v * 5, { oct: 3, seed: 23, period: 5 }) * 0.045
        + fbm2(u * 26, v * 26, { oct: 2, seed: 29, period: 26 }) * 0.015;
      const g = Math.round(clamp(0.955 + (w - 0.03) * 0.8, 0.88, 1.0) * 255);
      const rg = Math.round(clamp(0.89 + (0.03 - w) * 1.4, 0.78, 0.96) * 255);
      const i = (y * N + x) * 4;
      img.data[i] = g; img.data[i + 1] = Math.round(g * 0.99); img.data[i + 2] = Math.round(g * 0.965); img.data[i + 3] = 255;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = rg; rimg.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  return {
    map: canvasTex(canvas, { repeat: [2, 2], srgb: true }),
    roughnessMap: canvasTex(rc, { repeat: [2, 2], srgb: false }),
  };
}

export function lacquerNormal() {
  const N = 128;
  const h = field(N, N, (u, v) => fbm2(u * 18, v * 18, { oct: 2, seed: 37, period: 18 }) * 0.4
    + hash2(Math.floor(u * N), Math.floor(v * N), 33) * 0.15);
  return normalTex(h, N, N, 0.32, { repeat: [4, 4] });
}

function smudgeRough(base = 0.24, span = 0.22, repeat = [2, 2]) {
  const N = 256;
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const v0 = clamp(base + (fbm2(u * 6, v * 6, { oct: 3, seed: 53, period: 6 }) - 0.5) * span, 0.05, 0.95);
      const g = Math.round(v0 * 255), i = (y * N + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = g; out[i + 3] = 255;
    }
  }
  return dataTex(out, N, N, { repeat });
}

function sillRough() {
  const N = 256;
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const val = clamp(0.46 + (fbm2(u * 8, v * 5, { oct: 3, seed: 61 }) - 0.48) * 0.22, 0.22, 0.72);
      const g = Math.round(val * 255), i = (y * N + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = g; out[i + 3] = 255;
    }
  }
  return dataTex(out, N, N, { repeat: [2, 1] });
}

function weaveNormal(freqX = 48, freqY = 48, strength = 1.6, repeat = [6, 6]) {
  const N = 256;
  const h = field(N, N, (u, v) => {
    const a = Math.sin(u * Math.PI * 2 * freqX) * 0.5;
    const b = Math.sin(v * Math.PI * 2 * freqY) * 0.5;
    const warp = Math.sin((u + v) * Math.PI * 2 * freqX * 0.5) * 0.35;
    return a * b + warp * 0.4 + fbm2(u * 12, v * 12, { oct: 2, seed: 13, period: 12 }) * 0.18;
  });
  return normalTex(h, N, N, strength, { repeat });
}

function boucleNormal(repeat = [8, 8]) {
  const N = 256;
  const h = field(N, N, (u, v) => {
    const [f1] = worley2(u * 24, v * 24, 19, 24);
    const n = fbm2(u * 40, v * 40, { oct: 2, seed: 17, period: 40 });
    return (1 - Math.min(1, f1 * 1.4)) * 0.72 + n * 0.28;
  });
  return normalTex(h, N, N, 2.4, { repeat });
}

function smoothstepPx(x, a, b) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// 浅奶油橡木长板拼接地板
function floorMaps() {
  const N = 1024;
  const canvas = makeCanvas(N, N), ctx = canvas.getContext('2d');
  const rc = makeCanvas(N, N), rctx = rc.getContext('2d');
  const cols = 6, rows = 4;
  const pw = N / cols, ph = N / rows;
  const r = new RNG(9142);

  const img = ctx.createImageData(N, N);
  const rimg = rctx.createImageData(N, N);
  const hArr = new Float32Array(N * N);

  const planks = [];
  for (let c = 0; c < cols; c++) {
    const off = (c % 2) * ph * 0.5 + (r.next() - 0.5) * ph * 0.12;
    for (let k = -1; k <= rows; k++) {
      planks.push({
        x0: c * pw, x1: (c + 1) * pw,
        y0: k * ph + off, y1: (k + 1) * ph + off,
        tone: r.range(-0.045, 0.045), warm: r.range(-0.02, 0.025),
        seedX: r.range(0, 200), seedY: r.range(0, 200),
        kx: r.range(0.15, 0.85), ky: r.range(0.2, 0.8),
        hasKnot: r.next() < 0.22,
      });
    }
  }

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let pl = planks[0];
      for (const p of planks) {
        if (x >= p.x0 && x < p.x1 && y >= p.y0 && y < p.y1) { pl = p; break; }
      }
      const dxEdge = Math.min(x - pl.x0, pl.x1 - 1 - x);
      const dyEdge = Math.min(y - pl.y0, pl.y1 - 1 - y);
      const seam = smoothstepPx(Math.min(dxEdge, dyEdge), 0, 2.2);

      const u = (x - pl.x0) / pw, v = (y - pl.y0) / ph;
      const warp = fbm2(u * 2.2 + pl.seedX, v * 5.5 + pl.seedY, { oct: 3, seed: 31 }) * 0.35;
      const ring = 0.5 + 0.5 * Math.sin((u * 14 + warp * 8 + v * 1.4) * Math.PI);
      const fine = fbm2(u * 42 + pl.seedX, v * 6 + pl.seedY, { oct: 2, seed: 37 });

      let knot = 0;
      if (pl.hasKnot) {
        const kd = Math.hypot((u - pl.kx) * 1.1, (v - pl.ky) * 3.4);
        knot = Math.max(0, 1 - kd / 0.14);
        knot = knot * knot * 0.22;
      }

      const base = 0.775 + pl.tone - ring * 0.045 - (1 - fine) * 0.025 - knot;
      const R = clamp((base + 0.032 + pl.warm) * lerp(0.62, 1.0, seam), 0, 1);
      const G = clamp((base - 0.012 + pl.warm * 0.5) * lerp(0.58, 1.0, seam), 0, 1);
      const B = clamp((base - 0.072) * lerp(0.54, 1.0, seam), 0, 1);

      const i = (y * N + x) * 4;
      img.data[i] = Math.round(R * 255);
      img.data[i + 1] = Math.round(G * 255);
      img.data[i + 2] = Math.round(B * 255);
      img.data[i + 3] = 255;

      const rough = clamp(lerp(0.86, 0.38 + (1 - ring) * 0.09 + (1 - fine) * 0.06 + knot * 0.25, seam), 0.22, 0.94);
      const rg = Math.round(rough * 255);
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = rg;
      rimg.data[i + 3] = 255;

      hArr[y * N + x] = clamp(lerp(0.05, 0.72 + fine * 0.16 - ring * 0.08, seam), 0, 1);
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  const repeat = [2.4, 2.0];
  return {
    map: canvasTex(canvas, { repeat, srgb: true }),
    roughnessMap: canvasTex(rc, { repeat, srgb: false }),
    normalMap: normalTex(hArr, N, N, 1.35, { repeat }),
    albedo: avgColor(img.data),
  };
}

export function woodMaps(tint = [0.78, 0.68, 0.56], contrast = 0.075, seed = 41, repeat = [2, 2]) {
  const N = 512;
  const canvas = makeCanvas(N, N), ctx = canvas.getContext('2d');
  const rc = makeCanvas(N, N), rctx = rc.getContext('2d');
  const img = ctx.createImageData(N, N);
  const rimg = rctx.createImageData(N, N);
  const hArr = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      const w = fbm2(u * 2.5 + seed, v * 9 + seed, { oct: 3, seed }) * 0.45;
      const ring = 0.5 + 0.5 * Math.sin((u * 18 + w * 9 + v * 0.8) * Math.PI);
      const fiber = fbm2(u * 48 + seed, v * 5, { oct: 2, seed: seed + 5 });
      const g = (ring * 0.65 + fiber * 0.35 - 0.5) * contrast;
      const R = clamp(tint[0] - g * 0.9, 0, 1);
      const G = clamp(tint[1] - g * 1.0, 0, 1);
      const B = clamp(tint[2] - g * 1.15, 0, 1);
      const i = (y * N + x) * 4;
      img.data[i] = Math.round(R * 255);
      img.data[i + 1] = Math.round(G * 255);
      img.data[i + 2] = Math.round(B * 255);
      img.data[i + 3] = 255;
      const rgh = clamp(0.42 + (1 - ring) * 0.14 + (1 - fiber) * 0.08, 0.25, 0.78);
      const rg = Math.round(rgh * 255);
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = rg;
      rimg.data[i + 3] = 255;
      hArr[y * N + x] = 0.5 + g * 2.4;
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  return {
    map: canvasTex(canvas, { repeat, srgb: true }),
    roughnessMap: canvasTex(rc, { repeat, srgb: false }),
    normalMap: normalTex(hArr, N, N, 0.85, { repeat }),
    albedo: avgColor(img.data),
  };
}

function terrazzoMaps() {
  const N = 256;
  const canvas = makeCanvas(N, N), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2ece2';
  ctx.fillRect(0, 0, N, N);
  const r = new RNG(3081);
  const chips = ['#c8d1c4', '#d8b7b0', '#dfd2be', '#9ea69c', '#c6aa88', '#e5ddd0', '#b7a99b'];
  for (let i = 0; i < 240; i++) {
    const cx = r.range(0, N), cy = r.range(0, N), rad = r.range(2.2, 8.5);
    const n = r.int(4, 7);
    ctx.fillStyle = r.pick(chips);
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r.range(-0.3, 0.3);
      const rr = rad * r.range(0.55, 1.15);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  return {
    map: canvasTex(canvas, { repeat: [1, 1], srgb: true }),
    albedo: avgColor(ctx.getImageData(0, 0, N, N).data),
  };
}

export function makeMaterials() {
  const wn = wallNormal();
  const wf = wallFx();
  const ln = lacquerNormal();
  const fl = floorMaps();
  const oakLight = woodMaps([0.81, 0.72, 0.60], 0.08, 17, [2, 2]);
  const oakWarm = woodMaps([0.74, 0.62, 0.49], 0.11, 89, [2, 2]);
  const weaveFine = weaveNormal(56, 56, 1.3, [8, 8]);
  const weaveLinen = weaveNormal(36, 36, 1.9, [5, 5]);
  const boucleN = boucleNormal([9, 9]);
  const ter = terrazzoMaps();
  const sRough = smudgeRough(0.28, 0.18);

  const M = {
    wall: pbr([0.955, 0.942, 0.916], 0.90, 0, {
      map: wf.map, roughnessMap: wf.roughnessMap, normalMap: wn,
      normalScale: new THREE.Vector2(0.45, 0.45),
      bake: { albedo: [0.85, 0.825, 0.775] },
    }),
    wallWarm: pbr([0.935, 0.912, 0.878], 0.90, 0, {
      map: wf.map, normalMap: wn,
      normalScale: new THREE.Vector2(0.42, 0.42),
      bake: { albedo: [0.81, 0.765, 0.71] },
    }),
    ceiling: pbr([0.968, 0.960, 0.946], 0.94, 0, { normalMap: wn, normalScale: new THREE.Vector2(0.25, 0.25) }),
    floor: pbr([1, 1, 1], 0.92, 0, {
      map: fl.map, roughnessMap: fl.roughnessMap, normalMap: fl.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      bake: { albedo: fl.albedo },
    }),
    baseboard: pbr([0.945, 0.932, 0.908], 0.56, 0, { normalMap: ln, normalScale: new THREE.Vector2(0.3, 0.3) }),
    door: pbr([0.938, 0.922, 0.895], 0.46, 0, { normalMap: ln, normalScale: new THREE.Vector2(0.35, 0.35) }),
    doorFrame: pbr([0.932, 0.916, 0.888], 0.48, 0, { normalMap: ln, normalScale: new THREE.Vector2(0.3, 0.3) }),

    winFrame: pbr([0.28, 0.275, 0.27], 0.36, 0.08, { normalMap: ln, normalScale: new THREE.Vector2(0.28, 0.28) }),
    winSash: pbr([0.26, 0.255, 0.25], 0.34, 0.08, { normalMap: ln, normalScale: new THREE.Vector2(0.25, 0.25) }),
    winGasket: pbr([0.14, 0.14, 0.14], 0.82, 0),
    winHandle: pbr([0.84, 0.80, 0.72], 0.24, 0.90),
    sill: pbr([0.925, 0.908, 0.882], 0.88, 0, { roughnessMap: sillRough(), normalMap: wn, normalScale: new THREE.Vector2(0.35, 0.35) }),
    radiator: pbr([0.948, 0.936, 0.912], 0.36, 0.04, { normalMap: ln, normalScale: new THREE.Vector2(0.3, 0.3) }),
    radiatorValve: pbr([0.82, 0.76, 0.66], 0.28, 0.88),
    switchFace: pbr([0.955, 0.945, 0.925], 0.38, 0),

    oakLight: pbr([1, 1, 1], 0.88, 0, {
      map: oakLight.map, roughnessMap: oakLight.roughnessMap, normalMap: oakLight.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      bake: { albedo: oakLight.albedo },
    }),
    oakWarm: pbr([1, 1, 1], 0.88, 0, {
      map: oakWarm.map, roughnessMap: oakWarm.roughnessMap, normalMap: oakWarm.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      bake: { albedo: oakWarm.albedo },
    }),
    creamLacquer: pbr([0.948, 0.925, 0.885], 0.34, 0, { normalMap: ln, normalScale: new THREE.Vector2(0.4, 0.4), roughnessMap: sRough }),
    oatPaint: pbr([0.885, 0.848, 0.798], 0.46, 0, { normalMap: ln, normalScale: new THREE.Vector2(0.35, 0.35) }),
    sagePaint: pbr([0.655, 0.720, 0.662], 0.48, 0, { normalMap: ln, normalScale: new THREE.Vector2(0.35, 0.35) }),
    dustyRosePaint: pbr([0.828, 0.688, 0.678], 0.48, 0, { normalMap: ln, normalScale: new THREE.Vector2(0.35, 0.35) }),

    boucleCream: fabric([0.945, 0.918, 0.875], [0.46, 0.42, 0.36], {
      roughness: 0.95, normalMap: boucleN, normalScale: new THREE.Vector2(1.15, 1.15), trans: 0.14, side: THREE.FrontSide,
    }),
    bedSheet: fabric([0.965, 0.948, 0.918], [0.55, 0.50, 0.44], {
      roughness: 0.88, normalMap: weaveFine, normalScale: new THREE.Vector2(0.55, 0.55), trans: 0.22,
    }),
    petalPinkFabric: fabric([0.905, 0.788, 0.778], [0.52, 0.38, 0.36], {
      roughness: 0.92, normalMap: boucleN, normalScale: new THREE.Vector2(0.85, 0.85), trans: 0.20,
    }),
    sageLinen: fabric([0.665, 0.728, 0.668], [0.34, 0.42, 0.35], {
      roughness: 0.90, normalMap: weaveLinen, normalScale: new THREE.Vector2(0.9, 0.9), trans: 0.28,
    }),
    oatmealLinen: fabric([0.865, 0.818, 0.758], [0.48, 0.42, 0.36], {
      roughness: 0.91, normalMap: weaveLinen, normalScale: new THREE.Vector2(0.85, 0.85), trans: 0.26,
    }),
    knitRose: fabric([0.825, 0.665, 0.652], [0.46, 0.31, 0.30], {
      roughness: 0.94, normalMap: boucleN, normalScale: new THREE.Vector2(1.25, 1.25), trans: 0.18,
    }),
    velvetRose: fabric([0.755, 0.565, 0.562], [0.40, 0.24, 0.24], {
      roughness: 0.84, normalMap: weaveFine, normalScale: new THREE.Vector2(0.45, 0.45), trans: 0.12,
    }),
    curtainSheer: fabric([0.975, 0.968, 0.955], [0.85, 0.83, 0.80], {
      roughness: 0.92, normalMap: weaveFine, normalScale: new THREE.Vector2(0.35, 0.35),
      transparent: true, opacity: 0.24, depthWrite: false, trans: 0.45, thru: 0.78,
    }),
    curtainOuter: fabric([0.678, 0.735, 0.678], [0.42, 0.48, 0.42], {
      roughness: 0.92, normalMap: weaveLinen, normalScale: new THREE.Vector2(1.05, 1.05), trans: 0.32,
    }),
    rugMat: fabric([0.935, 0.905, 0.860], [0.38, 0.34, 0.28], {
      roughness: 0.96, normalMap: boucleN, normalScale: new THREE.Vector2(1.3, 1.3), trans: 0.08, side: THREE.FrontSide,
    }),
    lampShade: fabric([0.975, 0.952, 0.908], [0.82, 0.76, 0.66], {
      roughness: 0.88, normalMap: weaveFine, normalScale: new THREE.Vector2(0.6, 0.6), trans: 0.45, thru: 0.15,
    }),

    brass: pbr([0.845, 0.738, 0.515], 0.24, 0.92, { roughnessMap: smudgeRough(0.22, 0.12) }),
    goldGloss: pbr([0.88, 0.76, 0.50], 0.16, 0.95),
    chrome: pbr([0.86, 0.87, 0.89], 0.20, 0.92, { roughnessMap: smudgeRough(0.18, 0.10) }),
    darkMetal: pbr([0.24, 0.23, 0.23], 0.42, 0.75),

    ceramicCream: pbr([0.945, 0.920, 0.878], 0.26, 0, { roughnessMap: smudgeRough(0.24, 0.10) }),
    ceramicSage: pbr([0.675, 0.745, 0.688], 0.28, 0, { roughnessMap: smudgeRough(0.26, 0.10) }),
    ceramicBlush: pbr([0.878, 0.765, 0.748], 0.30, 0, { roughnessMap: smudgeRough(0.26, 0.12) }),
    terrazzo: pbr([1, 1, 1], 0.36, 0, { map: ter.map, roughnessMap: smudgeRough(0.34, 0.12), bake: { albedo: ter.albedo } }),

    glassClear: pbr([0.95, 0.97, 0.96], 0.06, 0.05, {
      transparent: true, opacity: 0.34, depthWrite: false,
      bake: { albedo: [0.88, 0.9, 0.89], thru: 0.86 },
    }),
    glassPink: pbr([0.95, 0.82, 0.83], 0.08, 0.04, {
      transparent: true, opacity: 0.46, depthWrite: false,
      bake: { albedo: [0.88, 0.72, 0.73], thru: 0.75 },
    }),
    candleWax: fabric([0.96, 0.925, 0.87], [0.70, 0.60, 0.48], { roughness: 0.48, trans: 0.35, side: THREE.FrontSide }),

    lipstickRose: pbr([0.74, 0.34, 0.36], 0.30, 0),
    lipstickBerry: pbr([0.60, 0.24, 0.28], 0.28, 0),
    pearl: pbr([0.96, 0.94, 0.90], 0.16, 0.12),
    tortoiseShell: pbr([0.48, 0.28, 0.16], 0.18, 0.02),

    cork: pbr([0.72, 0.56, 0.41], 0.94, 0, { normalMap: boucleNormal([14, 14]), normalScale: new THREE.Vector2(0.7, 0.7) }),
    paper: pbr([0.955, 0.940, 0.912], 0.88, 0),
    paperWarm: pbr([0.935, 0.905, 0.855], 0.90, 0),
    ropeMat: fabric([0.885, 0.842, 0.778], [0.42, 0.38, 0.32], {
      roughness: 0.94, normalMap: weaveLinen, normalScale: new THREE.Vector2(1.4, 1.4), trans: 0.10, side: THREE.FrontSide,
    }),

    bark: pbr([0.38, 0.32, 0.27], 0.92, 0, { normalMap: oakWarm.normalMap, normalScale: new THREE.Vector2(1.1, 1.1) }),
    potSoil: pbr([0.24, 0.19, 0.16], 0.96, 0),
    stemGreen: pbr([0.36, 0.46, 0.32], 0.68, 0),
    flowerBlush: fabric([0.93, 0.78, 0.79], [0.75, 0.55, 0.56], { roughness: 0.75, trans: 0.35 }),
    flowerCream: fabric([0.96, 0.94, 0.89], [0.80, 0.76, 0.68], { roughness: 0.76, trans: 0.38 }),
    eucalyptusLeaf: fabric([0.52, 0.62, 0.55], [0.34, 0.44, 0.36], { roughness: 0.70, trans: 0.25 }),
  };

  M._shared = { wn, ln, weaveFine, weaveLinen, boucleN, oakLight, oakWarm, sRough, MAX_ANISO };
  return M;
}
