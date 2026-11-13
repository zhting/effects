// 室内黄金葛盆栽与角落花架：独立参数化心形叶片、脉络法线/粗糙度、避障藤蔓与实例化 GI。
import * as THREE from 'three';
import { ROOM, RADIATOR, DESK, CURTAIN, SHELVES, PLANT_SHELF } from '../layout.js';
import { pbr, lacquerNormal, sc } from '../materials.js';
import { RNG, clamp, lerp, smoothstep, fbm2, vnoise2, worley2 } from '../../core/rng.js';
import { field, dataTex, colorTex, normalTex, packTex } from '../../core/tex.js';
import { cyl, lathe, tube, mesh, group, merge } from '../../core/geo.js';

export const order = 8;
export const label = '绿萝藤蔓与花架';

const D2R = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lin = (c) => Math.pow(c, 2.2);
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------------------------------------------
// 心形黄金葛叶片参数与网格生成（单位尺寸按 1m 计算，再按实例缩放）
const LEAF_LEN = 0.135;
const TS = 1.38, TY0 = 0.24;

function rowAng(t) {
  return lerp(0.18, 1.38, Math.pow(t, 0.72));
}
function rowAngD(t) {
  const dt = 1e-3;
  return (rowAng(Math.min(1, t + dt)) - rowAng(Math.max(0, t - dt))) / (2 * dt);
}
function rowLen(t) {
  const lobe = 0.42 * smoothstep(0.0, 0.18, t) * (1 - smoothstep(0.16, 0.92, t));
  const body = 0.48 * Math.sin(Math.pow(clamp(t, 0, 1), 0.75) * Math.PI);
  return Math.max(0.01, lobe + body) * (1 - 0.85 * Math.pow(t, 3.2));
}
function leafEdge(t) {
  const a = rowAng(t), l = rowLen(t);
  return [l * Math.cos(a), t + l * Math.sin(a)];
}
function leafH(P, x, y) {
  const ax = Math.abs(x);
  const t = clamp(y, 0, 1);
  return (
    P.fold * ax * 0.14
    - P.cup * x * x * 0.16
    - P.curl * Math.pow(smoothstep(0.45, 1.0, t), 2.1) * 0.085
    - P.base * Math.max(0, 0.14 - y) * 0.09
    + P.twist * x * (y - 0.2) * 0.06
    + P.wave * Math.sin(y * P.wf + P.wp) * smoothstep(0.1, 0.7, ax * 2)
  );
}

function leafGeometry(P) {
  const nu = 8, nv = 12;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    const y = -0.14 + (1.14 * j) / nv;
    const t = clamp((y + 0.14) / 1.14, 0, 1);
    const halfW = 0.38 * Math.sin(Math.pow(t, 0.65) * Math.PI) * (1 - 0.3 * t) + 0.012;
    for (let i = 0; i <= nu; i++) {
      const f = i / nu - 0.5;
      const x = f * 2 * halfW + P.asym * y * 0.18;
      const z = leafH(P, x, y);
      pos.push(x * 0.14, y * 0.14, z);
      uv.push(x / TS + 0.5, (y + TY0) / TS);
    }
  }
  const W = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * W + i, b = a + 1, c = a + W + 1, d = a + W;
      idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function leafShader(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime;')
    .replace('#include <begin_vertex>', /* glsl */`
      vec3 transformed = vec3(position);
      float lfT = smoothstep(0.01, 0.14, position.y);
      vec3 instW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float lfPh = dot(instW.xz, vec2(17.3, 13.7));
      transformed.z += sin(uTime * 1.45 + lfPh) * 0.0022 * lfT;
    `);
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
    {
      vec3 pN = inverseTransformDirection(normal, viewMatrix);
      float pUp = smoothstep(-0.3, 0.7, pN.y);
      outgoingLight *= mix(0.84, 1.08, pUp);
    }
    #include <opaque_fragment>`);
}

function buildLeafLibrary() {
  const N = 256, px = TS / N, rng = new RNG(3347);
  const tF = new Float32Array(N * N), sF = new Float32Array(N * N);
  const latF = new Float32Array(N * N), midF = new Float32Array(N * N);
  const veinT = [[], []];
  for (let sd = 0; sd < 2; sd++) {
    for (let k = 0; k < 10; k++) {
      veinT[sd].push(Math.min(0.95, 0.03 + 0.9 * Math.pow((k + (sd ? 0.55 : 0.08) + rng.range(-0.14, 0.14)) / 10, 1.12)));
    }
  }
  for (let j = 0; j < N; j++) {
    const y = ((j + 0.5) / N) * TS - TY0;
    for (let i = N / 2; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * TS;
      const F = (tt) => { const a = rowAng(tt); return x * Math.sin(a) - (y - tt) * Math.cos(a); };
      let t, out = false;
      if (F(0) >= 0) { t = 0; out = true; }
      else if (F(1) <= 0) { t = 1; out = true; }
      else {
        let lo = 0, hi = 1;
        for (let k = 0; k < 15; k++) { const m = (lo + hi) * 0.5; if (F(m) < 0) lo = m; else hi = m; }
        t = (lo + hi) * 0.5;
      }
      const a = rowAng(t), al = x * Math.cos(a) + (y - t) * Math.sin(a), l = rowLen(t);
      const s = out ? 1.5 : clamp(l > 1e-4 ? al / l : 1.5, 0, 1.5);
      const metric = Math.cos(a) + rowAngD(t) * al;
      const k1 = j * N + i, k0 = j * N + (N - 1 - i);
      tF[k1] = tF[k0] = t; sF[k1] = sF[k0] = s;
      const s1 = Math.min(1, s), w = 0.006 * (1 - 0.45 * s1);
      for (let sd = 0; sd < 2; sd++) {
        let dm = 9; for (const tv of veinT[sd]) dm = Math.min(dm, Math.abs(t - tv));
        const d = dm * metric;
        latF[sd ? k1 : k0] = out ? 0 : Math.exp(-(d * d) / (w * w)) * (1 - 0.7 * s1);
      }
      const wm = 0.0125 * (1 - 0.55 * clamp(y));
      midF[k1] = midF[k0] = Math.exp(-(x * x) / (wm * wm)) * smoothstep(-0.03, 0.02, y) * (1 - 0.45 * clamp(y));
    }
  }
  const tone = field(N, N, (u, v) => fbm2(u * 7, v * 7, { oct: 3, seed: 41 }));
  const fine = field(N, N, (u, v) => fbm2(u * 64, v * 64, { oct: 2, seed: 43 }));
  const R = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) R[k] = clamp(0.385 + 0.1 * latF[k] + 0.14 * midF[k] + (tone[k] - 0.5) * 0.16 + (fine[k] - 0.5) * 0.08, 0.2, 0.7);
  const roughTex = packTex(N, N, null, R, null, { wrap: false });

  const deep = [0.225, 0.365, 0.185], midc = [0.32, 0.495, 0.235], gold = [0.6, 0.68, 0.34], veinC = [0.45, 0.57, 0.3];
  const defs = [
    [0.22, 0.5, 0.5, 1.2, 0.12, 0.014, 0.7, 0.45],
    [0.32, 0.7, 0.85, 0.4, -0.3, 0.022, 0.62, 0.8],
    [0.17, 0.35, 0.35, 2.0, 0.28, 0.01, 0.66, 0.6],
    [0.4, 0.8, 1.0, -0.4, -0.1, 0.028, 0.6, 0.9],
    [0.27, 0.6, 0.65, 1.5, 0.4, 0.018, 0.74, 0.35],
    [0.65, 0.35, 0.55, 0.6, 0.15, 0.01, 0.77, 0.25],
  ];
  const lib = { geo: [], mat: [], probeH: [], n: defs.length };
  defs.forEach((d, vi) => {
    const P = { fold: d[0], cup: d[1], curl: d[2], base: d[3], twist: d[4], wave: d[5], wf: rng.range(9, 16), wp: rng.range(0, 6.28), asym: rng.range(-0.07, 0.07) };
    const sd = 100 + vi * 37, col = new Uint8Array(N * N * 4), H = new Float32Array(N * N), nd = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = ((i + 0.5) / N - 0.5) * TS, y = ((j + 0.5) / N) * TS - TY0, t = tF[k], s = Math.min(1, sF[k]), side = i < N / 2 ? 0 : 1;
      const st = fbm2(t * 22 + sd, s * 2.6 + side * 4.1 + sd * 0.3, { oct: 3, seed: sd });
      const pt = fbm2(x * 3.3 + sd, y * 3.3, { oct: 2, seed: sd + 9 });
      const m = smoothstep(d[6], d[6] + 0.16, st * 0.62 + pt * 0.38 + 0.06) * d[7];
      let c = mix3(deep, midc, clamp(0.3 + (tone[k] - 0.5) * 1.5 + 0.22 * s));
      c = mix3(c, gold, m * 0.62);
      c = mix3(c, veinC, clamp(0.3 * latF[k] + 0.55 * midF[k]));
      col[k * 4] = c[0] * 255; col[k * 4 + 1] = c[1] * 255; col[k * 4 + 2] = c[2] * 255; col[k * 4 + 3] = 255;
      H[k] = leafH(P, x, y) - 0.0034 * midF[k] - 0.0019 * latF[k] + 0.001 * (fine[k] - 0.5) + 0.0022 * (tone[k] - 0.5);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const xm = Math.max(0, i - 1), xp = Math.min(N - 1, i + 1), ym = Math.max(0, j - 1), yp = Math.min(N - 1, j + 1), k = j * N + i;
      const dx = (H[j * N + xp] - H[j * N + xm]) / ((xp - xm) * px), dy = (H[yp * N + i] - H[ym * N + i]) / ((yp - ym) * px);
      const il = 1 / Math.hypot(dx, dy, 1);
      nd[k * 4] = (-dx * il * 0.5 + 0.5) * 255; nd[k * 4 + 1] = (-dy * il * 0.5 + 0.5) * 255; nd[k * 4 + 2] = (il * 0.5 + 0.5) * 255; nd[k * 4 + 3] = 255;
    }
    const mat = pbr({
      map: dataTex(col, N, N, { srgb: true, wrap: false }),
      normalMap: dataTex(nd, N, N, { wrap: false }),
      roughnessMap: roughTex, roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.5,
    }, {
      back: true, trans: new THREE.Color(0.2, 0.25, 0.07), key: 'pothosLeaf', onCompile: leafShader,
      bake: { albedo: [0.07, 0.16, 0.04], twoSided: true, trans: 0.2, transColor: [0.12, 0.35, 0.03] },
    });
    lib.geo.push(leafGeometry(P)); lib.mat.push(mat); lib.probeH.push(PROBE.map((pr) => leafH(P, pr[0], pr[1])));
  });
  return lib;
}

class TubeSoup {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  add(pts, r0, r1, radial, c0, c1) {
    const n = pts.length, base = this.pos.length / 3, T = V(), N = V(), B = V();
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) { B.set(0, 1, 0); if (Math.abs(T.y) > 0.9) B.set(1, 0, 0); N.crossVectors(T, B).normalize(); }
      else { N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-8) N.set(T.y, T.z, T.x).cross(T); N.normalize(); }
      B.crossVectors(T, N);
      const f = i / (n - 1), r = r0 + (r1 - r0) * f, p = pts[i];
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
        const nx = N.x * cs + B.x * sn, ny = N.y * cs + B.y * sn, nz = N.z * cs + B.z * sn;
        this.pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); this.nor.push(nx, ny, nz);
        this.col.push(c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
      const a = base + i * radial + j, b = base + i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
      this.idx.push(a, b, c, b, d, c);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

class Env {
  constructor({ minX = -1e9, minZ = -1e9, maxY = 1e9, minY = -1e9, boxes = [], pots = [] }) {
    this.minX = minX; this.minZ = minZ; this.maxY = maxY; this.minY = minY; this.boxes = boxes; this.pots = pots; this.n = V();
  }
  push(p, m, solid, mw = m) {
    const n = this.n.set(0, 0, 0); let hit = false;
    if (p.x < this.minX + mw) { p.x = this.minX + mw; n.x += 1; hit = true; }
    if (p.z < this.minZ + mw) { p.z = this.minZ + mw; n.z += 1; hit = true; }
    if (p.y > this.maxY - m) { p.y = this.maxY - m; n.y -= 1; hit = true; }
    if (p.y < this.minY + m) { p.y = this.minY + m; n.y += 1; hit = true; }
    for (const bx of this.boxes) {
      const b = bx.b, x0 = b[0] - m, y0 = b[1] - m, z0 = b[2] - m, x1 = b[3] + m, y1 = b[4] + m, z1 = b[5] + m;
      if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1 || p.z <= z0 || p.z >= z1) continue;
      const f = bx.faces || '-x+x-y+y-z+z';
      let best = 1e9, ax = 0, sg = 0, to = 0;
      const tryF = (key, pen, a, s, dst) => { if (f.includes(key) && pen < best) { best = pen; ax = a; sg = s; to = dst; } };
      if (x0 > this.minX + mw) tryF('-x', p.x - x0, 0, -1, x0);
      tryF('+x', x1 - p.x, 0, 1, x1);
      tryF('-y', p.y - y0, 1, -1, y0); tryF('+y', y1 - p.y, 1, 1, y1);
      if (z0 > this.minZ + mw) tryF('-z', p.z - z0, 2, -1, z0);
      tryF('+z', z1 - p.z, 2, 1, z1);
      if (!sg) continue;
      p.setComponent(ax, to); n.setComponent(ax, n.getComponent(ax) + sg); hit = true;
    }
    for (const c of this.pots) {
      const dx = p.x - c.x, dz = p.z - c.z, r = Math.hypot(dx, dz) + 1e-9;
      if (solid) {
        if (p.y >= c.yRim - 0.004 || p.y <= c.y0 - m || r >= c.rOut + m) continue;
        if (c.yRim - 0.004 - p.y < c.rOut + m - r) { p.y = c.yRim - 0.004; n.y += 1; }
        else { const k = (c.rOut + m) / r; p.x = c.x + dx * k; p.z = c.z + dz * k; n.x += dx / r; n.z += dz / r; }
        hit = true; continue;
      }
      if (p.y >= c.yRim + m || p.y <= c.y0 - m || r >= c.rOut + m) continue;
      if (r < c.rIn - m) { if (p.y < c.ySoil - 0.008) { p.y = c.ySoil - 0.008; hit = true; n.y += 1; } continue; }
      if (p.y > c.yRim - 0.035) { p.y = c.yRim + m; n.y += 1; }
      else { const k = (c.rOut + m) / r; p.x = c.x + dx * k; p.z = c.z + dz * k; n.x += dx / r; n.z += dz / r; }
      hit = true;
    }
    return hit;
  }
}

function growVine(rng, env, o) {
  const ds = o.ds, n = Math.max(3, Math.round(o.len / ds));
  const p = o.start.clone(), d = o.dir.clone().normalize(), q = V(), pts = [p.clone()], nodes = [];
  const sd = rng.int(1, 9999), head = o.head, side = V().crossVectors(UP, head).normalize();
  let nextNode = o.firstNode, par = rng.sign(), resting = false;
  for (let i = 1; i <= n; i++) {
    const s = i * ds, rem = o.len - s;
    d.addScaledVector(side, (vnoise2(s * 5, 1.3, sd) - 0.5) * o.wander * 2);
    d.addScaledVector(head, (vnoise2(s * 5, 7.7, sd) - 0.5) * o.wander);
    d.y -= lerp(o.bend0, o.bend1, smoothstep(0, o.ramp, s));
    if (o.hook > 0 && rem < o.hookLen) { const h = 1 - rem / o.hookLen; d.addScaledVector(o.hookDir, o.hook * h * h); }
    if (resting) d.addScaledVector(head, 0.3);
    d.normalize();
    q.copy(p).addScaledVector(d, ds);
    resting = false;
    if (env.push(q, o.margin, false, o.wallMargin)) {
      if (env.n.y > 0.5) resting = true;
      d.subVectors(q, p);
      if (d.length() < ds * 0.6) { q.addScaledVector(head, ds * 0.8); env.push(q, o.margin, false, o.wallMargin); d.subVectors(q, p); }
      if (d.lengthSq() < 1e-10) d.copy(head);
      d.normalize(); q.copy(p).addScaledVector(d, ds); env.push(q, o.margin, false, o.wallMargin);
      if (q.distanceToSquared(p) < 1e-8) q.addScaledVector(head, ds * 0.5);
    }
    p.copy(q); pts.push(p.clone());
    if (s >= nextNode && rem > 0.012) {
      nodes.push({ i, s, par }); par = -par;
      nextNode = s + o.internode(s, rem);
      const kk = o.kink * rng.range(0.5, 1.4);
      d.addScaledVector(side, par * kk * rng.range(0.3, 1)).addScaledVector(head, rng.range(-1, 1) * kk * 0.6).normalize();
    }
  }
  return { pts, nodes };
}

const PROBE = [[0, 1.0], [0, 0.55], [0.4, 0.2], [-0.4, 0.2], [0.2, -0.1], [-0.2, -0.1], [0.3, 0.62], [-0.3, 0.62]];
const C_STEM = [[lin(0.36), lin(0.32), lin(0.2)], [lin(0.3), lin(0.4), lin(0.17)], [lin(0.42), lin(0.55), lin(0.24)]];
const C_PET0 = [lin(0.32), lin(0.43), lin(0.19)], C_PET1 = [lin(0.4), lin(0.53), lin(0.24)];
const C_ROOT = [lin(0.32), lin(0.24), lin(0.15)], C_ROOT1 = [lin(0.45), lin(0.36), lin(0.24)];

function growPlant(S, c) {
  const rng = new RNG(c.seed), env = c.env;
  const t1 = V(), t2 = V(), e1 = V(), e2 = V(), r = V(), pdir = V(), O = V(), toL = V(), F = V(), q = V(), push = V(), jit = V();
  const rv = (out, k) => out.set(rng.gauss() * k, rng.gauss() * k, rng.gauss() * k);
  const outward = (p, out) => {
    out.set(clamp(1 - (p.x - env.minX) / 0.3), 0, clamp(1 - (p.z - env.minZ) / 0.3));
    const dx = p.x - c.cx, dz = p.z - c.cz, rr = Math.hypot(dx, dz) + 1e-6, w = smoothstep(c.rimY - 0.2, c.rimY, p.y) * 1.2;
    out.x += (dx / rr) * w; out.z += (dz / rr) * w;
    out.addScaledVector(c.bias, 0.45);
    if (out.lengthSq() < 1e-4) out.copy(c.bias);
    return out.normalize();
  };

  function addLeaf(P, T, par, size, crown, young) {
    outward(P, O);
    e1.copy(O).addScaledVector(T, -O.dot(T));
    if (e1.lengthSq() < 0.02) e1.set(T.z, T.x, T.y).addScaledVector(T, -e1.dot(T));
    e1.normalize(); e2.crossVectors(T, e1);
    const az = par * rng.range(35, 105) * D2R;
    r.copy(e1).multiplyScalar(Math.cos(az)).addScaledVector(e2, Math.sin(az));
    const pl = size * lerp(rng.range(0.5, 0.85), rng.range(0.8, 1.3), crown) * (1 - 0.3 * young);
    pdir.copy(r).addScaledVector(UP, lerp(0.35, 1.0, crown) * rng.range(0.55, 1.3)).addScaledVector(T, 0.22 * (1 - crown)).addScaledVector(O, 0.3).normalize();
    const B = V().copy(P).addScaledVector(pdir, pl);
    env.push(B, 0.016, true);
    toL.copy(c.light).sub(B).normalize();
    const droop = lerp(rng.range(0.55, 1.35), rng.range(0.05, 0.6), crown) * (1 - 0.5 * young);
    const Y = V().copy(pdir).multiplyScalar(0.6).addScaledVector(UP, -droop).addScaledVector(O, 0.2).addScaledVector(toL, 0.15).add(rv(jit, 0.16)).normalize();
    F.copy(O).multiplyScalar(0.5).addScaledVector(UP, lerp(0.38, 0.95, crown)).addScaledVector(toL, 0.35).addScaledVector(c.bias, 0.5).add(rv(jit, rng.chance(0.2) ? 0.9 : 0.5));
    const Z = V().copy(F).addScaledVector(Y, -F.dot(Y));
    if (Z.lengthSq() < 1e-4) Z.copy(e1).addScaledVector(Y, -e1.dot(Y));
    Z.normalize();
    const X = V().crossVectors(Y, Z);
    const roll = rng.range(-0.32, 0.32); t1.copy(X); X.multiplyScalar(Math.cos(roll)).addScaledVector(Z, Math.sin(roll)); Z.multiplyScalar(Math.cos(roll)).addScaledVector(t1, -Math.sin(roll));
    const vi = young > 0.45 ? 5 : rng.int(0, 4), ph = S.lib.probeH[vi];
    let sy = size / LEAF_LEN, sx = sy * rng.range(0.9, 1.1), bad = 1;
    for (let it = 0; it < 12 && bad; it++) {
      bad = 0; push.set(0, 0, 0);
      for (let k = 0; k < PROBE.length; k++) {
        q.copy(B).addScaledVector(X, PROBE[k][0] * sx).addScaledVector(Y, PROBE[k][1] * sy).addScaledVector(Z, ph[k] * sy);
        if (env.push(q, 0.017, true)) { push.add(env.n); bad++; }
      }
      if (!bad) break;
      if (push.lengthSq() < 1e-6) break;
      push.normalize();
      Y.addScaledVector(push, 0.45).normalize();
      Z.addScaledVector(push, 0.35).addScaledVector(Y, -Z.dot(Y));
      if (Z.lengthSq() < 1e-4) Z.copy(push).addScaledVector(Y, -push.dot(Y));
      Z.normalize(); X.crossVectors(Y, Z);
      B.addScaledVector(push, 0.006);
      if (it >= 6) { sx *= 0.88; sy *= 0.88; }
    }
    if (bad) return false;
    t1.copy(P).addScaledVector(pdir, pl * 0.5); t2.copy(B).addScaledVector(Y, -pl * 0.4);
    const C = V().lerpVectors(t1, t2, 0.5).addScaledVector(UP, -pl * 0.04);
    env.push(C, 0.008, true);
    const pp = [];
    for (let k = 0; k <= 3; k++) {
      const f = k / 3, a = (1 - f) * (1 - f), b = 2 * f * (1 - f), cc = f * f;
      pp.push(V(P.x * a + C.x * b + B.x * cc, P.y * a + C.y * b + B.y * cc, P.z * a + C.z * b + B.z * cc));
    }
    const pr0 = clamp(size * 0.021, 0.0011, 0.0022);
    S.tubes.add(pp, pr0, pr0 * 0.62, 4, C_PET0, C_PET1);

    const m = new THREE.Matrix4().makeBasis(X.multiplyScalar(sx), Y.multiplyScalar(sy), Z.multiplyScalar(sy)).setPosition(B);
    const v = rng.range(0.8, 1.12) * (1 + 0.1 * crown), yl = rng.chance(0.012) ? 1 : 0;
    const col = new THREE.Color(v * (1 + young * 0.4 + yl * 0.9), v * (1 + young * 0.32 + yl * 0.55), v * (1 - young * 0.1 - yl * 0.3) * rng.range(0.9, 1.1));
    S.leaves[vi].push({ m, col });
    return true;
  }

  const vine = (v, shoot) => {
    const th = v.th * D2R, head = V(Math.cos(th), 0, Math.sin(th));
    const a0 = th + rng.range(-0.5, 0.5), r0 = c.rIn * (shoot ? rng.range(0.1, 0.72) : rng.range(0.4, 0.72));
    const start = V(c.cx + Math.cos(a0) * r0, c.soilY - 0.006, c.cz + Math.sin(a0) * r0);
    const limp = !shoot && v.b0 > 0.05, el = (v.el + (limp ? rng.range(-8, 8) : 0)) * D2R;
    const dir = V(head.x * Math.cos(el), Math.sin(el), head.z * Math.cos(el));
    const hookDir = V().copy(c.light).sub(start).setY(0).normalize().multiplyScalar(0.5).addScaledVector(c.bias, 0.35).add(UP).normalize();
    const R0 = c.stemR[0] * (shoot ? 0.8 : rng.range(0.85, 1.1)), R1 = c.stemR[1];
    const g = growVine(rng, env, {
      start, dir, head, len: v.len, ds: 0.015, bend0: v.b0 * (limp ? rng.range(0.75, 1.35) : 1),
      bend1: v.b1, ramp: v.ramp, hook: v.hook || 0, hookLen: v.hookLen || 0.14, hookDir,
      wander: v.wander ?? 0.012, kink: v.kink ?? 0.2, margin: R0 + 0.0015, wallMargin: R0 + 0.016,
      firstNode: rng.range(0.012, 0.035),
      internode: (s, rem) => (shoot ? rng.range(0.02, 0.036) : s < 0.15 ? rng.range(0.022, 0.038) : rem < 0.12 ? rng.range(0.022, 0.034) : rng.range(c.inter[0], c.inter[1])),
    });
    const pts = g.pts, total = (pts.length - 1) * 0.015;
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); curve.arcLengthDivisions = pts.length * 4;
    const nodeT = g.nodes.map((nd) => nd.s / total), tubular = Math.max(4, Math.round(total / c.seg)), radial = 5;
    const rf = (t) => {
      let b = 0;
      for (const nt of nodeT) { const dd = ((t - nt) * total) / 0.0045; if (dd > -2.5 && dd < 2.5) b = Math.max(b, Math.exp(-dd * dd)); }
      return lerp(R0, R1, Math.pow(t, 0.8)) * (t > 0.96 ? lerp(1, 0.5, (t - 0.96) / 0.04) : 1) * (1 + 0.3 * b);
    };
    const geo = tube(pts, rf, { tubular, radial, cap: true, curve });
    const nv = geo.attributes.position.count, col = new Float32Array(nv * 3), ring = radial + 1, body = (tubular + 1) * ring;
    for (let k = 0; k < nv; k++) {
      const f = k < body ? Math.floor(k / ring) / tubular : k < body + ring + 1 ? 0 : 1;
      const cc = mix3(mix3(C_STEM[0], C_STEM[1], smoothstep(0.03, 0.3, f * total)), C_STEM[2], smoothstep(0.6, 1, f));
      col[k * 3] = cc[0]; col[k * 3 + 1] = cc[1]; col[k * 3 + 2] = cc[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    S.vines.push(geo);

    const T = V();
    for (const nd of g.nodes) {
      const P = pts[nd.i], rem = v.len - nd.s;
      T.subVectors(pts[Math.min(pts.length - 1, nd.i + 1)], pts[nd.i - 1]).normalize();
      const crown = shoot ? 1 : smoothstep(c.rimY - 0.05, c.rimY + 0.03, P.y) * smoothstep(0.32, 0.14, nd.s);
      const young = shoot ? (rem < 0.03 ? rng.range(0, 0.6) : 0) : smoothstep(0.11, 0.0, rem);
      if (!shoot && crown < 0.3 && young < 0.1 && rng.chance(c.bare)) continue;
      const size = lerp(c.size[0], c.size[1], Math.pow(rng.next(), 0.8)) * (1 - 0.55 * young) * (1 + 0.08 * crown);
      addLeaf(P, T, nd.par, size, crown, young);
      if (!shoot && crown < 0.2 && young < 0.05 && rng.chance(0.4)) {
        outward(P, O); t1.copy(O).multiplyScalar(-0.6).addScaledVector(UP, -0.7).add(rv(jit, 0.3)).normalize();
        const rl = rng.range(0.005, 0.013);
        const ra = V().copy(P).addScaledVector(t1, rl * 0.55), rb = V().copy(P).addScaledVector(t1, rl).addScaledVector(UP, -rl * 0.25);
        env.push(ra, 0.012, true); env.push(rb, 0.012, true);
        if (rb.distanceToSquared(P) > 4e-6 && ra.distanceToSquared(rb) > 1e-6 && ra.distanceToSquared(P) > 1e-6) {
          S.tubes.add([P.clone(), ra, rb], 0.0011, 0.0004, 4, C_ROOT, C_ROOT1);
        }
      }
    }
  };
  for (const v of c.vines) vine(v, false);
  for (let i = 0; i < c.shoots.n; i++) {
    const th = lerp(c.shoots.th[0], c.shoots.th[1], (i + rng.next()) / c.shoots.n);
    vine({
      th, el: rng.range(52, 86), len: rng.range(c.shoots.len[0], c.shoots.len[1]),
      b0: 0.004, b1: 0.03, ramp: 0.2, wander: 0.05, kink: 0.2,
    }, true);
  }
}

function soilDisc(R, seed) {
  const nr = 6, ns = 30, pos = [], uv = [], idx = [];
  const bump = (x, z) => (fbm2(x * 55 + seed, z * 55, { oct: 3, seed }) - 0.5) * 0.013 + 0.004 * (1 - (x * x + z * z) / (R * R));
  pos.push(0, bump(0, 0), 0); uv.push(0.5, 0.5);
  for (let i = 1; i <= nr; i++) for (let j = 0; j < ns; j++) {
    const rr = (R * i) / nr, a = (j / ns) * Math.PI * 2, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    pos.push(x, bump(x, z) * (1 - Math.pow(i / nr, 4) * 0.7), z); uv.push(x / 0.09 + 0.5, z / 0.09 + 0.5);
  }
  for (let j = 0; j < ns; j++) idx.push(0, 1 + ((j + 1) % ns), 1 + j);
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < ns; j++) {
    const a = 1 + i * ns + j, b = 1 + i * ns + ((j + 1) % ns), cc = b + ns, d = a + ns;
    idx.push(a, b, d, b, cc, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function potMaterials() {
  const lacN = lacquerNormal();
  const rep = (t, rx, ry) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  const stone = colorTex(256, 256, (u, v) => {
    const n = fbm2(u * 6, v * 6, { oct: 3, seed: 61, period: 6 });
    const [f1, , id] = worley2(u * 44, v * 44, 63, 44);
    const sp = id > 0.7 ? smoothstep(0.17, 0.05, f1) * (id - 0.7) * 3.3 : 0;
    const k = 0.94 + (n - 0.5) * 0.14;
    return [clamp(0.92 * k - sp * 0.38), clamp(0.89 * k - sp * 0.42), clamp(0.84 * k - sp * 0.46)];
  });
  stone.repeat.set(2, 1.5);

  const sage = colorTex(256, 256, (u, v) => {
    const n = fbm2(u * 5, v * 5, { oct: 4, seed: 71, period: 5 }), n2 = fbm2(u * 40, v * 40, { oct: 2, seed: 73, period: 40 });
    const run = fbm2(u * 16, v * 2, { oct: 2, seed: 75, period: 16 });
    const k = 0.88 + (n - 0.5) * 0.28 + (n2 - 0.5) * 0.1;
    return mix3([0.58 * k, 0.66 * k, 0.56 * k], [0.46, 0.48, 0.39], clamp((run - 0.58) * 2.2) * 0.48);
  });

  const blushClay = colorTex(256, 256, (u, v) => {
    const n = fbm2(u * 6, v * 6, { oct: 4, seed: 81, period: 6 }), n2 = fbm2(u * 48, v * 48, { oct: 2, seed: 83, period: 48 });
    const bloom = smoothstep(0.52, 0.72, fbm2(u * 4, v * 3, { oct: 3, seed: 85, period: 4 }));
    const k = 0.86 + (n - 0.5) * 0.24 + (n2 - 0.5) * 0.1;
    return mix3([0.82 * k, 0.68 * k, 0.65 * k], [0.90, 0.85, 0.81], bloom * 0.32);
  });
  const clayN = normalTex(field(128, 128, (u, v) => fbm2(u * 48, v * 48, { oct: 3, seed: 87, period: 48 })), 128, 128, 1.4);
  clayN.repeat.set(3, 2);

  const soilC = colorTex(128, 128, (u, v) => {
    const [f1, f2, id] = worley2(u * 26, v * 26, 91, 26);
    const n = fbm2(u * 9, v * 9, { oct: 3, seed: 93, period: 9 });
    if (id > 0.955 && f1 < 0.3) return [0.74, 0.72, 0.66];
    const k = (0.55 + 0.6 * n) * (0.75 + 0.5 * clamp(f2 - f1)) * (id < 0.12 ? 1.5 : 1);
    return [clamp(0.15 * k), clamp(0.115 * k), clamp(0.085 * k)];
  });
  const soilN = normalTex(field(128, 128, (u, v) => {
    const [f1, f2] = worley2(u * 26, v * 26, 91, 26);
    return clamp(f2 - f1) + fbm2(u * 60, v * 60, { oct: 2, seed: 95, period: 60 }) * 0.4;
  }), 128, 128, 3.5);

  return {
    stone: pbr({ map: stone, roughness: 0.55, normalMap: rep(lacN, 3, 2), normalScale: new THREE.Vector2(0.25, 0.25) }, { bake: { albedo: [0.76, 0.72, 0.64] } }),
    sage: pbr({ map: sage, roughness: 0.22, clearcoat: 0.68, clearcoatRoughness: 0.08, normalMap: rep(lacN, 2, 1.5), normalScale: new THREE.Vector2(0.18, 0.18) }, { phys: true, bake: { albedo: [0.26, 0.33, 0.24] } }),
    blushClay: pbr({ map: blushClay, roughness: 0.86, normalMap: clayN, normalScale: new THREE.Vector2(0.45, 0.45) }, { bake: { albedo: [0.58, 0.40, 0.36] } }),
    soil: pbr({ map: soilC, roughness: 0.95, normalMap: soilN, normalScale: new THREE.Vector2(1.2, 1.2) }, { bake: { albedo: [0.05, 0.035, 0.025] } }),
  };
}

function buildCornerStand(M) {
  // 左窗角北欧奶油实木三脚高花架（顶面高度 0.72m，中心 x=0.25, z=0.25）
  const cx = (PLANT_SHELF.x0 + PLANT_SHELF.x1) * 0.5, cz = (PLANT_SHELF.z0 + PLANT_SHELF.z1) * 0.5;
  const h = 0.72, topR = 0.165;
  const parts = [];
  parts.push(cyl(topR, h - 0.024, h, 32).translate(cx, 0, cz));
  // 托盘浅围边圆环
  parts.push(new THREE.TorusGeometry(topR - 0.008, 0.011, 10, 32).rotateX(Math.PI / 2).translate(cx, h + 0.006, cz));
  // 三条微微斜展的橡木细长桌腿
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.45;
    const pTop = V(cx + Math.cos(a) * (topR - 0.04), h - 0.02, cz + Math.sin(a) * (topR - 0.04));
    const pBot = V(cx + Math.cos(a) * (topR + 0.03), 0, cz + Math.sin(a) * (topR + 0.03));
    parts.push(tube([pBot, pTop], (t) => lerp(0.011, 0.016, t), { tubular: 8, radial: 10 }));
    // 下部交叉稳固横撑
    const pMid = V().lerpVectors(pBot, pTop, 0.36);
    parts.push(tube([V(cx, h * 0.34, cz), pMid], 0.009, { tubular: 6, radial: 8 }));
  }
  return mesh(merge(parts), M.oakLight, 'plant-corner-stand');
}

export async function build(ctx) {
  const { M, scene } = ctx;
  const G = group('plants');
  const pm = potMaterials();
  const lib = buildLeafLibrary();
  const light = V(1.5, 1.5, 0.0);

  // 1. 左前角落地橡木高花架
  const standH = 0.72;
  G.add(buildCornerStand(M));
  ctx.colliders.push({ min: [0.05, 0, 0.05], max: [0.46, 0.9, 0.46] });

  // 房间家具避障环境（供藤蔓生长使用）
  const roomBoxes = [
    { b: [RADIATOR.x0 - 0.02, RADIATOR.y0, RADIATOR.z0, RADIATOR.x1 + 0.02, RADIATOR.y1, RADIATOR.z1 + 0.04] },
    { b: [0, 0, -0.35, ROOM.win.x0, ROOM.H, 0.01], faces: '+z' },
    { b: [ROOM.win.x1, 0, -0.35, ROOM.W, ROOM.H, 0.01], faces: '+z' },
    { b: [ROOM.win.x0, 0, -0.35, ROOM.win.x1, ROOM.win.y0 - 0.01, 0.05], faces: '+y+z' },
    { b: [DESK.x0, 0, DESK.z0, DESK.x1, DESK.h, DESK.z1] },
    { b: [SHELVES.x0, SHELVES.y1 - 0.022, 0, SHELVES.x1, SHELVES.y1, SHELVES.d] },
    { b: [SHELVES.x0, SHELVES.y2 - 0.022, 0, SHELVES.x1, SHELVES.y2, SHELVES.d] },
    { b: [CURTAIN.x0, 0.05, CURTAIN.z - 0.04, 0.62, CURTAIN.yTop, CURTAIN.z + 0.08] },
  ];

  // 3 盆不同造型陶瓷花盆的尺寸配置
  const potsCfg = [
    {
      name: 'corner-sage-pothos',
      x: 0.25, y0: standH, z: 0.25, h: 0.165, rOut: 0.088, rIn: 0.076, soilOff: -0.028,
      mat: pm.sage, seed: 1001,
      bias: V(0.7, 0.15, 0.7).normalize(),
      vines: [
        { th: 20, el: 44, len: 0.62, b0: 0.09, b1: 0.28, ramp: 0.35, hook: 0.4, wander: 0.02 },
        { th: 68, el: 36, len: 0.76, b0: 0.12, b1: 0.35, ramp: 0.38, hook: 0.5 },
        { th: 112, el: 28, len: 0.58, b0: 0.11, b1: 0.32, ramp: 0.30, hook: 0.45 },
        { th: 315, el: 52, len: 0.48, b0: 0.08, b1: 0.24, ramp: 0.28, hook: 0.35 },
        { th: 185, el: 48, len: 0.42, b0: 0.08, b1: 0.25, ramp: 0.25 },
      ],
      shoots: { n: 5, th: [-20, 140], len: [0.14, 0.26] },
    },
    {
      name: 'sill-stone-pothos',
      x: 0.72, y0: ROOM.win.y0, z: -0.03, h: 0.115, rOut: 0.064, rIn: 0.055, soilOff: -0.020,
      mat: pm.stone, seed: 2003,
      bias: V(0.55, 0.1, 0.75).normalize(),
      vines: [
        { th: 35, el: 46, len: 0.46, b0: 0.10, b1: 0.26, ramp: 0.28, hook: 0.45 },
        { th: 105, el: 38, len: 0.54, b0: 0.12, b1: 0.30, ramp: 0.32, hook: 0.5 },
        { th: -25, el: 56, len: 0.36, b0: 0.07, b1: 0.20, ramp: 0.25 },
      ],
      shoots: { n: 4, th: [0, 180], len: [0.11, 0.19] },
    },
    {
      name: 'shelf-blush-pothos',
      x: 2.86, y0: SHELVES.y1, z: 0.12, h: 0.105, rOut: 0.058, rIn: 0.049, soilOff: -0.018,
      mat: pm.blushClay, seed: 3007,
      bias: V(0.0, 0.05, 1.0).normalize(),
      vines: [
        { th: 55, el: 32, len: 0.52, b0: 0.13, b1: 0.32, ramp: 0.28, hook: 0.4 },
        { th: 120, el: 28, len: 0.48, b0: 0.13, b1: 0.34, ramp: 0.26, hook: 0.45 },
        { th: 10, el: 48, len: 0.34, b0: 0.09, b1: 0.24, ramp: 0.22 },
      ],
      shoots: { n: 3, th: [20, 160], len: [0.10, 0.16] },
    },
  ];

  const envPots = potsCfg.map((p) => ({
    x: p.x, z: p.z, y0: p.y0, yRim: p.y0 + p.h, rOut: p.rOut, rIn: p.rIn, ySoil: p.y0 + p.h + p.soilOff,
  }));
  const env = new Env({ minX: 0.02, minZ: -0.14, maxY: ROOM.H - 0.04, minY: 0.03, boxes: roomBoxes, pots: envPots });

  const S = { lib, tubes: new TubeSoup(), vines: [], leaves: Array.from({ length: lib.n }, () => []) };

  for (const p of potsCfg) {
    // 车削柔和厚壁花盆 + 底座托盘 + 营养土
    const h = p.h, r0 = p.rOut * 0.72, r1 = p.rOut, rI = p.rIn, yS = h + p.soilOff;
    const prof = [
      [0, 0], [r0, 0], [r1 * 0.96, h * 0.42], [r1, h * 0.96], [r1 * 0.985, h],
      [rI, h], [rI * 0.98, yS], [0, yS],
    ];
    const potGeo = lathe(prof, 32).translate(p.x, p.y0, p.z);
    G.add(mesh(potGeo, p.mat, p.name + '-pot'));

    // 匹配接水碟
    const sauProf = [[0, 0], [r0 * 1.15, 0], [r0 * 1.24, 0.015], [r0 * 1.16, 0.015], [r0 * 1.05, 0.004], [0, 0.004]];
    const sauGeo = lathe(sauProf, 28).translate(p.x, p.y0, p.z);
    G.add(mesh(sauGeo, p.mat, p.name + '-saucer'));

    const soilGeo = soilDisc(rI * 0.98, p.seed).translate(p.x, p.y0 + yS, p.z);
    G.add(mesh(soilGeo, pm.soil, p.name + '-soil'));

    growPlant(S, {
      seed: p.seed, env, cx: p.x, cz: p.z, rIn: p.rIn, soilY: p.y0 + yS, rimY: p.y0 + h,
      light, bias: p.bias, stemR: [0.0034, 0.0018], seg: 0.024,
      inter: [0.042, 0.072], bare: 0.14, size: [0.052, 0.095],
      vines: p.vines, shoots: p.shoots,
    });
  }

  // 合并所有茎条与叶柄
  const vineMat = pbr({ vertexColors: true, roughness: 0.65, metalness: 0 }, { bake: { albedo: [0.14, 0.22, 0.09] } });
  const petMat = pbr({ vertexColors: true, roughness: 0.62, metalness: 0 }, { bake: { albedo: [0.16, 0.24, 0.10] } });
  if (S.vines.length) G.add(mesh(merge(S.vines), vineMat, 'pothos-vines'));
  if (S.tubes.pos.length) G.add(mesh(S.tubes.geometry(), petMat, 'pothos-petioles'));

  // 为 6 种叶片变形建立 InstancedMesh 并开启 giInstanced
  S.leaves.forEach((arr, vi) => {
    if (!arr.length) return;
    const im = new THREE.InstancedMesh(lib.geo[vi], lib.mat[vi], arr.length);
    im.name = `pothos-leaves-${vi}`;
    arr.forEach((it, i) => {
      im.setMatrixAt(i, it.m);
      im.setColorAt(i, it.col);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.userData.giInstanced = true;
    im.userData.giNormal = new THREE.Vector3(0, 0, 1);
    im.userData.giAnchor = new THREE.Vector3(0, 0.06, 0);
    G.add(im);
  });

  scene.add(G);
  return G;
}
