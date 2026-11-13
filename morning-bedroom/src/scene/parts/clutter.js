// 女性卧室生活气息与织物细节：椅背物理模拟藕粉针织开衫、羊羔绒交叉居家拖鞋、衣柜帆布托特包、卷起瑜伽垫、地板杂志叠与床头数据线。
import * as THREE from 'three';
import { RUG, WARDROBE } from '../layout.js';
import { pbr, fabric, sc, lacquerNormal } from '../materials.js';
import { RNG, clamp, lerp, smoothstep, fbm2, vnoise2, hash2 } from '../../core/rng.js';
import { makeCanvas, field, normalTex, canvasTex, avgColor } from '../../core/tex.js';
import { boxAt, roundedBox, tube, lathe, cyl, merge, mesh, group } from '../../core/geo.js';

export const order = 5;
export const label = '开衫、家居拖鞋、托特包与床边小物';

const PI = Math.PI;
const TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const M4 = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);

function orient(geo) {
  const idx = geo.index, pos = geo.attributes.position, nor = geo.attributes.normal;
  if (!idx || !nor) return geo;
  const arr = idx.array;
  const a = V3(), b = V3(), c = V3(), e1 = V3(), e2 = V3(), cr = V3();
  for (let i = 0; i < arr.length; i += 3) {
    const ia = arr[i], ib = arr[i + 1], ic = arr[i + 2];
    a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
    e1.subVectors(b, a); e2.subVectors(c, a); cr.crossVectors(e1, e2);
    const nx = nor.getX(ia) + nor.getX(ib) + nor.getX(ic);
    const ny = nor.getY(ia) + nor.getY(ib) + nor.getY(ic);
    const nz = nor.getZ(ia) + nor.getZ(ib) + nor.getZ(ic);
    if (cr.x * nx + cr.y * ny + cr.z * nz < 0) {
      const tmp = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = tmp;
    }
  }
  idx.needsUpdate = true;
  return geo;
}

function geoFrom(pos, nor, uv, idx, col = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function gridNormals(G) {
  const { W, H, P } = G, N = (G.N = new Float32Array(W * H * 3));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const il = Math.max(0, i - 1), ir = Math.min(W - 1, i + 1), jb = Math.max(0, j - 1), jt = Math.min(H - 1, j + 1);
    const kl = (j * W + il) * 3, kr = (j * W + ir) * 3, kb = (jb * W + i) * 3, kt = (jt * W + i) * 3;
    const ux = P[kr] - P[kl], uy = P[kr + 1] - P[kl + 1], uz = P[kr + 2] - P[kl + 2];
    const vx = P[kt] - P[kb], vy = P[kt + 1] - P[kb + 1], vz = P[kt + 2] - P[kb + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1, k = (j * W + i) * 3;
    N[k] = nx / l; N[k + 1] = ny / l; N[k + 2] = nz / l;
  }
}

function perimeter(W, r0, r1) {
  const out = [];
  for (let i = 0; i < W; i++) out.push([i, r0, 'v0']);
  for (let j = r0 + 1; j <= r1; j++) out.push([W - 1, j, 'u1']);
  for (let i = W - 2; i >= 0; i--) out.push([i, r1, 'v1']);
  for (let j = r1 - 1; j > r0; j--) out.push([0, j, 'u0']);
  return out;
}

function boundaryDirs(G) {
  const { W, H, P, N } = G, To = (G.To = new Float32Array(W * H * 3));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (i > 0 && i < W - 1 && j > 0 && j < H - 1) continue;
    const k = (j * W + i) * 3, q = (clamp(j, 1, H - 2) * W + clamp(i, 1, W - 2)) * 3;
    let tx = P[k] - P[q], ty = P[k + 1] - P[q + 1], tz = P[k + 2] - P[q + 2];
    const dn = tx * N[k] + ty * N[k + 1] + tz * N[k + 2]; tx -= dn * N[k]; ty -= dn * N[k + 1]; tz -= dn * N[k + 2];
    const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    To[k] = tx; To[k + 1] = ty; To[k + 2] = tz;
  }
}

function thickSheet(G, r0, r1, rim, RS = 4) {
  const { W, P, N, To, uv, col, th } = G, rows = r1 - r0 + 1;
  const pos = [], nor = [], uvs = [], cols = [], idx = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = r0; j <= r1; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, k3 = k * 3, h = th[k] * side, c = col ? col[k] : 1;
      pos.push(P[k3] + N[k3] * h, P[k3 + 1] + N[k3 + 1] * h, P[k3 + 2] + N[k3 + 2] * h);
      nor.push(N[k3] * side, N[k3 + 1] * side, N[k3 + 2] * side);
      uvs.push(uv[k * 2], uv[k * 2 + 1]); cols.push(c, c, c);
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = base + j * W + i, b = a + 1, c = a + W + 1, d = a + W;
      idx.push(a, b, c, a, c, d);
    }
  }
  const loop = perimeter(W, r0, r1), L = loop.length, base = pos.length / 3, R = RS + 1;
  for (const [i, j] of loop) {
    const k = j * W + i, k3 = k * 3, h = th[k], c = col ? col[k] : 1;
    for (let q = 0; q <= RS; q++) {
      const a = (q / RS) * PI, cs = Math.cos(a), sn = Math.sin(a);
      const nx = N[k3] * cs + To[k3] * sn, ny = N[k3 + 1] * cs + To[k3 + 1] * sn, nz = N[k3 + 2] * cs + To[k3 + 2] * sn;
      pos.push(P[k3] + nx * h, P[k3 + 1] + ny * h, P[k3 + 2] + nz * h);
      nor.push(nx, ny, nz); uvs.push(uv[k * 2], uv[k * 2 + 1]); cols.push(c, c, c);
    }
  }
  for (let m = 0; m < L; m++) {
    if (!rim[loop[m][2]]) continue;
    const m2 = (m + 1) % L;
    for (let q = 0; q < RS; q++) {
      const a = base + m * R + q, b = base + m2 * R + q, c = b + 1, d = a + 1;
      idx.push(a, b, c, a, c, d);
    }
  }
  return orient(geoFrom(pos, nor, uvs, idx, col ? cols : null));
}

function refine(src, W, H, nc) {
  const W2 = 2 * W - 1, H2 = 2 * H - 1, tmp = new Float64Array(W2 * H * nc), dst = new Float32Array(W2 * H2 * nc);
  const ev = (g, n, f) => {
    const G = (k) => (k < 0 ? 2 * g(0) - g(1) : k >= n ? 2 * g(n - 1) - g(n - 2) : g(k)), k = f >> 1;
    return f & 1 ? (G(k - 1) + 23 * G(k) + 23 * G(k + 1) + G(k + 2)) / 48 : (G(k - 1) + 4 * G(k) + G(k + 1)) / 6;
  };
  for (let j = 0; j < H; j++) for (let c = 0; c < nc; c++) { const g = (k) => src[(j * W + k) * nc + c]; for (let f = 0; f < W2; f++) tmp[(j * W2 + f) * nc + c] = ev(g, W, f); }
  for (let i = 0; i < W2; i++) for (let c = 0; c < nc; c++) { const g = (k) => tmp[(k * W2 + i) * nc + c]; for (let f = 0; f < H2; f++) dst[(f * W2 + i) * nc + c] = ev(g, H, f); }
  return dst;
}

function ribbon(samples) {
  const n = samples.length, ring = [], SEG = 3;
  for (let k = 0; k <= SEG; k++) { const a = -PI / 2 + (k / SEG) * PI; ring.push([1, Math.cos(a), Math.sin(a)]); }
  for (let k = 0; k <= SEG; k++) { const a = PI / 2 + (k / SEG) * PI; ring.push([-1, Math.cos(a), Math.sin(a)]); }
  const R = ring.length, pos = [], nor = [], uv = [], idx = [], T = V3(), Wd = V3(), Nn = V3();
  let len = 0;
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    if (i) len += s.p.distanceTo(samples[i - 1].p);
    T.subVectors(samples[Math.min(n - 1, i + 1)].p, samples[Math.max(0, i - 1)].p).normalize();
    Wd.copy(s.w).addScaledVector(T, -s.w.dot(T)).normalize(); Nn.crossVectors(Wd, T);
    for (const [sg, c, sn] of ring) {
      const lx = sg * (s.hw - s.ht) + s.ht * c, ly = s.ht * sn;
      pos.push(s.p.x + Wd.x * lx + Nn.x * ly, s.p.y + Wd.y * lx + Nn.y * ly, s.p.z + Wd.z * lx + Nn.z * ly);
      nor.push(Wd.x * c + Nn.x * sn, Wd.y * c + Nn.y * sn, Wd.z * c + Nn.z * sn);
      uv.push(lx + 0.05, len);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let r = 0; r < R; r++) {
    const a = i * R + r, b = i * R + ((r + 1) % R), c = b + R, d = a + R;
    idx.push(a, b, c, a, c, d);
  }
  return orient(geoFrom(pos, nor, uv, idx));
}

// ================================================================== 程序化针织 / 罗纹 / 托特印花纹理
function knitNormalTex() {
  const N = 256, WALES = 24, ROWS = 30;
  const H = field(N, N, (u, v) => {
    const x = u * WALES, y = v * ROWS, ix = Math.floor(x), iy = Math.floor(y), fy = y - iy, d = Math.abs(x - ix - 0.5);
    const q = (d - 0.05 - 0.36 * fy) / 0.2;
    return Math.max(0, 1 - q * q) * (0.7 + 0.3 * Math.sin(PI * fy)) * (0.8 + 0.4 * hash2(ix, iy, 91)) + (vnoise2(u * 140, v * 140, 7, 140) - 0.5) * 0.2;
  });
  return normalTex(H, N, N, 2.8);
}

function ribNormalTex() {
  const N = 256, RIBS = 16;
  const H = field(N, N, (u, v) => {
    const x = u * RIBS, ix = Math.floor(x), r = Math.pow(0.5 - 0.5 * Math.cos((x - ix) * TAU), 0.65);
    return r * (0.82 + 0.18 * Math.sin(v * 36 * TAU + ix * 2.1)) + (vnoise2(u * 110, v * 110, 3, 110) - 0.5) * 0.12;
  });
  return normalTex(H, N, N, 2.4);
}

function totePrintTex() {
  const W = 512, H = 560, cv = makeCanvas(W, H), c = cv.getContext('2d');
  c.fillStyle = '#f2ece1'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#5a6b5c'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'italic 36px Georgia, serif'; c.fillText('Bonjour Matin', W * 0.5, H * 0.38);
  c.strokeStyle = '#c48d85'; c.lineWidth = 3;
  c.beginPath(); c.arc(W * 0.5, H * 0.56, 36, 0, TAU); c.stroke();
  c.font = '18px Georgia, serif'; c.fillText('ATELIER · PARIS', W * 0.5, H * 0.72);
  return canvasTex(cv, { srgb: true, wrap: false });
}

// ================================================================== PBD 物理布料求解：藕粉软糯针织开衫搭挂在羊羔绒转椅靠背
function buildChairCardigan(root, chairCfg, knitMat, ribMat) {
  const { cx, cz, yaw } = chairCfg;
  const D = 0.016, NU = 30, NOUT = 30, NFR = 14, NA = 10, NS = 28, DS = 0.0155, SHIFT = 0.015, SKEW = 0.055, HEM = 0.055, CUFF = 0.38;
  const sleeveW = (s) => lerp(NA * D, 0.11, smoothstep(0, 0.36, s)) * (1 - 0.22 * smoothstep(0.36, 0.42, s));

  // 与 desk.js vanityChair 精确匹配的拱弧靠背及座垫碰撞球采样
  const sp = [];
  const ySeatTop = 0.502, seatR = 0.245, rCenter = 0.228;
  // 椅背弧面粒子采样（与 desk.js 的 backGeo 坐标一致）
  for (let iu = 0; iu <= 48; iu++) {
    const u = iu / 48, endCap = Math.pow(Math.sin(u * PI), 0.32);
    const a = lerp(-PI * 0.65, PI * 0.65, u), ang = a - PI / 2;
    const archH = 0.45 + 0.55 * Math.cos(a * 0.72);
    const yBase = 0.405 + 0.092 * 0.55 + 0.135 * archH;
    const thick = 0.036 * endCap, halfH = 0.118 * archH * endCap;
    for (let iv = 0; iv < 20; iv++) {
      const th = (iv / 20) * TAU;
      const rr = rCenter + thick * Math.cos(th), yy = yBase + halfH * Math.sin(th);
      sp.push(rr * Math.cos(ang), yy, rr * Math.sin(ang));
    }
  }
  // 坐垫圆盘表面碰撞点
  for (let ir = 1; ir <= 10; ir++) {
    const rad = (ir / 10) * seatR;
    for (let ia = 0; ia < 24; ia++) {
      const th = (ia / 24) * TAU;
      sp.push(rad * Math.cos(th), ySeatTop, rad * Math.sin(th));
    }
  }

  // 空间哈希加速碰撞检查
  const nSp = sp.length / 3, CS = 0.03, bx = -0.32, by = 0.40, bz = -0.32, gx = 22, gy = 16, gz = 22;
  const start = new Int32Array(gx * gy * gz + 1), ord = new Int32Array(nSp), cell = new Int32Array(nSp);
  for (let k = 0; k < nSp; k++) {
    const ix = clamp(Math.floor((sp[k * 3] - bx) / CS), 0, gx - 1);
    const iy = clamp(Math.floor((sp[k * 3 + 1] - by) / CS), 0, gy - 1);
    const iz = clamp(Math.floor((sp[k * 3 + 2] - bz) / CS), 0, gz - 1);
    cell[k] = (iz * gy + iy) * gx + ix;
    start[cell[k] + 1]++;
  }
  for (let c = 0; c < gx * gy * gz; c++) start[c + 1] += start[c];
  const fill = start.slice(0, gx * gy * gz);
  for (let k = 0; k < nSp; k++) ord[fill[cell[k]]++] = k;

  // 初期摆放：以椅背顶部（z = -0.228, y ≈ 0.768）为折痕倒 U 形搭放
  const Z0 = -0.228, Y0 = 0.768, RHO = 0.042;
  const BW = NU + 1, BH = NOUT + NFR + 1, SW = NA + 1, SH = NS + 1, JS = NOUT - 2;
  const nBody = BW * BH, nSl = SW * NS, n = nBody + 2 * nSl, n3 = n * 3;
  const X = new Float64Array(n3), Pp = new Float64Array(n3), pat = new Float64Array(n * 2);
  const ids = [new Int32Array(nBody), new Int32Array(SW * SH), new Int32Array(SW * SH)];
  const Wb = NU * D, LB = (NOUT + NFR) * D;

  const place = (a, b, zo, out, k) => {
    const q = NOUT * D + SKEW * clamp(a, -Wb * 0.5, Wb * 0.5) - b, x = a + SHIFT;
    const archDrop = 0.06 * (x / 0.25) ** 2;
    let y, z;
    if (q >= 0) {
      const th = q / RHO;
      if (th < PI * 0.5) { z = Z0 - RHO * Math.sin(th); y = Y0 - archDrop + RHO * Math.cos(th); }
      else { z = Z0 - RHO; y = Y0 - archDrop - (q - RHO * PI * 0.5); }
      z -= zo;
    } else {
      const th = (-q) / RHO;
      if (th < PI * 0.5) { z = Z0 + RHO * Math.sin(th); y = Y0 - archDrop + RHO * Math.cos(th); }
      else { z = Z0 + RHO; y = Y0 - archDrop - ((-q) - RHO * PI * 0.5); }
      z += zo;
    }
    out[k] = x; out[k + 1] = y; out[k + 2] = z;
  };

  for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
    const id = j * BW + i, a = (i - NU * 0.5) * D, b = j * D;
    ids[0][id] = id; pat[id * 2] = a; pat[id * 2 + 1] = b; place(a, b, 0, X, id * 3);
  }
  for (let p = 1; p <= 2; p++) {
    const sgn = p === 1 ? -1 : 1, phi = 0.9, rc = 0.14;
    for (let v = 0; v < SH; v++) for (let u = 0; u < SW; u++) {
      if (v === 0) { ids[p][u] = (JS - u) * BW + (sgn > 0 ? NU : 0); continue; }
      const id = nBody + (p - 1) * nSl + (v - 1) * SW + u;
      ids[p][v * SW + u] = id;
      const s = v * DS, al = Math.min(s, phi * rc) / rc, ex = Math.max(0, s - phi * rc);
      const sx = rc * Math.sin(al) + ex * Math.cos(al), sy = -rc * (1 - Math.cos(al)) - ex * Math.sin(al);
      const kk = (u / NA - 0.5) * sleeveW(s);
      const px = sgn * (Wb * 0.5 + sx - kk * Math.sin(al)), py = (JS - NA * 0.5) * D + sy - kk * Math.cos(al);
      pat[id * 2] = px; pat[id * 2 + 1] = py;
      place(px, py, 0.02 * smoothstep(0, 4, v), X, id * 3);
    }
  }
  Pp.set(X);

  const ca = [], cb = [], cr = [], ck = [];
  const link = (i0, i1, kind) => {
    if (i0 === i1) return;
    ca.push(i0); cb.push(i1);
    cr.push(Math.hypot(pat[i0 * 2] - pat[i1 * 2], pat[i0 * 2 + 1] - pat[i1 * 2 + 1]));
    ck.push(kind);
  };
  const wire = (id, W, H, sewn) => {
    for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
      const k = id[v * W + u], row = !(sewn && v === 0);
      if (u + 1 < W && row) link(k, id[v * W + u + 1], 0);
      if (v + 1 < H) link(k, id[(v + 1) * W + u], 0);
      if (u + 1 < W && v + 1 < H) { link(k, id[(v + 1) * W + u + 1], 1); link(id[v * W + u + 1], id[(v + 1) * W + u], 1); }
      if (u + 2 < W && row) link(k, id[v * W + u + 2], 2);
      if (v + 2 < H) link(k, id[(v + 2) * W + u], 2);
    }
  };
  wire(ids[0], BW, BH, false); wire(ids[1], SW, SH, true); wire(ids[2], SW, SH, true);
  const nc = ca.length, CA = Int32Array.from(ca), CB = Int32Array.from(cb), CR = Float64Array.from(cr), CK = Uint8Array.from(ck);
  const KLIST = [0.5, 0.25, 0.06], CF = new Float64Array(nc);
  for (let c = 0; c < nc; c++) { CA[c] *= 3; CB[c] *= 3; CF[c] = KLIST[CK[c]]; }

  // 顶部中央防滑固定针（让搭在椅背正中的针织衫不会整体溜到地板上）
  const pin = [];
  for (let i = 0; i < BW; i++) {
    const a = (i - NU * 0.5) * D; if (Math.abs(a + SHIFT) > 0.11) continue;
    const id = Math.round((NOUT * D + SKEW * a) / D) * BW + i;
    pin.push(id * 3, X[id * 3], Y0 + 0.018 - 0.05 * (a / 0.22) ** 2, Z0);
  }
  const applyPins = () => { for (let k = 0; k < pin.length; k += 4) { const q = pin[k]; X[q] = pin[k + 1]; X[q + 1] = pin[k + 2]; X[q + 2] = pin[k + 3]; } };

  // 运行 160 步 PBD 物理求解
  const rs = 0.012, rs2 = rs * rs, floor = 0.025, mu = 1.4;
  for (let step = 0; step < 160; step++) {
    const damp = step > 140 ? 0.55 : 0.95;
    for (let k = 0; k < n3; k += 3) {
      let vx = (X[k] - Pp[k]) * damp, vy = (X[k + 1] - Pp[k + 1]) * damp - 0.0005, vz = (X[k + 2] - Pp[k + 2]) * damp;
      const v2 = vx * vx + vy * vy + vz * vz;
      if (v2 > 0.000036) { const f = 0.006 / Math.sqrt(v2); vx *= f; vy *= f; vz *= f; }
      Pp[k] = X[k]; Pp[k + 1] = X[k + 1]; Pp[k + 2] = X[k + 2];
      X[k] += vx; X[k + 1] += vy; X[k + 2] += vz;
    }
    applyPins();
    for (let it = 0; it < 6; it++) {
      for (let q = 0; q < nc; q++) {
        const c = (it & 1) ? nc - 1 - q : q, a = CA[c], b = CB[c];
        const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < 1e-8) continue;
        const f = ((d - CR[c]) / d) * CF[c];
        X[a] += dx * f; X[a + 1] += dy * f; X[a + 2] += dz * f;
        X[b] -= dx * f; X[b + 1] -= dy * f; X[b + 2] -= dz * f;
      }
      applyPins();
    }
    for (let k = 0; k < n3; k += 3) {
      let x = X[k], y = X[k + 1], z = X[k + 2];
      if (y < floor) { X[k] = Pp[k]; X[k + 1] = floor; X[k + 2] = Pp[k + 2]; continue; }
      const ix0 = Math.floor((x - rs - bx) / CS), ix1 = Math.floor((x + rs - bx) / CS);
      const iy0 = Math.floor((y - rs - by) / CS), iy1 = Math.floor((y + rs - by) / CS);
      const iz0 = Math.floor((z - rs - bz) / CS), iz1 = Math.floor((z + rs - bz) / CS);
      if (ix1 < 0 || iy1 < 0 || iz1 < 0 || ix0 >= gx || iy0 >= gy || iz0 >= gz) continue;
      let best = rs2, bj = -1;
      for (let cz0 = Math.max(0, iz0); cz0 <= Math.min(gz - 1, iz1); cz0++)
        for (let cy0 = Math.max(0, iy0); cy0 <= Math.min(gy - 1, iy1); cy0++)
          for (let cx0 = Math.max(0, ix0); cx0 <= Math.min(gx - 1, ix1); cx0++) {
            const c = (cz0 * gy + cy0) * gx + cx0;
            for (let q = start[c]; q < start[c + 1]; q++) {
              const j = ord[q] * 3, ex = x - sp[j], ey = y - sp[j + 1], ez = z - sp[j + 2], d2 = ex * ex + ey * ey + ez * ez;
              if (d2 < best) { best = d2; bj = j; }
            }
          }
      if (bj < 0) continue;
      const d = Math.sqrt(best) || 1e-6, nx = (x - sp[bj]) / d, ny = (y - sp[bj + 1]) / d, nz = (z - sp[bj + 2]) / d, pen = rs - d;
      x = sp[bj] + nx * rs; y = sp[bj + 1] + ny * rs; z = sp[bj + 2] + nz * rs;
      let tx = x - Pp[k], ty = y - Pp[k + 1], tz = z - Pp[k + 2];
      const dn = tx * nx + ty * ny + tz * nz; tx -= dn * nx; ty -= dn * ny; tz -= dn * nz;
      const tl = Math.sqrt(tx * tx + ty * ty + tz * tz), fr = tl < 1e-9 ? 0 : ny > 0.35 ? 1 : Math.min(1, (mu * pen) / tl);
      X[k] = x - tx * fr; X[k + 1] = y - ty * fr; X[k + 2] = z - tz * fr;
    }
    applyPins();
  }

  const grab = (id) => { const P = new Float64Array(id.length * 3); for (let k = 0; k < id.length; k++) { P[k * 3] = X[id[k] * 3]; P[k * 3 + 1] = X[id[k] * 3 + 1]; P[k * 3 + 2] = X[id[k] * 3 + 2]; } return P; };
  const pieces = [{ kind: 'body', W: BW, H: BH, P: grab(ids[0]) }, { kind: 'sleeve', sgn: -1, W: SW, H: SH, P: grab(ids[1]) }, { kind: 'sleeve', sgn: 1, W: SW, H: SH, P: grab(ids[2]) }];

  const m4 = M4(cx, 0, cz, yaw), v = V3(), knitGeos = [], ribGeos = [];
  for (const pc of pieces) {
    const W = 2 * pc.W - 1, H = 2 * pc.H - 1, P = refine(pc.P, pc.W, pc.H, 3);
    for (let k = 0; k < W * H; k++) { v.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).applyMatrix4(m4); P[k * 3] = v.x; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z; }
    const G = { W, H, P, uv: new Float32Array(W * H * 2), col: new Float32Array(W * H), th: new Float32Array(W * H) };
    const sides = { u0: true, u1: true };
    let parts;
    if (pc.kind === 'body') {
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = j * W + i, a = (i / 2 - NU / 2) * D, b = (j / 2) * D, e = Math.min(b, LB - b);
        G.uv[k * 2] = a + 1; G.uv[k * 2 + 1] = b + 1;
        G.th[k] = 0.0028 + 0.0008 * (1 - smoothstep(HEM - 0.01, HEM + 0.004, e));
        G.col[k] = (0.95 + 0.09 * fbm2(a * 8 + 3, b * 8, { oct: 2, seed: 311 })) * (Math.abs(e - HEM) < 0.004 ? 0.85 : 1);
      }
      const r = Math.round((HEM / D) * 2);
      parts = [[0, r, { ...sides, v0: true }, ribGeos], [r, H - 1 - r, sides, knitGeos], [H - 1 - r, H - 1, { ...sides, v1: true }, ribGeos]];
    } else {
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = j * W + i, s = (j / 2) * DS, a = (i / (2 * NA) - 0.5) * sleeveW(s);
        G.uv[k * 2] = a + 0.37 + pc.sgn * 0.11; G.uv[k * 2 + 1] = s + 0.21;
        G.th[k] = lerp(0.0028, 0.0042, smoothstep(0, 0.06, s));
        G.col[k] = 0.95 + 0.09 * fbm2(a * 8 + 9 + pc.sgn, s * 8, { oct: 2, seed: 317 });
      }
      const r = Math.round((CUFF / DS) * 2);
      parts = [[0, Math.min(H - 2, r), { ...sides, v0: true }, knitGeos], [Math.min(H - 2, r), H - 1, { ...sides, v1: true }, ribGeos]];
    }
    gridNormals(G); boundaryDirs(G);
    for (const [r0, r1, rim, list] of parts) list.push(thickSheet(G, r0, r1, rim));
  }
  root.add(mesh(merge(knitGeos), knitMat, 'chairCardigan'), mesh(merge(ribGeos), ribMat, 'chairCardiganRib'));
}

// ================================================================== 地毯上交叉带毛绒居家拖鞋
function buildFluffySlippers(root, ctx) {
  const { M } = ctx;
  const soleMat = M.oatPaint;
  const furMat = M.boucleCream;

  const makeOne = (side, pos, ry) => {
    const sg = group('slipper');
    const L = 0.258, W = 0.094, hSole = 0.015;
    // 微翘记忆棉弧形鞋底
    const solePts = [];
    const nu = 36;
    for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * TAU;
      const x = Math.cos(a) * (L * 0.5);
      const waist = 1 - 0.18 * Math.exp(-((((x / (L * 0.5)) - 0.06) / 0.32) ** 2));
      const z = Math.sin(a) * (W * 0.5) * waist + side * 0.006 * (x / L);
      solePts.push([x, z]);
    }
    const shape = new THREE.Shape(solePts.map(([x, z]) => new THREE.Vector2(x, z)));
    const soleGeo = new THREE.ExtrudeGeometry(shape, { depth: hSole, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
    soleGeo.rotateX(-PI / 2).translate(0, 0.003, 0);
    sg.add(mesh(soleGeo, soleMat, 'slipperSole'));

    // 两条蓬松软羊羔绒交叉鞋带
    for (const dir of [-1, 1]) {
      const pts = [];
      const lift = dir > 0 ? 0.006 : 0;
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, ang = t * PI;
        const xx = 0.02 + dir * lerp(-0.042, 0.042, t);
        const zz = lerp(-W * 0.44, W * 0.44, t);
        const yy = hSole + 0.002 + (0.040 + lift) * Math.sin(ang);
        pts.push(V3(xx, yy, zz));
      }
      const strap = tube(pts, 0.0165, { tubular: 24, radial: 10 }).scale(1.25, 0.72, 1);
      sg.add(mesh(strap, furMat, 'slipperFurStrap'));
    }
    sg.position.set(pos[0], pos[1], pos[2]);
    sg.rotation.y = ry;
    return sg;
  };

  const y = RUG.h + 0.001;
  root.add(makeOne(-1, [1.74, y, 2.50], 0.22));
  root.add(makeOne(1, [1.82, y, 2.64], -0.14));
}

// ================================================================== 衣柜门把手上悬垂的奶油帆布托特包
function buildWardrobeTote(root, ctx) {
  const { M } = ctx;
  // 衣柜右拉手位置（fixtures.js: WARDROBE x=2.42..3.60, zf=3.40, ox0+ow/2=3.01, 右拉手 hx ≈ 3.065, hy=1.06, 朝 -Z 面向房间）
  const xc = 3.065, zd = WARDROBE.z0 - 0.022, yp = 1.04;
  const W = 0.34, H = 0.37, yb = 0.44, sa = 0.36;
  const edge = (s) => Math.pow(Math.max(0, 1 - s * s), 0.55);
  const toteMat = fabric([0.94, 0.90, 0.84], [0.5, 0.45, 0.38], {
    roughness: 0.94, map: totePrintTex(), normalMap: M._shared.weaveLinen, normalScale: new THREE.Vector2(0.8, 0.8),
  });
  toteMat.color.setRGB(1, 1, 1);
  toteMat.userData.bake.albedo = [0.78, 0.74, 0.67];

  const ptAt = (s, v, front) => {
    const x = xc + s * (W * 0.5) * (1 - 0.05 * smoothstep(0.5, 1, v));
    const y = yb + v * H - 0.01 * (1 - s * s) * Math.pow(1 - v, 3) - (front ? 0.006 * smoothstep(0.6, 1, v) * edge(s) : 0);
    let z = zd - 0.003 - 0.003 * edge(s) * fbm2(s * 2.2 + 5, v * 2.5, { oct: 2, seed: 41 });
    if (front) {
      const bulge = 0.028 * Math.exp(-(((v - 0.32) / 0.3) ** 2)) + 0.012 * smoothstep(0.5, 1, v);
      const fold = 0.004 * Math.sin(s * 6.5 + 0.9 + v * 1.2) * smoothstep(0.15, 0.7, v);
      z -= edge(s) * Math.max(0.004, bulge + fold) * Math.pow(smoothstep(0, 0.14, v), 0.6);
    }
    return V3(x, y, z);
  };

  // 构建前后双层立体闭合布袋曲面
  const NUb = 64, NVb = 32, pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= NVb; j++) for (let i = 0; i <= NUb; i++) {
    const u = i / NUb, v = j / NVb, front = u < 0.5;
    const p = ptAt(front ? -1 + 4 * u : 3 - 4 * u, v, front);
    pos.push(p.x, p.y, p.z);
    nor.push(0, 0, front ? -1 : 1);
    uv.push(1 - (front ? u * 2 : (1 - u) * 2), v);
  }
  for (let j = 0; j < NVb; j++) for (let i = 0; i < NUb; i++) {
    const a = j * (NUb + 1) + i, b = a + 1, c = a + NUb + 2, d = a + NUb + 1;
    idx.push(a, d, c, a, c, b);
  }
  const bagGeo = geoFrom(pos, nor, uv, idx);
  bagGeo.computeVertexNormals();
  root.add(mesh(bagGeo, toteMat, 'wardrobeToteBody'));

  // 帆布双肩带绕过衣柜黄铜把手
  const straps = [];
  for (const front of [true, false]) {
    const S = [];
    for (const sgn of [-1, 1]) {
      const lo = ptAt(sgn * sa, 0.92, front), hi = ptAt(sgn * sa, 1.0, front);
      const hookPt = V3(xc + sgn * 0.007, yp, zd - 0.004);
      const pts = front ? [lo, hi, hi.clone().lerp(hookPt, 0.55), hookPt] : [hookPt, hi.clone().lerp(hookPt, 0.55), hi, lo];
      for (const p of pts) S.push({ p, w: V3(1, 0, 0), hw: 0.011, ht: 0.0014 });
    }
    straps.push(ribbon(S));
  }
  root.add(mesh(merge(straps), M.oatmealLinen, 'wardrobeToteStraps'));
}

// ================================================================== 地毯边缘散落书刊 + 卷起鼠尾草瑜伽垫 + 墙边手机充电线
function buildFloorMagazinesAndCord(root, ctx) {
  const { M } = ctx;

  // 1. 地毯右上床边（x=1.96, z=3.14）一叠两本画刊
  const paintMag = (title, colBg, colAccent) => {
    const cv = makeCanvas(256, 340), c = cv.getContext('2d');
    c.fillStyle = colBg; c.fillRect(0, 0, 256, 340);
    c.fillStyle = colAccent; c.fillRect(28, 86, 200, 175);
    c.fillStyle = '#3b3430'; c.textAlign = 'center'; c.font = '600 32px Georgia, serif';
    c.fillText(title, 128, 56);
    c.font = 'italic 14px Georgia, serif'; c.fillText('AUTUMN ISSUE · PARIS', 128, 305);
    return pbr({ map: canvasTex(cv, { srgb: true, wrap: false }), roughness: 0.52 }, { bake: { albedo: [0.78, 0.75, 0.7] } });
  };
  const y0 = 0.001;
  const mag1 = mesh(boxAt(0, 0, 0, 0.21, 0.007, 0.285, { r: 0.001 }), paintMag('KINOKO', '#f2ebe2', '#d7b5ae'), 'floorMag1');
  mag1.position.set(1.86, y0, 3.04); mag1.rotation.y = 0.24;
  root.add(mag1);

  const mag2 = mesh(boxAt(0, 0, 0, 0.195, 0.006, 0.265, { r: 0.001 }), paintMag('CEREAL', '#ebe7e0', '#a9b8aa'), 'floorMag2');
  mag2.position.set(1.89, y0 + 0.0072, 3.06); mag2.rotation.y = -0.15;
  root.add(mag2);

  // 2. 衣柜顶或角落卷起的莫兰迪鼠尾草绿瑜伽垫（置于衣柜左侧与床头柜之间的靠墙地面立放或卧放在衣柜顶 x=3.18, y=2.10, z=3.66）
  const matPts = [];
  const R0 = 0.015, pitch = 0.005, turns = 6.5, len = 0.60;
  for (let i = 0; i <= 48; i++) {
    const t = i / 48, th = t * turns * TAU, r = R0 + pitch * turns * t;
    matPts.push(V3(Math.cos(th) * r, 0, Math.sin(th) * r));
  }
  const ymR = R0 + pitch * turns + 0.004;
  const matCyl = new THREE.CylinderGeometry(ymR, ymR, len, 28).rotateZ(PI / 2);
  const ymGroup = group('yogaMat');
  ymGroup.add(mesh(matCyl, M.sageLinen, 'yogaMatRoll'));
  for (const bx of [-0.18, 0.18]) {
    ymGroup.add(mesh(new THREE.TorusGeometry(ymR + 0.0015, 0.0022, 8, 28).rotateY(PI / 2).translate(bx, 0, 0), M.oatPaint, 'yogaMatStrap', { bakeOccluder: false }));
  }
  ymGroup.position.set(3.22, WARDROBE.h + ymR + 0.0005, 3.68);
  ymGroup.rotation.y = -0.05;
  root.add(ymGroup);

  // 3. 左墙床边插座（x=0.002, y=0.30, z=1.66）垂落床前充电线
  const cord = group('bedsideCharger');
  cord.add(mesh(roundedBox(0.026, 0.038, 0.038, { r: 0.005, rs: 2 }).translate(0.015, 0.30, 1.66), M.creamLacquer, 'chargerAdapter'));
  const yf = 0.0022;
  const cPts = [
    V3(0.025, 0.28, 1.66), V3(0.032, 0.15, 1.66), V3(0.045, 0.03, 1.68),
    V3(0.12, yf, 1.72), V3(0.24, yf, 1.78), V3(0.35, yf, 1.71),
    V3(0.32, yf, 1.62), V3(0.21, yf, 1.59), V3(0.18, yf, 1.65),
  ];
  const cableMesh = mesh(tube(cPts, 0.0016, { tubular: 72, radial: 6 }), M.creamLacquer, 'chargerCable');
  cableMesh.userData.bakeOccluder = false;
  cord.add(cableMesh);
  root.add(cord);
}

export async function build(ctx) {
  const { M } = ctx;
  const root = group('clutter');

  // 藕粉色针织开衫材质
  const roseCol = sc(0.84, 0.67, 0.66);
  const knitMat = fabric(roseCol, [0.46, 0.31, 0.30], { roughness: 0.96, trans: 0.18 });
  const kTex = knitNormalTex(); kTex.repeat.set(6, 6);
  knitMat.normalMap = kTex; knitMat.normalScale = new THREE.Vector2(0.95, 0.95);
  knitMat.vertexColors = true;

  const ribMat = fabric(roseCol, [0.46, 0.31, 0.30], { roughness: 0.96, trans: 0.18 });
  const rTex = ribNormalTex(); rTex.repeat.set(6, 6);
  ribMat.normalMap = rTex; ribMat.normalScale = new THREE.Vector2(1.05, 1.05);
  ribMat.vertexColors = true;

  const chairCfg = ctx.chair || { cx: 3.38, cz: 0.96, yaw: PI - 0.28 };
  buildChairCardigan(root, chairCfg, knitMat, ribMat);
  buildFluffySlippers(root, ctx);
  buildWardrobeTote(root, ctx);
  buildFloorMagazinesAndCord(root, ctx);

  ctx.scene.add(root);
}
