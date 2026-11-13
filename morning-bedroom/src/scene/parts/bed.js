// 女性卧室核心视觉区：奶油橡木+双瓣羊羔绒云朵床、法式莫兰迪碎花翻折被、粗棒针织粉盖毯、靠枕组、摊开诗集与发圈抓夹。
import * as THREE from 'three';
import { BED } from '../layout.js';
import { pbr, sc } from '../materials.js';
import { RNG, clamp, lerp, smoothstep, fbm2, hash2, worley2 } from '../../core/rng.js';
import { makeCanvas, field, dataTex, canvasTex, avgColor } from '../../core/tex.js';
import { boxAt, roundedBox, gridPlane, tube, lathe, cyl, merge, mesh, group } from '../../core/geo.js';

export const order = 2;
export const label = '云朵床与织物细节';

const TAU = Math.PI * 2;
const HP = Math.PI / 2;
const MX0 = 0.14, MX1 = 1.54, MZ0 = 1.94, MZ1 = 3.94, MH = 0.21, TOP = BED.topH;
const P0 = MX1 - 0.04;
const BOOK = { x: 0.72, z: 2.58, yaw: -0.34 };

const mod = (a, n) => ((a % n) + n) % n;
const bill = (v) => Math.abs(v * 2 - 1);
const ridge = (v) => 1 - Math.abs(v * 2 - 1);
const smax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
const prof = (d, w) => smoothstep(0, w, d);

function pn(x, y, seed = 0, px = 0, py = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fx * 0 + fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const x0 = px ? mod(ix, px) : ix, x1 = px ? mod(ix + 1, px) : ix + 1;
  const y0 = py ? mod(iy, py) : iy, y1 = py ? mod(iy + 1, py) : iy + 1;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function sagAt(x, z) {
  const dx = (x - 0.84) / 0.36, dz = (z - 2.92) / 0.56;
  return 0.015 * Math.exp(-(dx * dx + dz * dz));
}

function drape(X, Z, e, o) {
  const sag = sagAt(X, Z);
  if (X <= P0) {
    o.x = X;
    o.z = Z;
    o.y = TOP - sag + e;
    return;
  }
  const R0 = 0.068, R = R0 + Math.max(0, e);
  const s = X - P0;
  const arc = HP * R;
  if (s < arc) {
    const th = s / R;
    o.x = P0 + R * Math.sin(th);
    o.y = TOP - sag - R0 + R * Math.cos(th);
    o.z = Z;
  } else {
    const rem = s - arc;
    o.x = P0 + R + 0.008 * Math.sin(rem * 4.5 + Z * 2.2);
    o.y = Math.max(0.038, TOP - sag - R0 - rem);
    o.z = Z;
  }
}

function zonedAxis(N, span, b0, b1, dMin, dMax) {
  const out = new Float32Array(N + 1);
  const w = new Float32Array(N);
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const s = ((i + 0.5) / N) * span;
    const mid = smoothstep(b0 - 0.08, b0 + 0.08, s) * (1 - smoothstep(b1 - 0.08, b1 + 0.08, s));
    const edge = Math.min(smoothstep(0, 0.08, s), smoothstep(span, span - 0.08, s));
    const d = lerp(dMin, dMax, mid * edge);
    w[i] = 1 / Math.max(0.001, d);
    sum += w[i];
  }
  let acc = 0;
  for (let i = 0; i < N; i++) {
    out[i] = acc / sum;
    acc += w[i];
  }
  out[N] = 1;
  return out;
}

function gradedAxis(N, span, [d0, dMid, d1]) {
  const out = new Float32Array(N + 1);
  let sum = 0;
  const w = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const d = t < 0.5 ? lerp(d0, dMid, smoothstep(0, 0.35, t)) : lerp(dMid, d1, smoothstep(0.65, 1, t));
    w[i] = 1 / d;
    sum += w[i];
  }
  let acc = 0;
  for (let i = 0; i < N; i++) { out[i] = acc / sum; acc += w[i]; }
  out[N] = 1;
  return out;
}

function gridGeo(P, uv, nu, nv, { flip = false, stride = 1, mask = null } = {}) {
  const W1 = nu + 1;
  const remap = new Int32Array(W1 * (nv + 1)).fill(-1);
  const pos = [], uvs = [], idx = [];
  const getV = (i, j) => {
    const k = j * W1 + i;
    if (remap[k] >= 0) return remap[k];
    const id = pos.length / 3;
    remap[k] = id;
    pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
    uvs.push(uv[k * 2], uv[k * 2 + 1]);
    return id;
  };
  for (let j = 0; j < nv; j += stride) {
    const j1 = Math.min(nv, j + stride);
    for (let i = 0; i < nu; i += stride) {
      const i1 = Math.min(nu, i + stride);
      if (mask && !mask(i, j)) continue;
      const a = getV(i, j), b = getV(i1, j), c = getV(i1, j1), d = getV(i, j1);
      const alt = (((i / stride) | 0) + ((j / stride) | 0) & 1) === 1;
      if (!flip) {
        if (alt) idx.push(a, d, b, b, d, c);
        else idx.push(a, d, c, a, c, b);
      } else {
        if (alt) idx.push(a, b, d, b, c, d);
        else idx.push(a, c, d, a, b, c);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.remap = remap;
  return g;
}

function relaxUV(P, nu, nv, uv, iters = [260, 70, 30, 12]) {
  const W1 = nu + 1, N = W1 * (nv + 1);
  const dst = (a, b) => {
    const x = P[a * 3] - P[b * 3], y = P[a * 3 + 1] - P[b * 3 + 1], z = P[a * 3 + 2] - P[b * 3 + 2];
    return Math.sqrt(x * x + y * y + z * z);
  };
  const rowS = new Float32Array(N), colS = new Float32Array(N);
  for (let j = 0; j <= nv; j++) for (let i = 1; i <= nu; i++) rowS[j * W1 + i] = rowS[j * W1 + i - 1] + dst(j * W1 + i - 1, j * W1 + i);
  for (let j = 1; j <= nv; j++) for (let i = 0; i <= nu; i++) colS[j * W1 + i] = colS[(j - 1) * W1 + i] + dst((j - 1) * W1 + i, j * W1 + i);
  let mu = 0, mv = 0;
  for (let k = 0; k < N; k++) { mu += uv[k * 2]; mv += uv[k * 2 + 1]; }
  const solve = (a, b, rest, st) => {
    const dx = uv[b * 2] - uv[a * 2], dy = uv[b * 2 + 1] - uv[a * 2 + 1], l = Math.sqrt(dx * dx + dy * dy) || 1e-9;
    const f = (st * 0.5 * (l - rest)) / l;
    uv[a * 2] += dx * f; uv[a * 2 + 1] += dy * f; uv[b * 2] -= dx * f; uv[b * 2 + 1] -= dy * f;
  };
  const strides = [8, 4, 2, 1];
  for (let L = 0; L < strides.length; L++) {
    const k = strides[L], ni = Math.floor(nu / k), nj = Math.floor(nv / k), id = (I, J) => J * k * W1 + I * k;
    if (L > 0) {
      for (let J = 0; J <= nj; J += 2) for (let I = 1; I < ni; I += 2) {
        const a = id(I - 1, J), b = id(I + 1, J), c = id(I, J), t = (rowS[c] - rowS[a]) / Math.max(1e-9, rowS[b] - rowS[a]);
        uv[c * 2] = lerp(uv[a * 2], uv[b * 2], t); uv[c * 2 + 1] = lerp(uv[a * 2 + 1], uv[b * 2 + 1], t);
      }
      for (let J = 1; J < nj; J += 2) for (let I = 0; I <= ni; I += 2) {
        const a = id(I, J - 1), b = id(I, J + 1), c = id(I, J), t = (colS[c] - colS[a]) / Math.max(1e-9, colS[b] - colS[a]);
        uv[c * 2] = lerp(uv[a * 2], uv[b * 2], t); uv[c * 2 + 1] = lerp(uv[a * 2 + 1], uv[b * 2 + 1], t);
      }
      for (let J = 1; J < nj; J += 2) for (let I = 1; I < ni; I += 2) {
        const c = id(I, J), a = id(I - 1, J), b = id(I + 1, J), d = id(I, J - 1), e = id(I, J + 1);
        uv[c * 2] = 0.25 * (uv[a * 2] + uv[b * 2] + uv[d * 2] + uv[e * 2]);
        uv[c * 2 + 1] = 0.25 * (uv[a * 2 + 1] + uv[b * 2 + 1] + uv[d * 2 + 1] + uv[e * 2 + 1]);
      }
    }
    const rH = new Float32Array(ni * (nj + 1)), rV = new Float32Array((ni + 1) * nj), rD = new Float32Array(ni * nj), rE = new Float32Array(ni * nj);
    for (let J = 0; J <= nj; J++) for (let I = 0; I < ni; I++) rH[J * ni + I] = rowS[id(I + 1, J)] - rowS[id(I, J)];
    for (let J = 0; J < nj; J++) for (let I = 0; I <= ni; I++) rV[J * (ni + 1) + I] = colS[id(I, J + 1)] - colS[id(I, J)];
    for (let J = 0; J < nj; J++) for (let I = 0; I < ni; I++) {
      let d1 = 0, d2 = 0; const i0 = I * k, j0 = J * k;
      for (let t = 0; t < k; t++) { d1 += dst((j0 + t) * W1 + i0 + t, (j0 + t + 1) * W1 + i0 + t + 1); d2 += dst((j0 + t) * W1 + i0 + k - t, (j0 + t + 1) * W1 + i0 + k - t - 1); }
      rD[J * ni + I] = d1; rE[J * ni + I] = d2;
    }
    for (let it = 0; it < iters[L]; it++) {
      const fwd = (it & 1) === 0;
      for (let jj = 0; jj <= nj; jj++) {
        const J = fwd ? jj : nj - jj;
        for (let ii = 0; ii <= ni; ii++) {
          const I = fwd ? ii : ni - ii, a = id(I, J);
          if (I < ni) solve(a, id(I + 1, J), rH[J * ni + I], 1);
          if (J < nj) solve(a, id(I, J + 1), rV[J * (ni + 1) + I], 1);
          if (I < ni && J < nj) { solve(a, id(I + 1, J + 1), rD[J * ni + I], 0.5); solve(id(I + 1, J), id(I, J + 1), rE[J * ni + I], 0.5); }
        }
      }
    }
  }
  let nu2 = 0, nv2 = 0;
  for (let k = 0; k < N; k++) { nu2 += uv[k * 2]; nv2 += uv[k * 2 + 1]; }
  const du = (mu - nu2) / N, dv = (mv - nv2) / N;
  for (let k = 0; k < N; k++) { uv[k * 2] += du; uv[k * 2 + 1] += dv; }
}

function bil(F, w, h, fx, fy) {
  fx = fx < 0 ? 0 : fx > w - 1.001 ? w - 1.001 : fx; fy = fy < 0 ? 0 : fy > h - 1.001 ? h - 1.001 : fy;
  const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, k = iy * w + ix;
  const a = F[k] + (F[k + 1] - F[k]) * tx, b = F[k + w] + (F[k + w + 1] - F[k + w]) * tx;
  return a + (b - a) * ty;
}
function cubicAt(F, w, h, fx, fy) {
  fx = fx < 1 ? 1 : fx > w - 2.001 ? w - 2.001 : fx; fy = fy < 1 ? 1 : fy > h - 2.001 ? h - 2.001 : fy;
  const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const a0 = ((-0.5 * tx + 1) * tx - 0.5) * tx, a1 = (1.5 * tx - 2.5) * tx * tx + 1, a2 = ((-1.5 * tx + 2) * tx + 0.5) * tx, a3 = (0.5 * tx - 0.5) * tx * tx;
  const b0 = ((-0.5 * ty + 1) * ty - 0.5) * ty, b1 = (1.5 * ty - 2.5) * ty * ty + 1, b2 = ((-1.5 * ty + 2) * ty + 0.5) * ty, b3 = (0.5 * ty - 0.5) * ty * ty;
  const row = (k) => F[k - 1] * a0 + F[k] * a1 + F[k + 1] * a2 + F[k + 2] * a3, k = iy * w + ix;
  return row(k - w) * b0 + row(k) * b1 + row(k + w) * b2 + row(k + 2 * w) * b3;
}
function boxBlurWrap(src, w, h, rx, ry) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let k = -rx; k <= rx; k++) s += src[o + ((k + w) % w)];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / (2 * rx + 1); s += src[o + ((x + rx + 1) % w)] - src[o + ((x - rx + w) % w)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -ry; k <= ry; k++) s += tmp[((k + h) % h) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * ry + 1); s += tmp[((y + ry + 1) % h) * w + x] - tmp[((y - ry + h) % h) * w + x]; }
  }
  return out;
}
function boxBlurClamp(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let k = -r; k <= r; k++) s += src[o + (k < 0 ? 0 : k >= w ? w - 1 : k)];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / n; const a = x + r + 1, b = x - r; s += src[o + (a >= w ? w - 1 : a)] - src[o + (b < 0 ? 0 : b)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[(k < 0 ? 0 : k >= h ? h - 1 : k) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / n; const a = y + r + 1, b = y - r; s += tmp[(a >= h ? h - 1 : a) * w + x] - tmp[(b < 0 ? 0 : b) * w + x]; }
  }
  return out;
}

const PROF_N = 256, CR_PROF = new Float32Array(PROF_N + 2), CR_ENV = new Float32Array(PROF_N + 2);
for (let i = 0; i <= PROF_N + 1; i++) {
  const t = Math.min(1, i / PROF_N), r = 0.22;
  CR_PROF[i] = Math.exp(-(Math.sqrt(t * t + r * r) - r) * 4.2) * (1 - t * t) * (1 - t * t);
  CR_ENV[i] = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.8))), 0.75);
}
function crease(F, w, h, wrap, x0, y0, ang, L, R, A, bend = 0) {
  const cx = Math.cos(ang), cy = Math.sin(ang), x1 = x0 + cx * L, y1 = y0 + cy * L, m = R + Math.abs(bend) * L * 0.25 + 1;
  const ya = Math.floor(Math.min(y0, y1) - m), yb = Math.ceil(Math.max(y0, y1) + m), xa = Math.floor(Math.min(x0, x1) - m), xb = Math.ceil(Math.max(x0, x1) + m);
  const iL = 1 / L, iR = PROF_N / R, bl = bend * L;
  for (let y = ya; y <= yb; y++) {
    if (!wrap && (y < 0 || y >= h)) continue;
    const dy = y - y0, row = (wrap ? y & (h - 1) : y) * w;
    let lo = xa, hi = xb;
    if (cy > 1e-3 || cy < -1e-3) {
      const p = x0 + (dy * cx - m) / cy, q = x0 + (dy * cx + m) / cy;
      lo = Math.max(lo, Math.floor(Math.min(p, q))); hi = Math.min(hi, Math.ceil(Math.max(p, q)));
    }
    if (!wrap) { if (lo < 0) lo = 0; if (hi > w - 1) hi = w - 1; }
    for (let x = lo; x <= hi; x++) {
      const dx = x - x0, s = (dx * cx + dy * cy) * iL;
      if (s <= 0 || s >= 1) continue;
      let d = dy * cx - dx * cy - bl * s * (1 - s);
      if (d < 0) d = -d;
      const fs = s * PROF_N, is = fs | 0, env = CR_ENV[is] + (CR_ENV[is + 1] - CR_ENV[is]) * (fs - is);
      const fp = (d * iR) / (0.4 + 0.6 * env);
      if (fp >= PROF_N) continue;
      const ip = fp | 0;
      F[row + (wrap ? x & (w - 1) : x)] += A * env * (CR_PROF[ip] + (CR_PROF[ip + 1] - CR_PROF[ip]) * (fp - ip));
    }
  }
}

function normalFromHeight(H, w, h, sx, sy) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = ((y + h - 1) % h) * w, yp = ((y + 1) % h) * w, o = y * w;
    for (let x = 0; x < w; x++) {
      const dx = (H[o + ((x + 1) % w)] - H[o + ((x + w - 1) % w)]) * 0.5 * sx, dy = (H[yp + x] - H[ym + x]) * 0.5 * sy;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (o + x) * 4;
      out[i] = (-dx * il * 0.5 + 0.5) * 255; out[i + 1] = (-dy * il * 0.5 + 0.5) * 255;
      out[i + 2] = (il * 0.5 + 0.5) * 255; out[i + 3] = 255;
    }
  }
  return out;
}
function normalCavity(H, w, h, s, wrap) {
  const out = normalFromHeight(H, w, h, s, s), lw = w >> 2, lh = h >> 2;
  let low = new Float32Array(lw * lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    let a = 0;
    for (let j = 0; j < 4; j++) { const o = (y * 4 + j) * w + x * 4; a += H[o] + H[o + 1] + H[o + 2] + H[o + 3]; }
    low[y * lw + x] = a / 16;
  }
  low = wrap ? boxBlurWrap(boxBlurWrap(low, lw, lh, 2, 2), lw, lh, 2, 2) : boxBlurClamp(boxBlurClamp(low, lw, lh, 2), lw, lh, 2);
  const ix = (v, n) => (wrap ? ((v % n) + n) % n : v < 0 ? 0 : v >= n ? n - 1 : v);
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) / 4 - 0.5, y0 = Math.floor(fy), ty = fy - y0, r0 = ix(y0, lh) * lw, r1 = ix(y0 + 1, lh) * lw, o = y * w;
    for (let x = 0; x < w; x++) {
      const fx = (x + 0.5) / 4 - 0.5, x0 = Math.floor(fx), tx = fx - x0, xa = ix(x0, lw), xb = ix(x0 + 1, lw);
      const a = low[r0 + xa] + (low[r0 + xb] - low[r0 + xa]) * tx, b = low[r1 + xa] + (low[r1 + xb] - low[r1 + xa]) * tx;
      const c = 0.5 + (H[o + x] - (a + (b - a) * ty)) * 0.6;
      out[(o + x) * 4 + 3] = c <= 0 ? 0 : c >= 1 ? 255 : c * 255;
    }
  }
  return out;
}

const WR_TILE = 0.64, WEAVE = 0.04;
function weaveTex(strength = 1.6, threads = 96) {
  const N = 256;
  const h = field(N, N, (u, v) => Math.sin(u * TAU * threads) * Math.sin(v * TAU * threads) * 0.5 + pn(u * 24, v * 24, 17, 24, 24) * 0.25);
  return dataTex(normalFromHeight(h, N, N, strength, strength), N, N, {});
}

function cottonWrinkles() {
  const N = 1024, px = N / (WR_TILE * 1000), H = new Float32Array(N * N), rng = new RNG(7719);
  const dirAt = (x, y) => 3.4 * pn((x / N) * 3 + 0.37, (y / N) * 3 + 0.71, 301, 3, 3);
  const busy = (x, y) => smoothstep(0.28, 0.62, pn((x / N) * 5 + 0.2, (y / N) * 5 + 0.6, 302, 5, 5));
  for (let k = 0; k < 56; k++) {
    const ox = rng.range(0, N), oy = rng.range(0, N), base = dirAt(ox, oy) + (rng.chance(0.12) ? HP : 0);
    const fan = rng.chance(0.5), n = rng.int(2, 5), sp = rng.range(9, 17) * px, cb = Math.cos(base), sb = Math.sin(base);
    for (let i = 0; i < n; i++) {
      const L = rng.range(40, 140) * px, a = base + (fan ? rng.range(-0.36, 0.36) : rng.range(-0.09, 0.09));
      const off = fan ? rng.range(-2, 2) * px : (i - (n - 1) / 2) * sp + rng.range(-2, 2) * px, st = fan ? rng.range(0, 5) * px : rng.range(-30, 30) * px;
      const x0 = ox - sb * off + cb * st, y0 = oy + cb * off + sb * st, Rmm = rng.range(9, 18), A = Rmm * rng.range(0.09, 0.17) * (rng.chance(0.18) ? -0.6 : 1);
      crease(H, N, N, true, x0, y0, a, L, Rmm * px, A, rng.range(-0.45, 0.45));
    }
  }
  for (let k = 0; k < 1200; k++) {
    const x0 = rng.range(0, N), y0 = rng.range(0, N), keep = rng.next() < 0.2 + 0.8 * busy(x0, y0);
    const a = dirAt(x0, y0) + rng.gauss() * 0.6, Rmm = rng.range(4, 9), L = rng.range(12, 46) * px;
    const A = Rmm * rng.range(0.055, 0.12) * (rng.chance(0.4) ? -0.8 : 1);
    if (keep) crease(H, N, N, true, x0, y0, a, L, Rmm * px, A, rng.range(-0.4, 0.4));
  }
  const LN = 256, low = field(LN, LN, (u, v) => 1.0 * (pn(u * 22, v * 22, 44, 22, 22) - 0.5));
  for (let y = 0; y < N; y++) {
    const fy = y / 4, ya = fy | 0, ty = fy - ya, r0 = ya * LN, r1 = ((ya + 1) & (LN - 1)) * LN, o = y * N;
    for (let x = 0; x < N; x++) {
      const fx = x / 4, xa = fx | 0, tx = fx - xa, xb = (xa + 1) & (LN - 1);
      const a = low[r0 + xa] + (low[r0 + xb] - low[r0 + xa]) * tx, b = low[r1 + xa] + (low[r1 + xb] - low[r1 + xa]) * tx;
      H[o + x] += a + (b - a) * ty;
    }
  }
  return dataTex(normalCavity(H, N, N, px, true), N, N, {});
}

const PIL = { hw: 0.325, hl: 0.215, HEM: 0.03 };
function pillowFields() {
  const W = 1024, H = 682, px = W / 650, py = H / 430, F = new Float32Array(W * H), rng = new RNG(6203), hw = 325, hl = 215;
  const X = (mm) => (mm + hw) * px, Y = (mm) => (mm + hl) * py;
  const cr = (x, y, a, L, R, A, bend = 0) => crease(F, W, H, false, X(x), Y(y), a, L * px, R * px, A * 1.45, bend);
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const base = Math.atan2(-sy * hl, -sx * hw);
    for (let i = rng.int(5, 8); i > 0; i--) {
      const R = rng.range(5, 11);
      cr(sx * (hw - 22) + rng.range(-9, 9), sy * (hl - 22) + rng.range(-9, 9), base + rng.range(-0.75, 0.75), rng.range(50, 180), R, R * rng.range(0.07, 0.14), rng.range(-0.3, 0.3));
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = rng.range(0, TAU), d = rng.range(35, 70), R = rng.range(5, 9);
    cr(-10 + Math.cos(a) * d, 5 + Math.sin(a) * d * 0.8, a + rng.range(-0.3, 0.3), rng.range(40, 110), R, R * rng.range(0.05, 0.1), rng.range(-0.3, 0.3));
  }
  for (let k = 0; k < 700; k++) {
    const R = rng.range(2.2, 5);
    cr(rng.range(-hw, hw), rng.range(-hl, hl), rng.range(0, TAU), rng.range(8, 34), R, R * rng.range(0.04, 0.085) * (rng.chance(0.4) ? -0.8 : 1), rng.range(-0.3, 0.3));
  }
  const hx = hw - PIL.HEM * 1000;
  for (let y = -hl + 6; y < hl - 6; y += rng.range(5, 9)) {
    const R = rng.range(2.5, 4); cr(hx, y, rng.range(-0.25, 0.25), rng.range(8, 20), R, R * rng.range(0.05, 0.09));
  }
  const tex = dataTex(normalCavity(F, W, H, px, false), W, H, { wrap: false });
  const gw = 261, gh = 173, T = 400, G = new Float32Array(gw * gh), r2 = new RNG(6211);
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const base = Math.atan2(-sy * 0.215, -sx * 0.325);
    for (let i = r2.int(3, 4); i > 0; i--) {
      const R = r2.range(0.034, 0.052);
      crease(G, gw, gh, false, (sx * 0.285 + 0.325 + r2.range(-0.012, 0.012)) * T, (sy * 0.18 + 0.215 + r2.range(-0.012, 0.012)) * T, base + r2.range(-0.65, 0.65), r2.range(0.1, 0.24) * T, R * T, R * r2.range(0.14, 0.24), r2.range(-0.25, 0.25));
    }
  }
  return { tex, at: (x, z) => bil(G, gw, gh, (x + 0.325) * T, (z + 0.215) * T) };
}

// 女生莫兰迪碎花棉布（暖奶霜底布 + 鼠尾草浅枝叶 + 低饱和烟玫瑰粉与淡暮雾蓝细花）
const PRINT_TILE = 0.72;
function printTexture() {
  const S = 1536, U = S / (PRINT_TILE * 1000);
  const cv = makeCanvas(S, S), c = cv.getContext('2d');
  c.fillStyle = '#f3ede2';
  c.fillRect(0, 0, S, S);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const rng = new RNG(4421), G = 15, cell = S / G, sprigs = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    sprigs.push({ x: (i + 0.5 + rng.range(-0.34, 0.34)) * cell, y: (j + 0.5 + rng.range(-0.34, 0.34)) * cell, a: rng.range(0, TAU), seed: rng.int(1, 2147483000) });
  }
  const leaf = (r, x, y, ang, len, ink) => {
    const wid = len * r.range(0.22, 0.3);
    c.save(); c.translate(x, y); c.rotate(ang);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.42, -wid * 1.9, len, 0); c.quadraticCurveTo(len * 0.5, wid * 1.9, 0, 0); c.closePath();
    c.fillStyle = ink; c.fill(); c.restore();
  };
  const flower = (r, x, y, rad, petCol, centerCol) => {
    const n = 5, a0 = r.range(0, TAU);
    c.fillStyle = petCol;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k * TAU) / n;
      c.beginPath(); c.ellipse(x + Math.cos(a) * rad * 0.62, y + Math.sin(a) * rad * 0.62, rad * 0.56, rad * 0.42, a, 0, TAU); c.fill();
    }
    c.fillStyle = centerCol; c.beginPath(); c.arc(x, y, rad * 0.25, 0, TAU); c.fill();
  };
  const draw = (r) => {
    const t = r.range(-8, 8);
    const stemCol = `rgba(${136 + t},${150 + t},${136 + t},0.72)`;
    const leafCol = `rgba(${145 + t},${162 + t},${144 + t},0.65)`;
    const pinkFl = `rgba(${210 + t},${155 + t},${154 + t},0.78)`;
    const softFl = `rgba(${186 + t},${168 + t},${176 + t},0.72)`;
    const centCol = `rgba(${196 + t},${168 + t},${126 + t},0.85)`;
    const L = r.range(24, 38) * U, bend = r.range(-0.34, 0.34) * L, x1 = L * 0.5, y1 = bend, x2 = L, y2 = bend * r.range(-0.2, 0.5);
    const pt = (u) => [2 * (1 - u) * u * x1 + u * u * x2, 2 * (1 - u) * u * y1 + u * u * y2];
    const tg = (u) => Math.atan2(2 * (1 - 2 * u) * y1 + 2 * u * y2, 2 * (1 - 2 * u) * x1 + 2 * u * x2);
    c.strokeStyle = stemCol; c.lineWidth = r.range(0.45, 0.7) * U;
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke();
    const n = r.int(4, 6); let side = r.sign();
    for (let k = 0; k < n; k++) {
      const u = 0.14 + (0.76 * k) / (n - 1), [x, y] = pt(u), a = tg(u);
      leaf(r, x, y, a + side * r.range(0.55, 1.0), lerp(7.5, 4.8, u) * U, leafCol);
      side = -side;
    }
    const [ex, ey] = pt(1);
    flower(r, ex + Math.cos(tg(1)) * 1.9 * U, ey + Math.sin(tg(1)) * 1.9 * U, r.range(2.2, 3.0) * U, r.chance(0.7) ? pinkFl : softFl, centCol);
    if (r.chance(0.6)) {
      const [mx, my] = pt(0.52);
      flower(r, mx + r.range(-4, 4) * U, my + r.range(-4, 4) * U, r.range(1.6, 2.2) * U, softFl, centCol);
    }
  };
  const filler = (r) => {
    const leafC = 'rgba(148,162,146,0.52)', dotC = 'rgba(208,164,162,0.68)';
    if (r.chance(0.5)) { leaf(r, 0, 0, 0.5, 5.2 * U, leafC); leaf(r, 0, 0, -0.6, 4.4 * U, leafC); }
    else for (let b = 0; b < 3; b++) { c.fillStyle = dotC; c.beginPath(); c.arc(r.range(-2.6, 2.6) * U, r.range(-2.6, 2.6) * U, r.range(0.8, 1.2) * U, 0, TAU); c.fill(); }
  };
  for (let k = 0; k < 150; k++) sprigs.push({ x: rng.range(0, S), y: rng.range(0, S), a: rng.range(0, TAU), seed: rng.int(1, 2147483000), small: true });
  for (const sp of sprigs) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const px = sp.x + ox * S, py = sp.y + oy * S, m = 80 * U;
    if (px < -m || px > S + m || py < -m || py > S + m) continue;
    c.save(); c.translate(px, py); c.rotate(sp.a); (sp.small ? filler : draw)(new RNG(sp.seed)); c.restore();
  }
  const sm = makeCanvas(64, 64), sc2 = sm.getContext('2d');
  sc2.drawImage(cv, 0, 0, 64, 64);
  return { tex: canvasTex(cv, { srgb: true, repeat: [1 / PRINT_TILE, 1 / PRINT_TILE] }), avg: avgColor(sc2.getImageData(0, 0, 64, 64).data) };
}

// 粗棒针织盖毯贴图（温柔莫兰迪烟玫瑰粉 + 燕麦杂色纱线）
const KN = { SW: 0.0115, RH: 0.0082, COLS: 14, ROWS: 8, W: 768, H: 384 };
const K_ASP = KN.RH / KN.SW;
let capT = 0, capS = 0;
function cap(px, py, ax, ay, bx, by, r) {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
  let t = (wx * vx + wy * vy) / (vx * vx + vy * vy); t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = wx - vx * t, dy = wy - vy * t, d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return 0;
  capT = t; capS = (dx * vy - dy * vx) > 0 ? Math.sqrt(d2) / r : -Math.sqrt(d2) / r;
  return Math.sqrt(1 - d2 / (r * r));
}
function vst(fx, y) {
  const r0 = Math.floor(y), fy = y - r0, k0 = fy < 0.26 ? -1 : 0, k1 = fy > 0.37 ? 1 : 0; let h = 0;
  for (let k = k0; k <= k1; k++) {
    const yy = (y - (r0 + k)) * K_ASP;
    for (let s = 0; s < 2; s++) {
      const c = cap(fx, yy, s ? 0.56 : 0.44, -0.32 * K_ASP, s ? 0.85 : 0.15, 0.95 * K_ASP, 0.205);
      if (c > 0) {
        const env = 0.62 + 0.38 * Math.sin(Math.PI * capT), ply = 1 + 0.07 * Math.sin(TAU * (capT * 3.3 + capS * 0.34 * (s ? 1 : -1)));
        const v = 0.205 * c * env * ply; if (v > h) h = v;
      }
    }
  }
  return h;
}
function pst(x, y) {
  const r0 = Math.floor(y), fx = x - Math.floor(x), dA = fx - 0.5, dB = fx - Math.round(fx); let h = 0;
  for (let k = -1; k <= 1; k++) {
    const yy = y - (r0 + k);
    let ex = Math.max(Math.abs(dA) - 0.33, 0), ey = (yy - (0.3 + 0.11 * (1 - dA * dA * 6.25))) * K_ASP, d2 = (ex * ex + ey * ey) / (0.195 * 0.195);
    if (d2 < 1) h = Math.max(h, 0.19 * Math.sqrt(1 - d2) * (1 + 0.07 * Math.sin(TAU * dA * 5.2)));
    ex = Math.max(Math.abs(dB) - 0.31, 0); ey = (yy - (0.81 - 0.1 * (1 - dB * dB * 6.25))) * K_ASP; d2 = (ex * ex + ey * ey) / (0.185 * 0.185);
    if (d2 < 1) h = Math.max(h, 0.165 * Math.sqrt(1 - d2) * (1 + 0.07 * Math.sin(TAU * dB * 5.2)));
  }
  return h;
}
let kYarn = 0;
function knitH(su, sv) {
  if (su < 2 || (su >= 8 && su < 10)) { const p = pst(su, sv); kYarn = 0.06 + 0.8 * p; return 0.05 + p; }
  if (su >= 10) { const x = su - 10; kYarn = vst(x - Math.floor(x), sv); return 0.17 + 0.07 * Math.sin((Math.PI * x) / 4) + kYarn; }
  const xc = su - 2, ph = clamp((sv - 2) / 4), S = ph * ph * (3 - 2 * ph), bell = Math.sin(Math.PI * ph);
  let best = -1, by = 0;
  for (let o = 0; o < 2; o++) {
    const xl = xc - (o ? 4.5 - 3 * S : 1.5 + 3 * S) + 1.5;
    if (xl < 0 || xl >= 3) continue;
    const v = vst(xl - Math.floor(xl), sv), e = (xl - 1.5) / 1.56, hh = 0.36 + 0.3 * Math.sqrt(Math.max(0, 1 - e * e)) + (o ? -0.2 : 0.27) * bell + v;
    if (hh > best) { best = hh; by = v; }
  }
  if (best < 0) { const p = pst(su, sv); kYarn = 0.06 + 0.8 * p; return 0.05 + p; }
  kYarn = by; return best;
}
function knitTextures() {
  const { W, H, COLS, ROWS, SW } = KN, n = W * H;
  const Ht = new Float32Array(n), Yn = new Float32Array(n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; Ht[i] = knitH(((x + 0.5) / W) * COLS, ((y + 0.5) / H) * ROWS); Yn[i] = kYarn;
  }
  let low = boxBlurWrap(Ht, W, H, 8, 9); low = boxBlurWrap(low, W, H, 8, 9);
  const fine = new Float32Array(n), col = new Uint8Array(n * 4), base = [0.825, 0.692, 0.680]; // 莫兰迪干枯藕粉毛线
  let ar = 0, ag = 0, ab = 0;
  for (let i = 0; i < n; i++) {
    const x = i % W, y = (i / W) | 0;
    const fuzz = (hash2(x, y, 91) - 0.5) * 0.02 + (hash2(x >> 2, y >> 1, 92) - 0.5) * 0.02;
    fine[i] = (Ht[i] - low[i] + fuzz) * SW * 1000;
    const cav = smoothstep(0.0, 0.12, Yn[i]), deep = smoothstep(0.05, 0.75, Ht[i]);
    const hz = (hash2(x >> 3, y >> 1, 94) - 0.5) * 0.1 + (pn((x / W) * 28, (y / H) * 56, 95, 28, 56) - 0.5) * 0.13, fleck = hash2(x >> 2, y >> 3, 96);
    const k = (0.76 + 0.24 * cav) * (0.85 + 0.15 * deep) * (1 + (hash2(x >> 1, y, 93) - 0.5) * 0.06 + hz) * (fleck > 0.985 ? 0.78 : fleck > 0.96 ? 1.12 : 1);
    const r = clamp(base[0] * k * (1 + 0.08 * hz)), g = clamp(base[1] * k), b = clamp(base[2] * k * (1 - 0.08 * hz));
    col[i * 4] = r * 255; col[i * 4 + 1] = g * 255; col[i * 4 + 2] = b * 255; col[i * 4 + 3] = 255;
    ar += Math.pow(r, 2.2); ag += Math.pow(g, 2.2); ab += Math.pow(b, 2.2);
  }
  const tw = COLS * SW, th = ROWS * KN.RH, rep = [1 / tw, 1 / th];
  const LW = 256, LH = 128, lowS = new Float32Array(LW * LH); let lmin = 1e9;
  for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
    const v = low[Math.floor(y * (H / LH)) * W + Math.floor(x * (W / LW))];
    lowS[y * LW + x] = v; if (v < lmin) lmin = v;
  }
  const lowAt = (u, v) => {
    let fu = (u / tw) * LW - 0.5, fv = (v / th) * LH - 0.5;
    const iu = Math.floor(fu), iv = Math.floor(fv); fu -= iu; fv -= iv;
    const x0 = mod(iu, LW), x1 = (x0 + 1) % LW, y0 = mod(iv, LH), y1 = (y0 + 1) % LH;
    return (lerp(lerp(lowS[y0 * LW + x0], lowS[y0 * LW + x1], fu), lerp(lowS[y1 * LW + x0], lowS[y1 * LW + x1], fu), fv) - lmin) * SW;
  };
  return {
    map: dataTex(col, W, H, { srgb: true, repeat: rep }),
    normalMap: dataTex(normalFromHeight(fine, W, H, W / (tw * 1000), H / (th * 1000)), W, H, { repeat: rep }),
    avg: [ar / n, ag / n, ab / n], lowAt,
  };
}

// 奶油橡木拼接板材纹理（用于床框和软包边条）
const OAK_U = 1.6, OAK_V = 0.8;
function oakMaps() {
  const W = 512, Hh = 384, NST = 8, n = W * Hh, col = new Uint8Array(n * 4), Ht = new Float32Array(n), rg = new Uint8Array(n * 4), rng = new RNG(8817), st = [];
  for (let s = 0; s < NST; s++) st.push({ c0: rng.range(-0.05, 0.15), b: rng.range(0.015, 0.08), tone: rng.range(-0.03, 0.03), warm: rng.range(-1, 1), ox: rng.range(0, 40), rw: rng.range(0.0032, 0.0058), ph: rng.range(0, TAU) });
  const base = [0.932, 0.878, 0.785]; let ar = 0, ag = 0, ab = 0;
  for (let y = 0; y < Hh; y++) {
    const sv = (y / Hh) * NST, si = Math.floor(sv), t = (sv - si) * 0.1, S = st[si], et = Math.min(t, 0.1 - t), joint = et < 0.0016 ? 1 - et / 0.0016 : 0;
    for (let x = 0; x < W; x++) {
      const u = x / W, i = y * W + x;
      const w1 = pn(u * 5 + S.ox, t * 26 + si * 3.7, 51, 5, 0), fa = pn(u * 9 + S.ox, t * 640 + si * 11.3, 52, 9, 0), fb = pn(u * 150 + S.ox, t * 640 + si * 5.1, 53, 150, 0);
      const bb = S.b + 0.012 * Math.sin(TAU * u + S.ph), r = Math.sqrt((t - S.c0) * (t - S.c0) + bb * bb) + (w1 - 0.5) * 0.014;
      const p = r / S.rw, f = p - Math.floor(p), dr = (f < 0.14 ? f / 0.14 : 1) * (1 - smoothstep(0.18, 0.8, f)), pore = dr * (0.4 + fb);
      const gq = (fa - 0.5) * 0.075 + (fb - 0.5) * 0.045 + (w1 - 0.5) * 0.055 - pore * 0.10, dk = gq < 0 ? -gq : 0;
      const L = (1 + S.tone * 0.8) * (1 + gq) * (1 - 0.18 * joint);
      const cr = clamp(base[0] * L * (1 + 0.01 * S.warm)), cg = clamp(base[1] * L * (1 - 0.05 * dk)), cb = clamp(base[2] * L * (1 - 0.11 * dk - 0.015 * S.warm));
      col[i * 4] = cr * 255; col[i * 4 + 1] = cg * 255; col[i * 4 + 2] = cb * 255; col[i * 4 + 3] = 255;
      Ht[i] = -0.25 * joint - 0.06 * pore;
      rg[i * 4] = 255; rg[i * 4 + 1] = clamp(0.45 + pore * 0.09 + joint * 0.25) * 255; rg[i * 4 + 2] = 255; rg[i * 4 + 3] = 255;
      ar += Math.pow(cr, 2.2); ag += Math.pow(cg, 2.2); ab += Math.pow(cb, 2.2);
    }
  }
  return {
    map: dataTex(col, W, Hh, { srgb: true }),
    normalMap: dataTex(normalFromHeight(Ht, W, Hh, W / (OAK_U * 1000), Hh / (OAK_V * 1000)), W, Hh, {}),
    roughnessMap: dataTex(rg, W, Hh, {}), avg: [ar / n, ag / n, ab / n],
  };
}

// 诗集封面贴图（法式奶油莫兰迪诗集《MORNING SONNETS》）
function poetryBookCover() {
  const Wc = 1080, Hc = 788, cv = makeCanvas(Wc, Hc), c = cv.getContext('2d'), s0 = 512, s1 = 568, fx = s1 + 256, rng = new RNG(9941);
  c.fillStyle = '#e7d6cc'; c.fillRect(0, 0, Wc, Hc); // 温柔杏粉亚麻封面
  c.save(); c.beginPath(); c.rect(s1, 0, Wc - s1, Hc); c.clip();
  c.strokeStyle = '#9f8776'; c.lineWidth = 3; c.strokeRect(s1 + 42, 42, Wc - s1 - 84, Hc - 84);
  c.fillStyle = '#f6efe6'; c.beginPath(); c.ellipse(fx, 415, 118, 152, 0, 0, TAU); c.fill();
  // 极简植物剪影插画
  c.strokeStyle = '#7d8a7a'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(fx - 18, 535); c.quadraticCurveTo(fx - 6, 405, fx + 22, 295); c.stroke();
  c.fillStyle = '#8b9987';
  for (let i = 0; i < 6; i++) {
    const t = 0.2 + i * 0.13, px = lerp(fx - 14, fx + 18, t), py = lerp(520, 310, t);
    c.beginPath(); c.ellipse(px + (i % 2 ? 22 : -22), py, 19, 8, i % 2 ? -0.4 : 0.4, 0, TAU); c.fill();
  }
  c.fillStyle = '#6c5a4f'; c.textAlign = 'center'; c.font = '600 50px Georgia, serif';
  c.fillText('MORNING', fx, 134); c.fillText('SONNETS', fx, 196);
  c.font = 'italic 24px Georgia, serif'; c.fillText('selected poems at dawn', fx, 238);
  c.font = '500 26px Georgia, serif'; c.fillText('CLAIRE V.', fx, 706);
  c.restore();
  c.fillStyle = '#d8c3b8'; c.fillRect(s0, 0, s1 - s0, Hc);
  c.save(); c.translate((s0 + s1) / 2, Hc / 2); c.rotate(HP); c.fillStyle = '#625147'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '600 28px Georgia, serif'; c.fillText('MORNING SONNETS', -110, 0);
  c.font = 'italic 22px Georgia, serif'; c.fillText('Claire V.', 220, 0); c.restore();
  // 封底诗行引语
  c.fillStyle = '#66574e'; c.font = 'italic 21px Georgia, serif'; c.textAlign = 'left';
  const lines = [
    '“Quiet mornings smell of cotton,',
    'warm cedar, and half-remembered dreams.',
    'Keep the window slightly open',
    'so the spring light knows where to sit.”',
  ];
  lines.forEach((ln, i) => c.fillText(ln, 76, 210 + i * 38));
  c.fillStyle = '#f5eee4'; c.fillRect(320, 646, 120, 76); c.fillStyle = '#403834';
  for (let i = 0; i < 29; i++) c.fillRect(328 + i * 3.6, 653, rng.pick([1.2, 2.2]), 48);
  return canvasTex(cv, { srgb: true });
}

function careLabel() {
  const cv = makeCanvas(96, 144), c = cv.getContext('2d');
  c.fillStyle = '#f4efe6'; c.fillRect(0, 0, 96, 144);
  c.fillStyle = 'rgba(110,98,90,0.85)'; c.textAlign = 'center';
  c.font = 'bold 9px Arial, sans-serif'; c.fillText('ORGANIC LINEN', 48, 52);
  c.font = '8px Arial, sans-serif'; c.fillText('150 x 200 cm', 48, 66); c.fillText('gentle wash', 48, 100);
  c.strokeStyle = 'rgba(110,98,90,0.85)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(18, 76); c.lineTo(22, 88); c.lineTo(34, 88); c.lineTo(38, 76); c.stroke();
  c.strokeRect(58, 76, 12, 12); c.beginPath(); c.arc(64, 82, 4.5, 0, TAU); c.stroke();
  return canvasTex(cv, { srgb: true });
}

function detailPatch(tex, rep, str, cav, tint, shade) {
  return (shader) => {
    shader.uniforms.uDetN = { value: tex };
    shader.uniforms.uDetRep = { value: new THREE.Vector2(rep[0], rep[1]) };
    shader.uniforms.uDetStr = { value: str };
    shader.uniforms.uCav = { value: cav };
    shader.uniforms.uTint = { value: new THREE.Vector3(tint[0], tint[1], tint[2]) };
    shader.uniforms.uShade = { value: shade };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetN; uniform vec2 uDetRep; uniform float uDetStr; uniform float uCav; uniform vec3 uTint; uniform float uShade;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef USE_NORMALMAP_TANGENTSPACE
      {
        vec3 dN = texture2D(uDetN, vNormalMapUv * uDetRep).xyz * 2.0 - 1.0;
        normal = normalize(normal + (tbn[0] * dN.x + tbn[1] * dN.y) * uDetStr);
        float bedCav = min(texture2D(normalMap, vNormalMapUv).a * 2.0 - 1.0, 0.0);
        if (dot(vGd, vGd) > 1e-6) {
          float bedF = clamp((1.0 + giK * dot(normal, vGd)) / max(0.3, 1.0 + giK * dot(nonPerturbedNormal, vGd)), 0.0, 2.5);
          diffuseColor.rgb *= min(1.0, 1.1 / max(bedF, 0.001));
        }
        float bedMv = sin(vGiW.x * 6.3 + sin(vGiW.z * 4.7) * 1.9) * sin(vGiW.z * 5.9 + vGiW.x * 2.3 + 1.3);
        float bedSh = dot(normal - nonPerturbedNormal, normalize((viewMatrix * vec4(0.2, 0.32, -0.93, 0.0)).xyz));
        diffuseColor.rgb *= clamp(1.0 + uShade * bedSh, 0.6, 1.1) * (1.0 + uCav * bedCav) * (1.0 - 0.9 * uDetStr * dot(dN.xy, dN.xy)) * mix(vec3(1.0), uTint, 0.5 + 0.5 * bedMv);
      }
      #endif`);
  };
}

function makeMats() {
  const wr = cottonWrinkles(), weave = weaveTex(1.9, 96), print = printTexture(), knit = knitTextures(), pil = pillowFields(), oak = oakMaps();
  const lin = (v) => Math.pow(v, 2.2), M = { pillowFold: pil.at };
  const tile = (rot) => { const t = wr.clone(); t.repeat.set(1 / WR_TILE, 1 / WR_TILE); t.rotation = rot; t.needsUpdate = true; return t; };
  const caseMap = (flip) => { const t = pil.tex.clone(); t.repeat.set(1 / (2 * PIL.hw), (flip ? -1 : 1) / (2 * PIL.hl)); t.offset.set(0, flip ? 1 : 0); t.needsUpdate = true; return t; };
  const pilDet = [(2 * PIL.hw) / WEAVE, (2 * PIL.hl) / WEAVE];
  const cotton = ({ color = sc(1, 1, 1), map = null, albedo, nmap, wrScale = 0.9, rough = 0.9, sheen = 0.35, weaveStr = 0.3, cav = 0.3, shade = 0.7, det = [WR_TILE / WEAVE, WR_TILE / WEAVE], tint = [1, 1, 1] }) => {
    const p = { color, roughness: rough, normalMap: nmap, normalScale: new THREE.Vector2(wrScale, wrScale), sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 1, 1) };
    if (map) p.map = map;
    return pbr(p, { phys: true, key: 'bedcotton4', onCompile: detailPatch(weave, det, weaveStr, cav, tint, shade), bake: { albedo } });
  };

  M.duvet = cotton({ map: print.tex, albedo: print.avg, nmap: tile(0.4), wrScale: 1.05, cav: 0.3, shade: 0.72, tint: [1.0, 0.992, 0.98] });
  M.duvetLining = cotton({ color: sc(0.955, 0.922, 0.895), albedo: [lin(0.955), lin(0.922), lin(0.895)], nmap: tile(0.9), wrScale: 0.95, cav: 0.25, shade: 0.65, tint: [1.0, 0.985, 0.975] });
  M.sheet = cotton({ color: sc(0.945, 0.938, 0.920), albedo: [lin(0.945), lin(0.938), lin(0.92)], nmap: tile(1.15), wrScale: 0.85, cav: 0.22, shade: 0.58, sheen: 0.42, tint: [0.995, 0.995, 1.0] });
  M.pillowA = cotton({ color: sc(0.948, 0.922, 0.888), albedo: [lin(0.948), lin(0.922), lin(0.888)], nmap: caseMap(true), wrScale: 1.05, cav: 0.28, shade: 0.7, det: pilDet, tint: [1.0, 0.99, 0.98] });
  M.pillowB = cotton({ map: print.tex, albedo: print.avg, nmap: caseMap(false), wrScale: 1.05, cav: 0.28, shade: 0.7, det: pilDet, tint: [0.995, 0.992, 0.985] });

  M.knit = pbr({
    map: knit.map, normalMap: knit.normalMap, normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 1, sheen: 0.85, sheenRoughness: 0.8, sheenColor: sc(0.96, 0.88, 0.86),
  }, {
    phys: true, key: 'bedknit2', bake: { albedo: knit.avg },
    onCompile: (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float bedHv = sin(vGiW.x * 31.0 + sin(vGiW.z * 23.0) * 2.1) * sin(vGiW.z * 37.0 + vGiW.y * 43.0 + 0.7); diffuseColor.rgb *= 1.0 + 0.055 * bedHv; }`);
    },
  });
  M.knitLow = knit.lowAt;
  M.wood = pbr({ map: oak.map, normalMap: oak.normalMap, roughnessMap: oak.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(0.65, 0.65) }, { bake: { albedo: oak.avg } });

  const furN = dataTex(normalFromHeight(field(256, 256, (u, v) => {
    const f1 = worley2(u * 18, v * 18, 77, 18)[0];
    return 2.6 * Math.sqrt(Math.max(0, 1 - (f1 / 0.66) * (f1 / 0.66))) + 0.5 * pn(u * 90, v * 90, 78, 90, 90);
  }), 256, 256, 1.7, 1.7), 256, 256, { repeat: [6, 3] });
  M.plush = pbr({ color: sc(0.945, 0.922, 0.875), roughness: 1, normalMap: furN, normalScale: new THREE.Vector2(1.3, 1.3), sheen: 1, sheenRoughness: 0.85, sheenColor: sc(1, 0.98, 0.95) }, { phys: true, key: 'bedplush' });
  M.roseCushion = pbr({ color: sc(0.895, 0.778, 0.768), roughness: 1, normalMap: furN, normalScale: new THREE.Vector2(1.1, 1.1), sheen: 0.95, sheenRoughness: 0.8, sheenColor: sc(0.98, 0.9, 0.88) }, { phys: true, key: 'bedplushRose' });

  M.button = pbr({ color: sc(0.94, 0.92, 0.88), roughness: 0.25 });
  M.dark = pbr({ color: sc(0.05, 0.045, 0.045), roughness: 0.6 });
  M.paper = pbr({ color: sc(0.955, 0.935, 0.895), roughness: 0.9 });
  M.cover = pbr({ map: poetryBookCover(), roughness: 0.45, side: THREE.DoubleSide }, { bake: { albedo: [0.76, 0.64, 0.58] } });
  M.label = pbr({ map: careLabel(), roughness: 0.45, side: THREE.DoubleSide }, { bake: { albedo: [0.88, 0.84, 0.78] } });
  M.phone = pbr({ color: sc(0.86, 0.78, 0.76), roughness: 0.34 });
  M.lens = pbr({ color: sc(0.04, 0.04, 0.05), roughness: 0.08 });
  return M;
}

function woodBox(x, y, z, w, h, d, grain, voff, opts) {
  const g = boxAt(x, y, z, w, h, d, opts), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const P = [p.getX(i), p.getY(i), p.getZ(i)], N = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const na = N[0] > N[1] ? (N[0] > N[2] ? 0 : 2) : N[1] > N[2] ? 1 : 2;
    let ua = grain, va;
    if (na === grain) { ua = (grain + 1) % 3; va = (grain + 2) % 3; } else va = 3 - grain - na;
    uv.setXY(i, P[ua] / OAK_U + voff * 0.37, P[va] / OAK_V + voff);
    const edge = 1 - smoothstep(0.86, 0.995, Math.max(N[0], N[1], N[2]));
    const wear = edge * smoothstep(0.3, 0.75, pn(P[0] * 21 + 1.3, P[2] * 21 + 4.7, 181)) * 0.08;
    col[i * 3] = 1 + wear; col[i * 3 + 1] = 1 + wear; col[i * 3 + 2] = 1 + wear * 0.9;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 奶油橡木床架 + 双瓣羊羔绒软包云朵床头靠背
function buildFrame(g, M, globalM) {
  const o = { r: 0.008, rs: 3, maxEdge: 0.05 };
  const parts = [
    woodBox(0.10, 0.16, 1.90, 0.032, 0.19, 2.08, 2, 0.02, o),
    woodBox(1.548, 0.16, 1.90, 0.032, 0.19, 2.08, 2, 0.31, o),
    woodBox(0.132, 0.16, 1.90, 1.416, 0.19, 0.032, 0, 0.57, o),
    woodBox(0.10, 0.14, 3.94, 1.48, 0.84, 0.035, 0, 0.0, { r: 0.012, rs: 3, maxEdge: 0.05 }),
  ];
  // 温和锥形橡木圆桌腿
  for (const [lx, lz] of [[0.145, 1.945], [1.535, 1.945], [0.145, 3.935], [1.535, 3.935]]) {
    parts.push(cyl(0.018, 0.02, 0.162, 16, 0.028).translate(lx, 0, lz));
  }
  g.add(mesh(merge(parts), M.wood, 'bed-frame'));

  // 床脚底部拉丝黄铜包脚套
  const ferrules = [];
  for (const [lx, lz] of [[0.145, 1.945], [1.535, 1.945], [0.145, 3.935], [1.535, 3.935]]) {
    ferrules.push(cyl(0.0185, 0.0, 0.024, 16, 0.0195).translate(lx, 0, lz));
  }
  g.add(mesh(merge(ferrules), globalM.brass, 'bed-leg-brass'));

  // 排骨架实木底托（密闭防止床底漫反射透光）
  g.add(mesh(woodBox(0.132, 0.25, 1.932, 1.416, 0.03, 2.01, 2, 0.4, { r: 0.002, rs: 1, maxEdge: 0.12 }), M.wood, 'bed-slats'));

  // 双瓣圆润软包云朵床头靠垫（羊羔绒面料，x 左右两朵饱满弧枕）
  const cushionGeos = [];
  for (let side = 0; side < 2; side++) {
    const cx = side === 0 ? 0.475 : 1.205, cw = 0.70, ch = 0.62, cd = 0.095;
    const cg = roundedBox(cw, ch, cd, { r: 0.042, rs: 4, maxEdge: 0.028 });
    const p = cg.attributes.position, n = cg.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const u = px / (cw * 0.5), v = py / (ch * 0.5);
      // 柔和饱满微鼓弧度 + 左右中间拉紧略凹
      const dome = Math.max(0, 1 - u * u * 0.75) * Math.max(0, 1 - v * v * 0.72);
      const pinch = Math.exp(-u * u * 3.5) * Math.exp(-v * v * 3.5) * 0.014;
      const pushZ = n.getZ(i) < -0.2 ? -0.026 * dome + pinch : 0;
      p.setZ(i, pz + pushZ);
    }
    cg.computeVertexNormals();
    cg.translate(cx, 0.69, 3.895);
    cushionGeos.push(cg);
  }
  g.add(mesh(merge(cushionGeos), globalM.boucleCream, 'headboard-cushions'));
}

function buildMattress(g, M) {
  const w = MX1 - MX0, d = MZ1 - MZ0, R = 0.05;
  const geo = roundedBox(w, MH, d, { r: R, rs: 5, maxEdge: 0.021, skip: ['ny'] }).translate((MX0 + MX1) / 2, TOP - MH / 2, (MZ0 + MZ1) / 2);
  const p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const side = Math.hypot(nx, nz), hv = clamp((y - (TOP - MH)) / MH);
    const corner = Math.min(1, 2 * Math.abs(nx * nz));
    const tens = side * (ridge(pn((x + z) * 14, y * 3, 62)) ** 2) * (0.0025 + 0.004 * corner) * hv;
    const off = 0.004 * Math.sin(Math.PI * hv) * side + (fbm2(x * 9 + y * 5, z * 9 - y * 5, { oct: 3, seed: 61 }) - 0.5) * 0.003 * (1 - 0.5 * Math.max(0, ny)) + tens;
    x += nx * off; z += nz * off; y += ny * off - sagAt(x, z) * Math.max(0, ny);
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  g.add(mesh(geo, M.sheet, 'mattress'));

  const k = R * (1 - Math.SQRT1_2), x0 = MX0 + k, x1 = MX1 - k, z0 = MZ0 + k, z1 = MZ1 - k, rc = R - k, y = TOP - k + 0.0012, pts = [];
  const arc = (cx, cz, a0) => { for (let s = 0; s <= 6; s++) { const a = a0 + (s / 6) * HP; pts.push(new THREE.Vector3(cx + Math.cos(a) * rc, y, cz + Math.sin(a) * rc)); } };
  const line = (ax, az, bx, bz, m) => { for (let s = 1; s < m; s++) pts.push(new THREE.Vector3(lerp(ax, bx, s / m), y - sagAt(lerp(ax, bx, s / m), lerp(az, bz, s / m)) * 0.3, lerp(az, bz, s / m))); };
  arc(x1 - rc, z1 - rc, 0); line(x1 - rc, z1, x0 + rc, z1, 14);
  arc(x0 + rc, z1 - rc, HP); line(x0, z1 - rc, x0, z0 + rc, 20);
  arc(x0 + rc, z0 + rc, Math.PI); line(x0 + rc, z0, x1 - rc, z0, 14);
  arc(x1 - rc, z0 + rc, Math.PI * 1.5); line(x1, z0 + rc, x1, z1 - rc, 20);
  g.add(mesh(tube(null, 0.0042, { curve: new THREE.CatmullRomCurve3(pts, true, 'centripetal'), tubular: 240, radial: 6, cap: false }), M.sheet, 'piping'));
}

function pillowGeo(S, fold) {
  const { hw, hl } = PIL, { T, seed, dent, tilt, bend, yaw, hs = 0.026, flip = 1 } = S;
  const NU = 88, NV = 64, W1 = NU + 1, n = W1 * (NV + 1);
  const top = new Float32Array(n * 3), bot = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const NC = 64, cZ = new Float32Array(NC + 1), cY = new Float32Array(NC + 1), cA = new Float32Array(NC + 1);
  for (let k = 0; k <= NC; k++) {
    cA[k] = tilt * smoothstep(bend[0], bend[1], -1 + (2 * k) / NC);
    if (k > 0) { const am = (cA[k] + cA[k - 1]) / 2, ds = (2 * hl) / NC; cZ[k] = cZ[k - 1] + Math.cos(am) * ds; cY[k] = cY[k - 1] + Math.sin(am) * ds; }
  }
  const zMid = cZ[NC / 2], cy = Math.cos(yaw), sy = Math.sin(yaw);
  const put = (X, y, Z, arr, k) => {
    const f = clamp((Z / hl + 1) / 2) * NC, i0 = Math.min(NC - 1, Math.floor(f)), t = f - i0;
    const a = lerp(cA[i0], cA[i0 + 1], t), zz = lerp(cZ[i0], cZ[i0 + 1], t) - zMid - y * Math.sin(a), yy = lerp(cY[i0], cY[i0 + 1], t) + y * Math.cos(a);
    arr[k * 3] = X * cy + zz * sy; arr[k * 3 + 1] = yy; arr[k * 3 + 2] = -X * sy + zz * cy;
  };
  const seamH = (u, v, X) => {
    const open = smoothstep(hw - 0.08, hw - 0.006, X);
    return hs * (0.8 + 0.5 * pn(u * 2.3 + seed, v * 2.3 + 1.7, seed + 5)) * (1 - 0.8 * open) + 0.0035 * open * (1 + Math.sin(v * 7 + seed));
  };
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const tu = -1 + (2 * i) / NU, tv = -1 + (2 * j) / NV, u = Math.sin(tu * HP), v = Math.sin(tv * HP), pu = Math.cos(tu * HP), pv = Math.cos(tv * HP), k = j * W1 + i;
    const X = hw * u * (1 - 0.085 * pv * pv), Z = hl * v * (1 - 0.105 * pu * pu);
    const pp = Math.max(0, pu * pv) * (1 - smoothstep(hw - 0.074, hw - PIL.HEM, X));
    const dx = X - dent[0] * hw, dz = Z - dent[1] * hl, rr = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
    const puff = Math.pow(pp, 0.8) * (1 - dent[3] * Math.exp(-(rr * rr) / (dent[2] * dent[2])));
    const radial = 0.007 * ridge(pn((ang / TAU) * 14 + 7, rr * 5 + seed, seed + 3, 14, 0)) ** 2 * smoothstep(0.03, 0.11, rr) * (1 - smoothstep(0.2, 0.34, rr));
    const wr = 0.006 * bill(pn(X * 6 + seed, Z * 8 + 3.1, seed + 1)) + 0.003 * bill(pn(X * 13 + 1.7, Z * 15 + seed, seed + 2)) + radial + fold(X, Z * flip);
    const sh = seamH(u, v, X);
    put(X, sh + T * puff + wr * Math.sqrt(pp), Z, top, k);
    put(X, sh * (1 - Math.min(1, 1.5 * Math.pow(pp, 0.6))), Z, bot, k);
    uv[k * 2] = X + hw; uv[k * 2 + 1] = Z + hl;
  }
  const geo = merge([gridGeo(top, uv, NU, NV), gridGeo(bot, uv, NU, NV, { flip: true, stride: 2 })]);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  geo.translate(S.x, TOP - 0.006 - bb.min.y, S.backAt !== undefined ? S.backAt - bb.max.z : S.z);
  geo.computeBoundingBox();
  return geo;
}

function buildPillows(g, M) {
  const a = pillowGeo({ T: 0.116, seed: 301, dent: [0.1, -0.05, 0.13, 0.34], tilt: 0.16, bend: [-0.3, 0.9], yaw: 0.07, x: 0.49, backAt: 3.84, flip: -1 }, M.pillowFold);
  const b = pillowGeo({ T: 0.122, seed: 317, dent: [-0.1, 0.0, 0.17, 0.32], tilt: 0.88, bend: [-0.8, 0.3], yaw: -0.09, x: 1.16, backAt: 3.845 }, M.pillowFold);
  g.add(mesh(a, M.pillowA, 'pillowA'), mesh(b, M.pillowB, 'pillowB'));
  return b.boundingBox.min.z;
}

// ---------------------------------------------------------------- 被子高度场与翻折叠边
const DV_T = 0.05;
const DC = { c00: [0.21, 2.02], c10: [1.84, 2.0], c01: [0.2, 3.42], c11: [1.7, 3.45] };
const DV_EDGE = (() => {
  const mk = (a, b) => {
    let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    let c = -(nx * a[0] + nz * a[1]); if (nx * 1.0 + nz * 2.7 + c < 0) { nx = -nx; nz = -nz; c = -c; }
    return [nx, nz, c];
  };
  return [mk(DC.c00, DC.c01), mk(DC.c10, DC.c11), mk(DC.c00, DC.c10), mk(DC.c01, DC.c11)];
})();
function dvEdge(x, z) {
  const E = DV_EDGE, a = Math.min(E[0][0] * x + E[0][1] * z + E[0][2], E[1][0] * x + E[1][1] * z + E[1][2]);
  const b = Math.min(E[2][0] * x + E[2][1] * z + E[2][2], E[3][0] * x + E[3][1] * z + E[3][2]), R = 0.07;
  return a < R && b < R ? R - Math.hypot(R - a, R - b) : Math.min(a, b);
}
const FL0 = [1.33, 3.14], FN = [0.6, 0.8], FT = [-0.8, 0.6];
function foldQ(x, z) {
  const dx = x - FL0[0], dz = z - FL0[1], tau = dx * FT[0] + dz * FT[1];
  return dx * FN[0] + dz * FN[1] + 0.02 * Math.sin(tau * 5.2 + 0.8) + 0.008 * Math.sin(tau * 13 + 2);
}
const LOBE_SCALE = 0.34;
const LOBES = [
  [0.88, 2.6, 0.34, 0.17, 12, 0.185], [0.8, 2.93, 0.3, 0.13, 20, 0.142],
  [0.62, 2.5, 0.3, 0.165, -25, 0.118], [0.36, 2.76, 0.52, 0.2, 97, 0.095],
  [0.7, 2.24, 0.42, 0.22, 8, 0.072], [0.47, 3.18, 0.34, 0.2, -18, 0.078],
  [1.0, 3.14, 0.33, 0.19, 24, 0.06], [1.34, 2.46, 0.42, 0.32, 80, 0.06],
  [1.2, 2.9, 0.28, 0.18, -35, 0.03], [1.1, 2.26, 0.27, 0.16, -20, 0.05],
].map(([cx, cz, a, b, deg, h]) => ({
  cx, cz, ia: 1 / a, ib: 1 / b, c: Math.cos((deg * Math.PI) / 180), s: Math.sin((deg * Math.PI) / 180), h: h * LOBE_SCALE,
}));
const CALM = { tm: 0, fm: 0, bk: 0 };
function calmAt(x, z) {
  const tm = smoothstep(1.1, 1.24, x) * smoothstep(2.05, 2.16, z) * (1 - smoothstep(2.66, 2.78, z));
  const q = foldQ(x, z), tau = (x - FL0[0]) * FT[0] + (z - FL0[1]) * FT[1];
  const fm = smoothstep(-0.46, -0.33, q) * (1 - smoothstep(0.0, 0.05, q)) * smoothstep(-0.6, -0.48, tau) * (1 - smoothstep(0.48, 0.58, tau));
  const bx = (x - BOOK.x) / 0.13, bz = (z - BOOK.z) / 0.13, b2 = bx * bx + bz * bz, bk = Math.exp(-b2 * b2);
  CALM.tm = tm; CALM.fm = fm; CALM.bk = bk;
  return (1 - 0.8 * tm) * (1 - 0.7 * fm) * (1 - 0.92 * bk);
}
function dvBase(x, z) {
  const w1 = pn(x * 2.6 + 3.1, z * 2.6 + 1.7, 101) - 0.5, w2 = pn(x * 2.6 + 9.4, z * 2.6 + 5.2, 102) - 0.5;
  const wx = x + w1 * 0.1, wz = z + w2 * 0.1;
  const hang = smoothstep(P0 - 0.05, P0 + 0.09, x), calm = calmAt(x, z), fm = CALM.fm;
  let M = 0;
  for (let i = 0; i < LOBES.length; i++) {
    const L = LOBES[i], dx = wx - L.cx, dz = wz - L.cz, u = (dx * L.c + dz * L.s) * L.ia, v = (-dx * L.s + dz * L.c) * L.ib, r2 = u * u + v * v;
    if (r2 >= 1) continue;
    const sub = L.h > 0.09 ? 0.8 + 0.3 * bill(pn(u * 0.9 + i * 7.1 + w1 * 1.6, v * 1.7 + i * 3.7 + w2 * 1.3, 160 + i)) : 1;
    M = smax(M, L.h * (1 - r2 * Math.sqrt(r2)) * Math.pow(1 - r2, 0.35) * sub, 0.009);
  }
  const ua = wx * 0.766 - wz * 0.643, va = wx * 0.643 + wz * 0.766;
  const bA = Math.abs(2 * pn(ua / 0.6 + 1.3, va / 0.118 + 0.4, 111) - 1);
  const bB = Math.abs(2 * pn(wz / 0.62 + 4.2, wx / 0.125 + 2.2, 113) - 1);
  const bC = Math.abs(2 * pn(wx / 0.58 + 8.8, wz / 0.12 + 3.3, 115) - 1);
  const fA = 1 - (1 - bA) * (1 - bA) + 0.4 * bill(pn(ua / 0.24 + va * 1.1, va / 0.057 + 7.7, 112));
  const fB = 1 - (1 - bB) * (1 - bB) + 0.4 * bill(pn(wz / 0.25 + 1.9, wx / 0.06 + wz * 1.3, 114));
  const fC = 1 - (1 - bC) * (1 - bC) + 0.4 * bill(pn(wx / 0.24 + 5.1, wz / 0.058 + wx * 0.9, 116));
  const wB = Math.max(smoothstep(0.62, 0.3, x), smoothstep(1.22, 1.46, x) * (1 - hang));
  const wC = smoothstep(2.6, 2.22, z) * (1 - wB * 0.6), wA = clamp(1 - 0.75 * wB - 0.75 * wC);
  const folds = wA * 0.042 * fA + wB * 0.03 * fB + wC * 0.032 * fC;
  let fl = 0;
  if (x > P0) { const gh = x - P0; fl = 0.05 * smoothstep(0.04, 0.3, gh) * bill(pn(z / 0.2 + 0.35 * Math.sin(z * 9 + gh * 3), gh * 1.4 + 0.3, 121)); }
  const am = (0.6 + 0.75 * pn(x * 1.7 + 11.3, z * 1.7 + 0.9, 117)) * (1 + 1.3 * M);
  let H = DV_T * (0.92 + 0.3 * pn(x * 3.1 + 2.7, z * 3.1 + 8.1, 118) * (1 - fm))
    + M * (1 - 0.9 * hang) * (1 - 0.8 * fm) * (1 - 0.9 * CALM.bk)
    + folds * am * (1 - hang) * calm + fl - 0.007 * CALM.bk;
  if (H > 0.23) H = 0.23 + 0.035 * Math.tanh((H - 0.23) / 0.035);
  return H;
}
const DF = { x0: 0.13, z0: 1.93, h: 0.005, nx: 361, nz: 321, B: null, h2: 0.0025, nx2: 721, nz2: 641, C: null };
function buildDuvetField() {
  const { x0, z0, h, nx, nz, h2, nx2, nz2 } = DF, B = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) B[j * nx + i] = dvBase(x0 + i * h, z0 + j * h);
  let bl = boxBlurClamp(B, nx, nz, 5); bl = boxBlurClamp(bl, nx, nz, 5);
  for (let k = 0; k < B.length; k++) B[k] = -smax(-B[k], -(bl[k] + 0.012), 0.012);
  DF.B = B;
  const C = new Float32Array(nx2 * nz2), rng = new RNG(5521), T = 1 / h2, cx = (x) => (x - x0) * T, cz = (z) => (z - z0) * T;
  const one = (x, z, a, L, amp = 1) => { const R = rng.range(0.024, 0.04); crease(C, nx2, nz2, false, cx(x), cz(z), a, L * T, R * T, R * rng.range(0.16, 0.3) * amp, rng.range(-0.3, 0.3)); };
  const fan = (x, z, dir, spread, n, lmin, lmax) => { for (let i = 0; i < n; i++) one(x + rng.range(-0.02, 0.02), z + rng.range(-0.02, 0.02), dir + rng.range(-spread, spread), rng.range(lmin, lmax)); };
  fan(1.2, 2.68, 0.2, 0.9, 7, 0.12, 0.3); fan(0.56, 2.52, Math.PI + 0.2, 0.8, 6, 0.1, 0.26);
  fan(0.6, 2.77, 0.28, 0.25, 4, 0.14, 0.34); fan(1.47, 3.2, Math.PI, 0.7, 6, 0.1, 0.28);
  fan(0.35, 3.33, -1.2, 0.8, 5, 0.1, 0.24); fan(0.3, 2.12, 0.9, 0.6, 5, 0.1, 0.26); fan(1.42, 2.1, 2.2, 0.6, 4, 0.1, 0.24);
  for (const t of [-0.3, 0, 0.3]) fan(FL0[0] + FT[0] * t - FN[0] * 0.07, FL0[1] + FT[1] * t - FN[1] * 0.07, Math.atan2(-FN[1], -FN[0]), 0.6, 3, 0.08, 0.2);
  for (let k = 0; k < 200; k++) {
    const x = rng.range(0.2, 1.62), z = rng.range(2.0, 3.45), base = 7.5 * pn(x * 1.3 + 5.3, z * 1.3 + 2.9, 171) + (rng.chance(0.25) ? HP : 0);
    const n = rng.int(1, 3), sp = rng.range(0.025, 0.055), neg = rng.chance(0.3) ? -0.8 : 1;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * sp;
      one(x - Math.sin(base) * off + rng.range(-0.03, 0.03), z + Math.cos(base) * off + rng.range(-0.03, 0.03), base + rng.range(-0.15, 0.15), rng.range(0.06, 0.24), neg);
    }
  }
  for (let j = 0; j < nz2; j++) for (let i = 0; i < nx2; i++) {
    const x = x0 + i * h2, z = z0 + j * h2, k = j * nx2 + i;
    if (C[k] === 0) continue;
    C[k] *= calmAt(x, z) * (1 - smoothstep(P0 - 0.05, P0 + 0.09, x)) * (0.35 + 0.65 * smoothstep(0.02, 0.09, dvEdge(x, z))) * (0.7 + 0.6 * pn(x * 2.3 + 1.1, z * 2.3 + 7.7, 172));
  }
  DF.C = C;

  const cyb = Math.cos(BOOK.yaw), syb = Math.sin(BOOK.yaw), S = [];
  for (const lx of [-0.128, 0.128]) for (const lz of [-0.09, -0.045, 0, 0.045, 0.09]) {
    S.push([lx, lz, dvH(BOOK.x + lx * cyb + lz * syb, BOOK.z - lx * syb + lz * cyb)]);
  }
  let pa = 0, pb = 0, pc = 0, sxx = 0, szz = 0;
  for (const [lx, lz, e] of S) { pa += e / S.length; pb += e * lx; pc += e * lz; sxx += lx * lx; szz += lz * lz; }
  pb /= sxx; pc /= szz;
  const res = S.map(([lx, lz, e]) => e - (pa + pb * lx + pc * lz)).sort((p, q) => p - q);
  pa += res[3] - 0.001;
  DF.book = { a: pa, b: pb, c: pc };
  const under = (x, z) => {
    const dx = x - BOOK.x, dz = z - BOOK.z, lx = dx * cyb - dz * syb, lz = dx * syb + dz * cyb;
    CALM.lx = lx; CALM.lz = lz;
    return (1 - smoothstep(0.135, 0.165, Math.abs(lx))) * (1 - smoothstep(0.1, 0.13, Math.abs(lz)));
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const m = under(x0 + i * h, z0 + j * h), k = j * nx + i; if (m <= 0) continue;
    const capV = pa + pb * CALM.lx + pc * CALM.lz + 0.026 * Math.max(0, 1 - Math.abs(CALM.lx) / 0.135) - 0.0005;
    if (B[k] > capV) B[k] = lerp(B[k], capV, m);
  }
  for (let j = 0; j < nz2; j++) for (let i = 0; i < nx2; i++) { const m = under(x0 + i * h2, z0 + j * h2); if (m > 0) C[j * nx2 + i] *= 1 - 0.95 * m; }
}
function dvH(x, z) {
  return cubicAt(DF.B, DF.nx, DF.nz, (x - DF.x0) / DF.h, (z - DF.z0) / DF.h)
    + bil(DF.C, DF.nx2, DF.nz2, (x - DF.x0) / DF.h2, (z - DF.z0) / DF.h2);
}

const HEM = 0.0036, BAND = 0.016;
const hemProf = (ed) => Math.pow(prof(ed - BAND, 0.07), 1.25);
function hemElev(H, ed, x, z) {
  if (ed > BAND + 0.07) return H;
  const pr = hemProf(ed), u = (ed - BAND) / 0.0024;
  const lip = HEM + 0.0035 * pn(x * 31 + 2.2, z * 31 + 7.9, 157) * smoothstep(-0.002, 0.012, ed);
  const puck = 0.0022 * (pn(x * 55 + 1.3, z * 55 + 4.1, 158) - 0.5) * Math.exp(-Math.abs(ed - BAND) / 0.014) * smoothstep(0, BAND, ed);
  return Math.max(0.0024, H * pr + lip * (1 - pr) + puck - 0.0011 * Math.exp(-u * u));
}
function dvElev(x, z) { return hemElev(dvH(x, z), dvEdge(x, z), x, z); }
const BTN_X = [0.34, 0.575, 0.81, 1.045, 1.28, 1.515, 1.75], GAPE = [0.004, 0.012, 0.007, 0.002, 0.002, 0.002];
function footGape(x, z) {
  const E = DV_EDGE[2], d = E[0] * x + E[1] * z + E[2];
  if (d > 0.05 || x <= BTN_X[0] || x >= BTN_X[6]) return 0;
  let k = 0; while (x > BTN_X[k + 1]) k++;
  const s = Math.sin((Math.PI * (x - BTN_X[k])) / (BTN_X[k + 1] - BTN_X[k]));
  return GAPE[k] * s * s * (1 - smoothstep(0.0, 0.045, d));
}
const flapT = (x, z) => 0.05 + 0.02 * bill(pn(x / 0.17 + 3.3, z / 0.17 + 9.1, 151)) + 0.009 * bill(pn(x / 0.07 + 1.3, z / 0.07 + 4.4, 152));
const WARP = 0.022;
const warpX = (x, z) => WARP * (pn(x * 1.9 + 0.3, z * 1.9 + 4.1, 131) * 2 - 1), warpZ = (x, z) => WARP * (pn(x * 1.9 + 6.7, z * 1.9 + 2.9, 132) * 2 - 1);
const LEAN = 0.42;
function dvPlace(mx, mz, e, eRef, o) {
  let X = mx + warpX(mx, mz), Z = mz + warpZ(mx, mz);
  const amt = LEAN * Math.max(0, eRef - 0.055) * (1 - smoothstep(P0 - 0.16, P0 - 0.03, X));
  if (amt > 0) { const a = 3.7 + 2.6 * (pn(mx * 0.9 + 4.2, mz * 0.9 + 1.3, 133) - 0.5); X += Math.cos(a) * amt; Z += Math.sin(a) * amt; }
  drape(X, Z, e, o);
}
function duvetSupport(X, Z, o) {
  const mx = X - warpX(X, Z), mz = Z - warpZ(X, Z);
  o.mx = X - warpX(mx, mz); o.mz = Z - warpZ(mx, mz); o.e = Math.max(0, dvElev(o.mx, o.mz));
}

function buildDuvet(g, M) {
  const NS = 288, NT = 272, W1 = NS + 1, N = W1 * (NT + 1);
  const sA = zonedAxis(NS, 1.58, 0.19, 1.27, 0.0046, 0.0105), tA = zonedAxis(NT, 1.43, 0.4, 1.34, 0.0046, 0.0105);
  const A = new Float32Array(N * 3), B = new Float32Array(N * 3), U = new Float32Array(N * 3), uv = new Float32Array(N * 2), Q = new Float32Array(N), PX = new Float32Array(N);
  const o = { x: 0, y: 0, z: 0 }, { c00, c10, c01, c11 } = DC;
  const set = (arr, k) => { arr[k * 3] = o.x; arr[k * 3 + 1] = o.y; arr[k * 3 + 2] = o.z; };
  for (let j = 0; j <= NT; j++) for (let i = 0; i <= NS; i++) {
    const a = sA[i], b = tA[j], k = j * W1 + i;
    const mx = lerp(lerp(c00[0], c10[0], a), lerp(c01[0], c11[0], a), b), mz = lerp(lerp(c00[1], c10[1], a), lerp(c01[1], c11[1], a), b);
    const ed = dvEdge(mx, mz), pr = hemProf(ed), E = hemElev(dvH(mx, mz), ed, mx, mz) + footGape(mx, mz), q = foldQ(mx, mz);
    uv[k * 2] = mx; uv[k * 2 + 1] = mz; Q[k] = q; PX[k] = mx + warpX(mx, mz);
    dvPlace(mx, mz, E, E, o); set(U, k);
    if (q <= 0) {
      set(A, k);
      dvPlace(mx, mz, Math.max(0.0012, (E - DV_T * pr - HEM) * smoothstep(0, -0.05, q)), E, o); set(B, k);
    } else {
      const lx = mx - FN[0] * q, lz = mz - FN[1] * q, eL = Math.max(0, dvElev(lx, lz)), tf = Math.max(0.004, flapT(mx, mz) * prof(ed, 0.03));
      const Rr = Math.max(0.003, 0.5 * (eL + tf)), qr = 2.4 * Rr;
      let w, e, eRef = eL;
      if (q < qr) { const th = (Math.PI * q) / qr; w = Rr * Math.sin(th); e = Rr * (1 - Math.cos(th)); }
      else { w = -(q - qr); eRef = Math.max(0, dvElev(lx + FN[0] * w, lz + FN[1] * w)); e = eRef + tf; }
      dvPlace(lx + FN[0] * w, lz + FN[1] * w, e, eRef, o); set(B, k);
      const tq = Math.min(q, 0.03) * 0.6, ax = lx - FN[0] * tq, az = lz - FN[1] * tq, eA = Math.max(0, dvElev(ax, az));
      dvPlace(ax, az, eA - 0.001, eA, o); set(A, k);
    }
  }
  relaxUV(U, NS, NT, uv, [180, 70, 34, 16]);
  const cq = (i, j, f) => f(Q[j * W1 + i], Q[j * W1 + i + 1], Q[(j + 1) * W1 + i], Q[(j + 1) * W1 + i + 1]);
  const upper = gridGeo(A, uv, NS, NT, { mask: (i, j) => cq(i, j, Math.min) < 0.012 });
  const flap = gridGeo(B, uv, NS, NT, { flip: true, mask: (i, j) => cq(i, j, Math.max) > -0.012 });
  const hem = gridGeo(B, uv, NS, NT, {
    flip: true, stride: 2,
    mask: (i, j) => {
      const j2 = Math.min(NT, j + 2), i2 = Math.min(NS, i + 2);
      return Math.max(Q[j * W1 + i], Q[j * W1 + i2], Q[j2 * W1 + i], Q[j2 * W1 + i2]) < -0.012
        && Math.max(PX[j * W1 + i2], PX[j2 * W1 + i2]) > P0 - 0.02;
    },
  });

  const rim = [], pushRim = (k) => { const s = Q[k] <= 0 ? A : B; rim.push(new THREE.Vector3(s[k * 3], s[k * 3 + 1], s[k * 3 + 2])); };
  for (let i = 0; i < NS; i += 3) pushRim(i);
  for (let j = 0; j < NT; j += 3) pushRim(j * W1 + NS);
  for (let i = NS; i > 0; i -= 3) pushRim(NT * W1 + i);
  for (let j = NT; j > 0; j -= 3) pushRim(j * W1);
  const seamCurve = new THREE.CatmullRomCurve3(rim, true, 'centripetal'); seamCurve.arcLengthDivisions = 1000;
  const seam = tube(null, 0.0017, { curve: seamCurve, tubular: 760, radial: 5, cap: false });

  const FD = [-0.004, 0.0, 0.007, 0.016, 0.028, 0.042], FJ = FD.length - 1;
  const LP = new Float32Array(W1 * (FJ + 1) * 3), LUV = new Float32Array(W1 * (FJ + 1) * 2), E2 = DV_EDGE[2];
  for (let j = 0; j <= FJ; j++) for (let i = 0; i <= NS; i++) {
    const k = j * W1 + i, mx = lerp(c00[0], c10[0], sA[i]) + E2[0] * FD[j], mz = lerp(c00[1], c10[1], sA[i]) + E2[1] * FD[j];
    dvPlace(mx, mz, j === 0 ? 0.0012 : 0.0016, 0, o);
    LP[k * 3] = o.x; LP[k * 3 + 1] = o.y; LP[k * 3 + 2] = o.z; LUV[k * 2] = mx; LUV[k * 2 + 1] = mz;
  }

  // 外被面用莫兰迪碎花，翻折内衬与滚边单独使用柔粉燕麦内衬！双色 AB 面层次感更高级！
  g.add(mesh(merge([upper, hem, seam, gridGeo(LP, LUV, NS, FJ)]), M.duvet, 'duvet'));
  g.add(mesh(flap, M.duvetLining, 'duvet-flap'));

  const discs = [], holes = [], Y = new THREE.Vector3(0, 1, 0), qt = new THREE.Quaternion(), P = new THREE.Vector3(), Pu = new THREE.Vector3(), Pv = new THREE.Vector3(), mat = new THREE.Matrix4();
  const top = (mx, mz, out) => { const e = dvElev(mx, mz) + footGape(mx, mz); dvPlace(mx, mz, e, e, o); out.set(o.x, o.y, o.z); };
  for (let b = 0; b < BTN_X.length; b++) {
    const a = (BTN_X[b] - c00[0]) / (c10[0] - c00[0]), mx = lerp(c00[0], c10[0], a) + E2[0] * 0.008, mz = lerp(c00[1], c10[1], a) + E2[1] * 0.008;
    top(mx, mz, P); top(mx + 0.004, mz, Pu); top(mx, mz + 0.004, Pv);
    const nrm = Pv.sub(P).cross(Pu.sub(P)).normalize();
    mat.compose(P.addScaledVector(nrm, 0.0003), qt.setFromUnitVectors(Y, nrm), new THREE.Vector3(1, 1, 1));
    discs.push(lathe([[0.0066, 0], [0.0066, 0.0014], [0.006, 0.002], [0.0052, 0.002], [0.0044, 0.0012], [0.00001, 0.0012]], 20).applyMatrix4(mat));
    for (const s of [-1, 1]) holes.push(new THREE.CircleGeometry(0.0008, 8).rotateX(-HP).translate(s * 0.0017, 0.00128, 0).rotateY(b * 1.3).applyMatrix4(mat));
  }
  g.add(mesh(merge(discs), M.button, 'buttons'), mesh(merge(holes), M.dark, 'buttonHoles'));

  const lg = gridPlane(0.022, 0.034, 0.0045), luv = lg.attributes.uv;
  for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getX(i) / 0.022, luv.getY(i) / 0.034);
  lg.scale(1.2, 1.35, 1).rotateX(-HP);
  const lp = lg.attributes.position;
  for (let i = 0; i < lp.count; i++) { const t = clamp(-lp.getZ(i) / 0.023); lp.setY(i, 0.006 * t * t + 0.0012 * Math.sin(lp.getX(i) * 180 + 1)); }
  lg.computeVertexNormals();
  dvPlace(0.69, lerp(c00[1], c10[1], (0.69 - c00[0]) / (c10[0] - c00[0])), 0.0022, 0, o);
  g.add(mesh(lg.rotateY(0.22).translate(o.x, o.y, o.z - 0.017), M.label, 'careLabel'));
}

function thLift(x, z) {
  const w1 = pn(x * 2.7 + 1.2, z * 2.7 + 2.4, 201) - 0.5, w2 = pn(x * 2.7 + 7.7, z * 2.7 + 4.1, 202) - 0.5, w3 = pn(x * 6.1 + 3.3, z * 6.1 + 0.4, 205) - 0.5;
  const r1 = Math.pow(0.5 - 0.5 * Math.cos(TAU * ((x * 0.9 + z * 0.44) / 0.2 + w1 * 2.6 + w3 * 0.5)), 0.62);
  const A1 = 0.028 + 0.085 * smoothstep(0.25, 0.75, pn(x * 2.6 + 3.3, z * 2.6 + 9.9, 203));
  const r2 = Math.pow(0.5 - 0.5 * Math.cos(TAU * ((-x * 0.5 + z * 0.87) / 0.105 + w2 * 2.0)), 0.7);
  const A2 = 0.042 * smoothstep(0.3, 0.8, pn(x * 3.4 + 1.1, z * 3.4 + 5.6, 204));
  const dx = (x - 1.44) / 0.2, dz = (z - 2.5) / 0.3, cx = (x - 1.5) / 0.16, cz = (z - 2.2) / 0.16;
  const h = 0.03 * Math.exp(-(dx * dx + dz * dz)) + A1 * r1 + A2 * r2;
  return 0.1 * Math.tanh(h / 0.1) * (1 - 0.45 * Math.exp(-(cx * cx + cz * cz)));
}

function buildThrow(g, M) {
  const NS = 160, NT = 200, W1 = NS + 1, N = W1 * (NT + 1), TT = 0.008;
  const sA = gradedAxis(NS, 0.55, [0.0014, 0.002, 0.0026]), tA = gradedAxis(NT, 0.7, [0.0014, 0.002, 0.0026]);
  const A = new Float32Array(N * 3), B = new Float32Array(N * 3), uv = new Float32Array(N * 2), PR = new Float32Array(N), o = { x: 0, y: 0, z: 0 }, sp = { mx: 0, mz: 0, e: 0 };
  const xl = (b) => 1.14 + 0.05 * b + 0.03 * Math.sin(b * 7 + 1) + 0.018 * Math.sin(b * 17 + 2);
  const xr = (b) => 1.6 + 0.014 * Math.sin(b * 9 + 2) + 0.2 * Math.exp(-(((b - 0.38) / 0.2) ** 2));
  const zf = (a) => 2.1 - 0.05 * a + 0.025 * Math.sin(a * 8 + 0.5) + 0.012 * Math.sin(a * 19 + 1);
  const zh = (a) => 2.74 - 0.05 * a + 0.03 * Math.sin(a * 6.5 + 2.2) + 0.014 * Math.sin(a * 15 + 0.3);
  for (let j = 0; j <= NT; j++) for (let i = 0; i <= NS; i++) {
    const su = sA[i] * 2 - 1, sv = tA[j] * 2 - 1;
    const a = 0.5 + 0.5 * su * Math.sqrt(1 - 0.3 * sv * sv * 0.5), b = 0.5 + 0.5 * sv * Math.sqrt(1 - 0.3 * su * su * 0.5), k = j * W1 + i;
    const x = lerp(xl(b), xr(b), a), z = lerp(zf(a), zh(a), b);
    const d = Math.min(Math.min(sA[i], 1 - sA[i]) * 0.55, Math.min(tA[j], 1 - tA[j]) * 0.7), pr = prof(d, 0.012);
    duvetSupport(x, z, sp);
    const lift = thLift(x, z) * (0.15 + 0.85 * smoothstep(0, 0.12, d));
    uv[k * 2] = x; uv[k * 2 + 1] = z; PR[k] = pr;
    dvPlace(sp.mx, sp.mz, sp.e + lift + TT * pr + 0.0008, sp.e, o); A[k * 3] = o.x; A[k * 3 + 1] = o.y; A[k * 3 + 2] = o.z;
    dvPlace(sp.mx, sp.mz, sp.e + Math.max(0.0006, lift - 0.0004), sp.e, o); B[k * 3] = o.x; B[k * 3 + 1] = o.y; B[k * 3 + 2] = o.z;
  }
  relaxUV(A, NS, NT, uv, [160, 50, 20, 8]);
  const up = gridGeo(A, uv, NS, NT);
  const p = up.attributes.position, nr = up.attributes.normal, tu = up.attributes.uv, remap = up.userData.remap;
  for (let q = 0; q < N; q++) {
    const k = remap[q]; if (k < 0) continue;
    const h = M.knitLow(tu.getX(k), tu.getY(k)) * PR[q];
    p.setXYZ(k, p.getX(k) + nr.getX(k) * h, p.getY(k) + nr.getY(k) * h, p.getZ(k) + nr.getZ(k) * h);
  }
  up.computeVertexNormals();
  const under = gridGeo(B, uv, NS, NT, { flip: true, stride: 4 });
  g.add(mesh(merge([up, under]), M.knit, 'knit-throw'));
}

// 云朵小抱枕 + 柔和藕粉圆形褶皱抱枕（点缀女生卧室床上层次感）
function buildAccentCushions(g, M, globalM) {
  // 左侧羊羔绒云朵抱枕
  const geo = new THREE.SphereGeometry(1, 48, 32), p = geo.attributes.position, R = [0.145, 0.085, 0.125];
  for (let i = 0; i < p.count; i++) {
    const ux = p.getX(i), uy = p.getY(i), uz = p.getZ(i);
    const bulge = 1 + 0.14 * Math.sin(ux * 3.1 + uz * 2.2) * (1 - uy * uy);
    p.setXYZ(i, ux * R[0] * bulge, uy * R[1], uz * R[2] * bulge);
  }
  geo.computeVertexNormals();
  geo.rotateZ(0.08).rotateY(0.32).translate(0.45, TOP + 0.155, 3.44);
  g.add(mesh(geo, M.plush, 'plush-cushion'));

  // 右前温柔烟粉揉褶小圆枕（带纽扣中心凹点）
  const rGeo = new THREE.SphereGeometry(1, 56, 36), rp = rGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
    const rad = Math.hypot(x, z), a = Math.atan2(z, x);
    const pleat = 0.012 * Math.sin(a * 18) * smoothstep(0.15, 0.9, rad);
    const pinch = 1 - 0.58 * Math.exp(-rad * rad * 18);
    rp.setXYZ(i, x * 0.165, y * 0.068 * pinch + pleat * y, z * 0.165);
  }
  rGeo.computeVertexNormals();
  rGeo.rotateX(0.42).rotateY(-0.28).translate(0.92, TOP + 0.135, 3.50);
  g.add(mesh(rGeo, M.roseCushion, 'round-petal-cushion'));

  // 小圆枕中央珍珠色布扣
  const btn = cyl(0.014, -0.005, 0.005, 16).rotateX(0.42).rotateY(-0.28).translate(0.92, TOP + 0.155, 3.47);
  g.add(mesh(btn, globalM.pearl, 'cushion-button'));
}

// 摊开的诗集、手机、玫瑰丝绒大肠发圈与玳瑁发抓
function buildBedProps(g, M, globalM, frontZ) {
  // 1. 摊开诗集《MORNING SONNETS》
  const { a, b, c } = DF.book;
  const book = group('bed-book');
  const pgW = 0.128, pgH = 0.18, thk = 0.012;
  const sideGeo = (sg) => {
    const pl = gridPlane(pgW, pgH, 0.008).rotateX(-HP);
    const p = pl.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = clamp(p.getX(i) / pgW + 0.5);
      const xLocal = sg * u * pgW;
      // 书页向上拱起弧度
      const lift = 0.022 * Math.sin(Math.pow(u, 0.72) * Math.PI) + thk * 0.5;
      p.setXYZ(i, xLocal, lift, p.getZ(i));
    }
    pl.computeVertexNormals();
    return pl;
  };
  const pages = merge([sideGeo(-1), sideGeo(1)]);
  book.add(mesh(pages, M.paper, 'book-pages'));
  // 微翻起的软壳封面下托
  const cov = boxAt(-pgW, 0, -pgH / 2, pgW * 2, 0.003, pgH, { r: 0.001, maxEdge: 0.025 });
  book.add(mesh(cov, M.cover, 'book-cover'));
  // 合在枕旁的书本下方高度对齐 DF.book 平面
  const baseY = TOP - sagAt(BOOK.x, BOOK.z) + a + 0.019;
  book.rotation.set(c, BOOK.yaw, -b);
  book.position.set(BOOK.x, baseY, BOOK.z);
  g.add(book);

  // 2. 枕前的手机（淡莫兰迪干枯玫瑰壳）
  const px = 1.15, pz = Math.min(3.30, frontZ - 0.06);
  const sO = { x: 0, y: 0, z: 0 };
  duvetSupport(px, pz, sO);
  const phone = group('bed-phone');
  phone.add(mesh(roundedBox(0.074, 0.008, 0.150, { r: 0.010, rs: 3, maxEdge: 0.02 }), M.phone, 'phone-body'));
  const camModule = roundedBox(0.028, 0.003, 0.028, { r: 0.005 }).translate(-0.018, 0.0048, -0.052);
  phone.add(mesh(camModule, M.phone, 'phone-cam'));
  phone.add(mesh(cyl(0.0045, 0.005, 0.007, 14).translate(-0.023, 0, -0.058), M.lens, 'phone-lens-1'));
  phone.add(mesh(cyl(0.0045, 0.005, 0.007, 14).translate(-0.012, 0, -0.050), M.lens, 'phone-lens-2'));
  phone.position.set(px, TOP - sagAt(px, pz) + sO.e + 0.008, pz);
  phone.rotation.set(0.05, 0.42, -0.04);
  g.add(phone);

  // 3. 温柔丝绒大肠发圈（scrunchie）与琥珀玳瑁抓夹（在被褶与诗集旁）
  const scX = 0.94, scZ = 2.66;
  const scSup = { mx: 0, mz: 0, e: 0 };
  duvetSupport(scX, scZ, scSup);
  const scPts = [];
  for (let i = 0; i <= 40; i++) {
    const th = (i / 40) * TAU;
    const rad = 0.032 + 0.006 * Math.sin(th * 9);
    const py = 0.008 + 0.004 * Math.cos(th * 7);
    scPts.push(new THREE.Vector3(Math.cos(th) * rad, py, Math.sin(th) * rad));
  }
  const scCurve = new THREE.CatmullRomCurve3(scPts, true);
  const scGeo = tube(null, (t) => 0.012 + 0.004 * Math.sin(t * TAU * 14), { curve: scCurve, tubular: 72, radial: 10, cap: false });
  scGeo.rotateX(0.08).rotateY(0.5).translate(scX, TOP - sagAt(scX, scZ) + scSup.e + 0.006, scZ);
  g.add(mesh(scGeo, globalM.velvetRose, 'bed-scrunchie'));

  // 琥珀玳瑁鲨鱼发抓（claw clip，双侧弧形爪瓣+金属弹簧轴）
  const clX = 0.87, clZ = 2.75;
  const clSup = { mx: 0, mz: 0, e: 0 };
  duvetSupport(clX, clZ, clSup);
  const clip = group('bed-claw-clip');
  const jawGeos = [];
  for (const s of [-1, 1]) {
    jawGeos.push(roundedBox(0.072, 0.022, 0.007, { r: 0.0025 }).rotateX(s * 0.28).translate(0, 0.012, s * 0.011));
    for (let k = -2; k <= 2; k++) {
      jawGeos.push(cyl(0.0022, 0.0, 0.018, 6, 0.0008).rotateZ(Math.PI).translate(k * 0.013, 0.010, s * 0.004));
    }
  }
  clip.add(mesh(merge(jawGeos), globalM.tortoiseShell, 'clip-jaws'));
  clip.add(mesh(cyl(0.003, -0.024, 0.024, 10).rotateZ(HP).translate(0, 0.022, 0), globalM.goldGloss, 'clip-spring'));
  clip.position.set(clX, TOP - sagAt(clX, clZ) + clSup.e + 0.009, clZ);
  clip.rotation.set(0.06, -0.65, 0.05);
  g.add(clip);
}

export async function build(ctx) {
  const { M: globalM, scene } = ctx;
  const G = group('bed');
  const M = makeMats();

  buildDuvetField();
  buildFrame(G, M, globalM);
  buildMattress(G, M);
  const frontZ = buildPillows(G, M);
  buildDuvet(G, M);
  buildThrow(G, M);
  buildAccentCushions(G, M, globalM);
  buildBedProps(G, M, globalM, frontZ);

  ctx.colliders.push({ min: [BED.x0, 0, BED.z0], max: [BED.x1 + 0.04, 1.0, BED.z1] });
  scene.add(G);
  return G;
}
