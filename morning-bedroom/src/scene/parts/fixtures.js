// 女性卧室建筑陈设与核心静物：双层白纱+鼠尾草亚麻窗帘、奶油暖气片、床尾衣柜、拱形落地镜、圈绒地毯、花苞吊灯、床头柜小物、窗台花艺香薰、左墙装饰画。
import * as THREE from 'three';
import { ROOM, CURTAIN, RADIATOR, WARDROBE, NIGHTSTAND, FLOOR_MIRROR, RUG } from '../layout.js';
import { pbr, fabric, sc, woodMaps, lacquerNormal } from '../materials.js';
import { mirrorMaterial } from '../room.js';
import { RNG, clamp, lerp, smoothstep, fbm2, hash2, vnoise2 } from '../../core/rng.js';
import { makeCanvas, field, normalData, normalTex, dataTex, canvasTex, colorTex, packTex, avgColor } from '../../core/tex.js';
import { boxAt, roundedBox, gridPlane, tube, lathe, cyl, merge, surface, mesh, group } from '../../core/geo.js';

export const order = 3;
export const label = '陈设、镜柜、窗帘与窗台花艺';

const PI = Math.PI;
const D2R = PI / 180;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function add(parent, geo, mat, name, opts = {}) {
  const m = mesh(geo, mat, name);
  if (opts.gi !== undefined) m.userData.gi = opts.gi;
  if (opts.bakeOccluder !== undefined) m.userData.bakeOccluder = opts.bakeOccluder;
  parent.add(m);
  return m;
}

function cylX(r, x0, x1, segs = 16, r1 = r) {
  const g = new THREE.CylinderGeometry(r1, r, Math.abs(x1 - x0), segs, 1, false);
  g.rotateZ(-PI / 2);
  g.translate((x0 + x1) * 0.5, 0, 0);
  return g;
}

function cylZ(r, z0, z1, segs = 16, r1 = r) {
  const g = new THREE.CylinderGeometry(r1, r, Math.abs(z1 - z0), segs, 1, false);
  g.rotateX(PI / 2);
  g.translate(0, 0, (z0 + z1) * 0.5);
  return g;
}

function bandY(r, y0, y1, segs = 36) {
  return new THREE.CylinderGeometry(r, r, y1 - y0, segs, 1, true).translate(0, (y0 + y1) * 0.5, 0);
}

function hexX(r, x0, x1) { return cylX(r, x0, x1, 6); }
function hexY(r, y0, y1) { return cyl(r, y0, y1, 6); }

function swapUV(geo) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    uv.setXY(i, v, u);
  }
  uv.needsUpdate = true;
  return geo;
}

function softClamp(v, lo, hi) {
  if (v < lo) return lo + (v - lo) / (1 + Math.abs(v - lo) * 18);
  if (v > hi) return hi + (v - hi) / (1 + Math.abs(v - hi) * 18);
  return v;
}

function gridGeo(nu, nv, fn, opts = {}) {
  const { closedU = false, flip = false, colors = false } = opts;
  const nVerts = (nu + 1) * (nv + 1);
  const pos = new Float32Array(nVerts * 3);
  const uv = new Float32Array(nVerts * 2);
  const col = colors ? new Float32Array(nVerts * 3) : null;
  const pt = { x: 0, y: 0, z: 0, u: 0, v: 0, c: 1 };
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      pt.x = 0; pt.y = 0; pt.z = 0; pt.u = i / nu; pt.v = j / nv; pt.c = 1;
      fn(i, j, pt);
      const k = j * (nu + 1) + i;
      pos[k * 3] = pt.x; pos[k * 3 + 1] = pt.y; pos[k * 3 + 2] = pt.z;
      uv[k * 2] = pt.u; uv[k * 2 + 1] = pt.v;
      if (col) {
        if (Array.isArray(pt.c)) { col[k * 3] = pt.c[0]; col[k * 3 + 1] = pt.c[1]; col[k * 3 + 2] = pt.c[2]; }
        else { col[k * 3] = pt.c; col[k * 3 + 1] = pt.c; col[k * 3 + 2] = pt.c; }
      }
    }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1;
      if (flip) idx.push(a, c, b, a, d, c);
      else idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (closedU) {
    const n = g.attributes.normal;
    for (let j = 0; j <= nv; j++) {
      const a = j * (nu + 1), b = a + nu;
      const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l);
      n.setXYZ(b, x / l, y / l, z / l);
    }
  }
  return g;
}

function slotPlane(xs, zs, y, isHole) {
  const nx = xs.length - 1, nz = zs.length - 1;
  const pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      pos.push(xs[i], y, zs[j]);
      nor.push(0, 1, 0);
      uv.push(xs[i], zs[j]);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      if (isHole(i, j)) continue;
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1;
      idx.push(a, d, c, a, c, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function c2d(c) { return c.getContext('2d', { willReadFrequently: true }); }

function canvasMat(canvas, w, h, params = {}) {
  const tex = canvasTex(canvas, { srgb: true, wrap: false, repeat: [1 / w, 1 / h] });
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  return pbr({ map: tex, roughness: 0.78, ...params }, { bake: { albedo: avgColor(d) } });
}

function alphaTex(canvas, rgb, opts = {}) {
  const w = canvas.width, h = canvas.height;
  const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = rgb[0]; out[i * 4 + 1] = rgb[1]; out[i * 4 + 2] = rgb[2]; out[i * 4 + 3] = d[i * 4];
  }
  return dataTex(out, w, h, { srgb: true, ...opts });
}

function decalMat(tex, params = {}) {
  const m = pbr({
    map: tex, transparent: true, depthWrite: false, roughness: 1,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...params,
  });
  m.userData.bake = { ignore: true };
  return m;
}

function makeLib(M) {
  const lacN = lacquerNormal();
  const rep = (t, rx, ry, ox = 0, oy = 0) => {
    const c = t.clone();
    c.repeat.set(rx, ry); c.offset.set(ox, oy); c.needsUpdate = true;
    return c;
  };
  const wm = woodMaps([0.92, 0.85, 0.74], 0.14, 412, [1.2, 1.2]);
  const wood = (ou = 0, ov = 0, tint = [1, 1, 1]) => {
    const col = sc(tint[0], tint[1], tint[2]);
    return pbr({
      color: col, map: rep(wm.map, 1.2, 1.2, ou, ov), normalMap: rep(wm.normalMap, 1.2, 1.2, ou, ov),
      roughnessMap: rep(wm.roughnessMap, 1.2, 1.2, ou, ov), roughness: 0.9, normalScale: new THREE.Vector2(0.55, 0.55),
    }, { bake: { albedo: [wm.albedo[0] * col.r, wm.albedo[1] * col.g, wm.albedo[2] * col.b] } });
  };
  const pagesH = field(32, 256, (u, v, x, y) => hash2(y, 3, 7) * 0.65 + hash2(y >> 1, 5, 9) * 0.25 + hash2(x >> 2, y, 11) * 0.1);
  const pagesMap = colorTex(32, 256, (u, v, x, y) => {
    const k = 0.80 + 0.20 * pagesH[y * 32 + x];
    return [0.95 * k, 0.92 * k, 0.86 * k];
  }, { repeat: [5, 20] });
  const pagesN = normalTex(pagesH, 32, 256, 1.0, { repeat: [5, 20] });

  return {
    rep, lacN,
    oakV: wood(0.11, 0.07),
    oakH: wood(0.37, 0.56),
    oakS: wood(0.63, 0.31),
    boxWood: wood(0.22, 0.81, [0.95, 0.90, 0.83]),
    brass: M.brass,
    chrome: M.chrome,
    gold: M.goldGloss,
    voidMat: pbr([0.04, 0.04, 0.04], 1),
    radEnamel: pbr([0.96, 0.945, 0.915], 0.42, 0, { normalMap: rep(lacN, 6, 6), normalScale: new THREE.Vector2(0.25, 0.25) }),
    greyPlastic: pbr([0.62, 0.61, 0.60], 0.5),
    darkCore: pbr([0.22, 0.21, 0.20], 0.9),
    wax: M.candleWax,
    soot: pbr([0.04, 0.04, 0.04], 1),
    glass: M.glassClear,
    glassPink: M.glassPink,
    water: pbr([0.75, 0.84, 0.85], 0.05, 0, { transparent: true, opacity: 0.28, depthWrite: false, bake: { ignore: true } }),
    pages: pbr({ map: pagesMap, normalMap: pagesN, roughness: 0.88, normalScale: new THREE.Vector2(0.45, 0.45) }, { bake: { albedo: [0.76, 0.72, 0.63] } }),
  };
}

// ================================================================== 双层窗帘（外层鼠尾草亚麻 + 内层幻影白纱）
function curtainPanel(o) {
  const { x0t, x1t, x0h, x1h, zc, yTop, yHem, loops, seed, mirror, gatherRatio = 0.40 } = o;
  const rng = new RNG(seed);
  const H = yTop - yHem, Wt = x1t - x0t, Wh = x1h - x0h;
  const L = Wt / gatherRatio, e0 = 0.022, e1 = 0.028;
  const raw = [];
  for (let k = 0; k < loops; k++) raw.push(rng.range(0.65, 1.45));
  const ks = (L - e0 - e1) / raw.reduce((a, b) => a + b, 0);
  const ringS = [e0];
  for (const r of raw) ringS.push(ringS[ringS.length - 1] + r * ks);
  const nR = ringS.length;

  const warp = (t, be) => t + (be / (2 * PI)) * Math.sin(2 * PI * t);
  const phase = (s, be) => {
    if (s <= ringS[0]) return -PI / 2 + (2 * PI * (1 + be) * (s - ringS[0])) / (ringS[1] - ringS[0]);
    if (s >= ringS[nR - 1]) return 2 * PI * (nR - 1) - PI / 2 + (2 * PI * (1 + be) * (s - ringS[nR - 1])) / (ringS[nR - 1] - ringS[nR - 2]);
    let k = 0; while (s > ringS[k + 1]) k++;
    return 2 * PI * k - PI / 2 + 2 * PI * warp((s - ringS[k]) / (ringS[k + 1] - ringS[k]), be);
  };

  const m2 = Math.max(2, Math.round(loops * 0.55)), k2 = [0], psi = rng.range(0, 2 * PI);
  {
    const r2 = []; for (let k = 0; k < 2 * m2; k++) r2.push(rng.range(0.6, 1.5));
    const s2 = r2.reduce((a, b) => a + b, 0); let acc = 0;
    for (const r of r2) { acc += (r / s2) * L; k2.push(acc); }
  }
  const phase2 = (s) => { let k = 0; while (k < k2.length - 2 && s > k2[k + 1]) k++; return (k + (s - k2[k]) / (k2[k + 1] - k2[k])) * PI + psi; };

  const nS = Math.ceil(L / 0.006), SUB = 2, Mn = nS * SUB, ds = L / Mn, NW = nS + 1;
  const dl = [], tape = 0.07, hem = 0.09;
  const range = (a, b, step) => { const n = Math.max(1, Math.round((b - a) / step)); for (let k = 0; k < n; k++) dl.push(a + ((b - a) * k) / n); };
  range(0, tape, 0.024); range(tape, 0.45, 0.032); range(0.45, H - hem, 0.036); range(H - hem, H, 0.025); dl.push(H);
  const nv = dl.length - 1;

  const PX = new Float32Array(NW * (nv + 1)), PZ = new Float32Array(NW * (nv + 1));
  const th0 = new Float32Array(Mn), tcap = new Float32Array(Mn), xs = new Float32Array(NW), zs = new Float32Array(NW);
  const a0 = 76 * D2R, capPinch = 82 * D2R, capBelly = 96 * D2R, zlo = -0.048, zhi = 0.062;
  const off = Array.from({ length: 10 }, () => rng.range(0, 60));
  const ringIdx = ringS.map((s) => Math.round((s / L) * nS));
  let c0 = 0;

  for (let j = 0; j <= nv; j++) {
    const d = dl[j], v = d / H;
    const drift = 1.0 * smoothstep(0.06, 1.5, d) + 0.35 * smoothstep(1.4, H, d);
    const kS = lerp(1.45, 1.15, smoothstep(0.1, H, d));
    const wand = 0.20 * smoothstep(0.12, 1.3, d), amod = 0.30;
    const w1 = 1, w2 = 0.32 * smoothstep(0.04, 1.1, d);
    const be = lerp(0.3, 0.1, smoothstep(0.05, 1.2, d)), pinch = 1 - smoothstep(0.04, 0.75, d);
    for (let m = 0; m < Mn; m++) {
      const s = (m + 0.5) * ds;
      const ph = phase(s, be) + drift * (fbm2(s * 8 + off[0], d * 0.5 + off[1], { oct: 2, seed }) - 0.5) * 2.5;
      const k = kS * (0.7 + 0.8 * vnoise2(s * 14 + off[2], d * 0.6 + off[3], seed + 3));
      const Ss = Math.tanh(k * Math.cos(ph)) / Math.tanh(k);
      const tl = (ph + PI / 2) / (2 * PI), tf = tl - Math.floor(tl), u = PI * tf, su = Math.sin(u);
      const Sp = Math.cos(u) * (0.72 + 1.65 * su * su) * 0.9;
      const S = Ss + (Sp - Ss) * pinch;
      const S2 = Math.cos(phase2(s) + 0.55 * drift * (fbm2(s * 3.1 + off[8], d * 0.45 + off[9], { oct: 2, seed: seed + 13 }) - 0.5) * 2.5);
      const A = 1 + amod * (fbm2(s * 10 + off[4], d * 0.5 + off[5], { oct: 2, seed: seed + 5 }) - 0.5) * 2.4;
      th0[m] = A * a0 * (w1 * S + w2 * S2) + wand * (fbm2(s * 3 + off[6], d * 0.6 + off[7], { oct: 2, seed: seed + 9 }) - 0.5) * 2.4;
      tcap[m] = lerp(capPinch, capBelly, smoothstep(0.02, 0.15, Math.min(tf, 1 - tf)));
    }
    const f = Math.pow(v, 1.35), W = lerp(Wt, Wh, f);
    let lo = 0.2, hi = 14;
    for (let it = 0; it < 18; it++) {
      const mid = (lo + hi) * 0.5; let w = 0;
      for (let m = 0; m < Mn; m++) w += Math.cos(tcap[m] * Math.tanh((mid * th0[m]) / tcap[m]));
      if (w * ds > W) lo = mid; else hi = mid;
    }
    const mul = (lo + hi) * 0.5;
    let x = 0, z = 0; xs[0] = 0; zs[0] = 0;
    for (let m = 0; m < Mn; m++) {
      const t = tcap[m] * Math.tanh((mul * th0[m]) / tcap[m]);
      x += Math.cos(t) * ds; z += Math.sin(t) * ds;
      if ((m + 1) % SUB === 0) { const i = (m + 1) / SUB; xs[i] = x; zs[i] = z; }
    }
    let sx = 0, sz = 0, sxx = 0, sxz = 0;
    for (let i = 0; i < NW; i++) { sx += xs[i]; sz += zs[i]; sxx += xs[i] * xs[i]; sxz += xs[i] * zs[i]; }
    const slope = (NW * sxz - sx * sz) / (NW * sxx - sx * sx || 1), icpt = (sz - slope * sx) / NW;
    if (j === 0) { for (const i of ringIdx) c0 += zs[i] - (icpt + slope * xs[i]); c0 *= 0.5 / nR; }
    const latN = 0.004 * (fbm2(d * 1.2 + off[8], 7.7, { oct: 2, seed }) - 0.5) * 2 * smoothstep(0.1, 0.8, d);
    const X0 = lerp(x0t, x0h, f) + latN, X1 = lerp(x1t, x1h, f) + latN;
    const bow = 0.003 * Math.sin(PI * Math.min(1, v * 1.1));
    for (let i = 0; i < NW; i++) {
      const zz = softClamp(zs[i] - (icpt + slope * xs[i]) - c0, zlo, zhi) + bow;
      PX[j * NW + i] = mirror ? X1 - xs[i] : X0 + xs[i];
      PZ[j * NW + i] = zc + zz;
    }
  }
  const yTopEdge = (s) => yTop - 0.0035 * (0.5 + 0.5 * Math.sin(phase(s, 0.6)));
  const hemY = (s) => yHem + 0.004 * (fbm2(s * 5 + off[9], 3.1, { oct: 2, seed }) - 0.5) * 2;
  const geo = gridGeo(nS, nv, (i, j, p) => {
    const s = (i / nS) * L, d = dl[j], k = j * NW + i;
    p.x = PX[k]; p.z = PZ[k]; p.y = lerp(yTopEdge(s), hemY(s), d / H);
    p.u = s * 3.0; p.v = p.y * 3.0;
    p.c = (1 - 0.06 * fbm2(s * 3 + off[3], d * 1.6 + off[5], { oct: 3, seed: seed + 21 })) * (0.975 + 0.05 * vnoise2(s * 42 + off[2], d * 0.35 + off[6], seed + 41));
  }, { flip: !mirror, colors: true });
  return { geo, rings: ringIdx.map((i) => ({ x: PX[i], z: PZ[i] })) };
}

function ringGeo(rng, rodR, dz) {
  const R = 0.0155, tb = 0.0016, cy = rodR - (R - tb);
  const gm = merge([
    new THREE.TorusGeometry(R, tb, 8, 24).rotateY(PI / 2).translate(0, cy, 0),
    new THREE.TorusGeometry(0.0032, 0.0008, 5, 10).translate(0, cy - R - 0.0024, 0),
    roundedBox(0.007, 0.011, 0.003, { r: 0.0008, rs: 1 }).translate(0, -0.029, 0),
  ]);
  gm.rotateY(rng.range(-0.2, 0.2)).rotateZ(rng.range(-0.08, 0.08));
  gm.rotateX(-Math.asin(clamp(dz / 0.03, -0.5, 0.5)));
  return gm;
}

function buildCurtains(ctx, lib) {
  const { M } = ctx;
  const g = group('curtains');
  const rodY = CURTAIN.yTop, zOuter = CURTAIN.z + 0.03, zSheer = CURTAIN.z - 0.022;
  const rodR = 0.009, yTop = rodY - 0.028;

  // 外层鼠尾草绿亚麻帘（错开 x=0.25 花架）
  const outerMat = M.curtainOuter;
  outerMat.vertexColors = true;
  outerMat.needsUpdate = true;

  // 内层透光白纱帘（thru: 0.72 让清晨天光温柔透入）
  const sheerMat = M.curtainSheer;
  sheerMat.vertexColors = true;
  sheerMat.needsUpdate = true;

  const rg = new RNG(991), ringGeos = [];
  const outerSpecs = [
    { x0t: 0.44, x1t: 0.74, x0h: 0.41, x1h: 0.76, loops: 5, seed: 4101, mirror: false, gatherRatio: 0.36 },
    { x0t: 2.26, x1t: 2.62, x0h: 2.24, x1h: 2.65, loops: 6, seed: 7323, mirror: true, gatherRatio: 0.36 },
  ];
  outerSpecs.forEach((p, k) => {
    const { geo, rings } = curtainPanel({ ...p, zc: zOuter, yTop, yHem: CURTAIN.yBot });
    add(g, geo, outerMat, k ? 'curtainOuterR' : 'curtainOuterL');
    for (const r of rings) ringGeos.push(ringGeo(rg, rodR, r.z - zOuter).translate(r.x, rodY, zOuter));
  });

  // 中间两片飘逸白纱帘，微透室外晨光
  const sheerSpecs = [
    { x0t: 0.68, x1t: 1.50, x0h: 0.65, x1h: 1.52, loops: 8, seed: 5119, mirror: false, gatherRatio: 0.52 },
    { x0t: 1.48, x1t: 2.34, x0h: 1.46, x1h: 2.37, loops: 8, seed: 6221, mirror: true, gatherRatio: 0.52 },
  ];
  sheerSpecs.forEach((p, k) => {
    const { geo, rings } = curtainPanel({ ...p, zc: zSheer, yTop: yTop - 0.005, yHem: CURTAIN.yBot + 0.025 });
    const m = add(g, geo, sheerMat, k ? 'curtainSheerR' : 'curtainSheerL', { bakeOccluder: false });
    m.renderOrder = 3;
    for (const r of rings) ringGeos.push(ringGeo(rg, rodR * 0.85, r.z - zSheer).translate(r.x, rodY - 0.01, zSheer));
  });
  add(g, merge(ringGeos), lib.brass, 'curtainRings', { bakeOccluder: false });

  // 双杆黄铜窗帘杆（主杆 + 内侧纱帘轨道）
  const finial = () => lathe([[0, 0], [0.009, 0], [0.011, 0.002], [0.014, 0.014], [0.012, 0.025], [0.005, 0.030], [0, 0.031]], 20);
  const rodParts = [
    cylX(rodR, 0.40, 2.68, 20).translate(0, rodY, zOuter),
    cylX(rodR * 0.72, 0.46, 2.62, 16).translate(0, rodY - 0.01, zSheer),
    finial().rotateZ(PI / 2).translate(0.40, rodY, zOuter),
    finial().rotateZ(-PI / 2).translate(2.68, rodY, zOuter),
  ];
  for (const bx of [0.46, 1.50, 2.60]) {
    rodParts.push(
      cylZ(0.02, 0, 0.005, 24).translate(bx, rodY, 0),
      cylZ(0.006, 0.005, zOuter, 12).translate(bx, rodY, 0),
      cylX(0.0125, bx - 0.01, bx + 0.01, 20).translate(0, rodY, zOuter),
      cylX(0.010, bx - 0.008, bx + 0.008, 16).translate(0, rodY - 0.01, zSheer),
    );
  }
  add(g, merge(rodParts), lib.brass, 'curtainRodBrass');
  return g;
}

// ================================================================== 奶油暖气片
function paintThermoRing() {
  const W = 512, H = 48, c = makeCanvas(W, H), x = c2d(c);
  x.fillStyle = '#edeae4'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#3d3f42'; x.textAlign = 'center'; x.textBaseline = 'middle';
  ['*', '1', '2', '3', '4', '5'].forEach((m, k) => {
    const u = (((0.85 + (k - 3) * 0.14) % 1) + 1) % 1;
    x.font = '700 26px Arial, sans-serif';
    x.fillText(m, u * W, H * 0.54);
  });
  return c;
}

function buildRadiator(ctx, lib) {
  const g = group('radiator');
  const { x0, x1, y0, y1, z0, z1 } = RADIATOR;
  const px0 = x0 + 0.009, pw = x1 - x0 - 0.018, ph = y1 - y0 - 0.009;
  const pitch = 1 / 28, nCh = Math.floor((pw - 0.012) / pitch), mrg = (pw - nCh * pitch) * 0.5;
  const zb = z1 - 0.013, bulge = 0.009;
  const xs = [0, 0.003];
  for (let k = 0; k < nCh; k++) for (const f of [0, 0.12, 0.25, 0.5, 0.75, 0.88]) xs.push(mrg + (k + f) * pitch);
  xs.push(mrg + nCh * pitch, pw - 0.003, pw);
  const ys = [0, 0.005, 0.025, 0.045, ph * 0.28, ph * 0.5, ph * 0.72, ph - 0.045, ph - 0.025, ph - 0.005, ph];

  const hgt = (xl, yl) => {
    const ex = Math.min(xl, pw - xl), ey = Math.min(yl, ph - yl);
    const F = smoothstep(0.002, 0.013, ex) * smoothstep(0.002, 0.016, ey);
    const q = (xl - mrg) / pitch, dxg = Math.abs(q - Math.round(q)) * pitch;
    const gv = (1 - smoothstep(0.001, 0.006, dxg)) * smoothstep(0.03, 0.05, ey);
    return bulge * F * (1 - 0.86 * gv);
  };
  const nu = xs.length - 1, nv = ys.length - 1;
  const front = gridGeo(nu, nv, (i, j, p) => {
    p.x = px0 + xs[i]; p.y = y0 + ys[j];
    p.z = (i === 0 || i === nu || j === 0 || j === nv) ? zb - 0.012 : zb + hgt(xs[i], ys[j]);
    p.u = p.x; p.v = p.y;
  });
  add(g, front, lib.radEnamel, 'radFront');

  const capH = y1 - y0 - 0.006, capD = z1 - z0 - 0.012;
  const cs = [
    boxAt(x0, y0 + 0.006, z0 + 0.012, 0.01, capH, capD, { r: 0.0022, rs: 2, maxEdge: 0.05 }),
    boxAt(x1 - 0.01, y0 + 0.006, z0 + 0.012, 0.01, capH, capD, { r: 0.0022, rs: 2, maxEdge: 0.05 }),
    boxAt(x0 + 0.01, y1 - 0.010, z1 - 0.004, x1 - x0 - 0.02, 0.010, 0.004, { r: 0.0012, rs: 2 }),
    boxAt(x0 + 0.01, y1 - 0.010, z0 + 0.012, x1 - x0 - 0.02, 0.010, 0.003, { r: 0.0012, rs: 2 }),
  ];
  const gx0 = x0 + 0.01, gx1 = x1 - 0.01, gz0 = z0 + 0.012, gz1 = z1 - 0.001, gy = y1 - 0.0016;
  const slotP = 0.012, slotW = 0.006, nSl = Math.floor((gx1 - gx0 - 0.02) / slotP), sx0 = (gx0 + gx1) * 0.5 - (nSl * slotP) * 0.5;
  const gxs = [gx0];
  for (let k = 0; k < nSl; k++) { const c = sx0 + (k + 0.5) * slotP; gxs.push(c - slotW * 0.5, c + slotW * 0.5); }
  gxs.push(gx1);
  const gzs = [gz0, gz0 + 0.008, gz0 + 0.04, gz0 + 0.052, gz1 - 0.016, gz1];
  add(g, slotPlane(gxs, gzs, gy, (i, j) => (i & 1) === 1 && (j === 1 || j === 3)), lib.radEnamel, 'radGrille');
  for (const bx of [x0 + 0.17, x1 - 0.17]) {
    cs.push(boxAt(bx - 0.013, y0 - 0.016, 0.0005, 0.026, 0.06, z0 + 0.016, { r: 0.002, rs: 1 }));
  }
  add(g, merge(cs), lib.radEnamel, 'radCasing');
  add(g, boxAt(x0 + 0.011, y0 + 0.012, z0 + 0.012, x1 - x0 - 0.022, y1 - y0 - 0.034, z1 - z0 - 0.028, { r: 0.001, rs: 1 }), lib.darkCore, 'radCore');

  // 温控阀组
  const yv = y0 + 0.05, zv = z0 + 0.05, lx = x0 - 0.036, rx = x1 + 0.034;
  const valves = [
    hexX(0.0135, x0 - 0.018, x0 + 0.001).translate(0, yv, zv),
    cylX(0.0095, x0 - 0.05, x0 - 0.018, 16).translate(0, yv, zv),
    cyl(0.0095, yv - 0.03, yv, 16).translate(lx, 0, zv),
    hexX(0.0135, x1 - 0.001, x1 + 0.018).translate(0, yv, zv),
    cylX(0.0095, x1 + 0.018, x1 + 0.047, 16).translate(0, yv, zv),
    cyl(0.0095, yv - 0.03, yv, 16).translate(rx, 0, zv),
  ];
  add(g, merge(valves), lib.brass, 'radValves');
  add(g, merge([
    cyl(0.0075, 0, yv - 0.03, 14).translate(lx, 0, zv),
    cyl(0.0075, 0, yv - 0.03, 14).translate(rx, 0, zv),
  ]), lib.radEnamel, 'radPipes');
  add(g, lathe([[0.016, 0], [0.023, 0.014], [0.022, 0.052], [0.015, 0.068], [0, 0.072]], 28).rotateZ(PI / 2).translate(x0 - 0.056, yv, zv), lib.radEnamel, 'radThermostat');
  add(g, bandY(0.0232, -0.005, 0.005, 32).rotateZ(PI / 2).translate(x0 - 0.072, yv, zv), canvasMat(paintThermoRing(), 1, 1, { roughness: 0.4 }), 'radThermoScale', { bakeOccluder: false });
  return g;
}

// ================================================================== 床尾双门奶油橡木衣柜（门面向 -Z）
function paintWardrobeTag() {
  const W = 240, H = 96, c = makeCanvas(W, H), x = c2d(c);
  x.fillStyle = '#f2ece0'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#c5baa6'; x.lineWidth = 3; x.strokeRect(8, 8, W - 16, H - 16);
  x.fillStyle = '#5a5045'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'italic 34px Georgia, serif'; x.fillText('linens & knits', W * 0.5, H * 0.52);
  return c;
}

function buildWardrobe(ctx, lib) {
  const { M } = ctx;
  const g = group('wardrobe');
  const { x0, x1, z0, z1, h } = WARDROBE, zb = z1, zf = z0, t = 0.02, dep = zb - zf;
  const P = { r: 0.002, rs: 2, maxEdge: 0.055 };

  // 橡木柜身侧板、顶板、底脚
  add(g, merge([
    swapUV(boxAt(x0, 0, zf, t, h, dep, P)),
    swapUV(boxAt(x1 - t, 0, zf, t, h, dep, P)),
  ]), lib.oakV, 'wardrobeSides');

  add(g, merge([
    boxAt(x0 + t, h - t, zf, x1 - x0 - 2 * t, t, dep, P),
    boxAt(x0 + t, 0.08, zf, x1 - x0 - 2 * t, t, dep, P),
    boxAt(x0 + t, 0, zf + 0.045, x1 - x0 - 2 * t, 0.08, dep - 0.065, P),
    boxAt(x0 + t, t, zb - 0.015, x1 - x0 - 2 * t, h - 2 * t, 0.015, { r: 0.001, maxEdge: 0.1 }),
  ]), lib.oakH, 'wardrobeBoards');

  // 柔白奶油烤漆嵌入式门板（门面朝 -Z，面向房间）
  const ox0 = x0 + t, ow = x1 - x0 - 2 * t, oy0 = 0.10, oh = h - t - oy0, gap = 0.003;
  const dw = (ow - 3 * gap) * 0.5, dh = oh - 2 * gap, dt = 0.018;
  const doorFaceMat = M.creamLacquer;
  const buildFrenchDoor = () => {
    const fg = [roundedBox(dw, dh, dt, { r: 0.002, rs: 2, maxEdge: 0.05 })];
    // 优雅极简法式外框压线
    const rim = 0.048, bD = 0.004;
    fg.push(
      boxAt(-dw * 0.5, dh * 0.5 - rim, -dt * 0.5 - bD, dw, rim, bD, { r: 0.001, rs: 1 }),
      boxAt(-dw * 0.5, -dh * 0.5, -dt * 0.5 - bD, dw, rim, bD, { r: 0.001, rs: 1 }),
      boxAt(-dw * 0.5, -dh * 0.5 + rim, -dt * 0.5 - bD, rim, dh - 2 * rim, bD, { r: 0.001, rs: 1 }),
      boxAt(dw * 0.5 - rim, -dh * 0.5 + rim, -dt * 0.5 - bD, rim, dh - 2 * rim, bD, { r: 0.001, rs: 1 }),
    );
    return merge(fg);
  };
  add(g, buildFrenchDoor().translate(ox0 + gap + dw * 0.5, oy0 + gap + dh * 0.5, zf + dt * 0.5 + 0.002), doorFaceMat, 'wardrobeDoorL');
  add(g, buildFrenchDoor().rotateZ(-0.0005).translate(ox0 + 2 * gap + dw * 1.5, oy0 + gap + dh * 0.5 - 0.001, zf + dt * 0.5 + 0.003), doorFaceMat, 'wardrobeDoorR');
  add(g, gridPlane(ow, oh, 0.5).rotateY(PI).translate(ox0 + ow * 0.5, oy0 + oh * 0.5, zf + 0.025), lib.voidMat, 'wardrobeVoid');

  // 细长拉丝黄铜门把手（朝 -Z 面向房间）
  const hs = [], cxm = ox0 + ow * 0.5, hy = 1.06, hl = 0.18;
  for (const sgn of [-1, 1]) {
    const hx = cxm + sgn * 0.055;
    hs.push(roundedBox(0.009, hl, 0.008, { r: 0.003, rs: 2 }).translate(hx, hy, zf - 0.024));
    for (const dy of [-0.06, 0.06]) {
      hs.push(cylZ(0.004, zf - 0.022, zf + 0.001, 12).translate(hx, hy + dy, 0));
      hs.push(cylZ(0.007, zf - 0.002, zf + 0.001, 14).translate(hx, hy + dy, 0));
    }
  }
  add(g, merge(hs), lib.brass, 'wardrobeHandles');

  // 柜顶（y = h）收纳盒 + 牛皮纸标签
  const bx = group('wardrobeStorageBox');
  const bw = 0.42, bh = 0.175, bd = 0.30;
  add(bx, merge([
    roundedBox(bw, bh, bd, { r: 0.0035, rs: 2, maxEdge: 0.06 }).translate(0, bh * 0.5, 0),
    roundedBox(bw + 0.012, 0.024, bd + 0.012, { r: 0.004, rs: 2, maxEdge: 0.06 }).translate(0, bh + 0.008, 0),
  ]), M.oatmealLinen, 'wardrobeBoxBody');
  const fw = 0.076, fh = 0.036, fy = bh * 0.42, fz = -bd * 0.5;
  add(bx, merge([
    boxAt(-fw * 0.5, fy - fh * 0.5, fz - 0.002, fw, 0.0035, 0.002, { r: 0.0005 }),
    boxAt(-fw * 0.5, fy + fh * 0.5 - 0.0035, fz - 0.002, fw, 0.0035, 0.002, { r: 0.0005 }),
    boxAt(-fw * 0.5, fy - fh * 0.5, fz - 0.002, 0.0035, fh, 0.002, { r: 0.0005 }),
    boxAt(fw * 0.5 - 0.0035, fy - fh * 0.5, fz - 0.002, 0.0035, fh, 0.002, { r: 0.0005 }),
  ]), lib.brass, 'wardrobeBoxTagFrame', { bakeOccluder: false });
  add(bx, gridPlane(fw - 0.006, fh - 0.006, 0.03).rotateY(PI).translate(0, fy, fz - 0.0012), canvasMat(paintWardrobeTag(), fw - 0.006, fh - 0.006), 'wardrobeBoxLabel', { bakeOccluder: false });
  bx.position.set(x0 + 0.42, h + 0.0004, zf + 0.25);
  bx.rotation.y = 0.12;
  g.add(bx);

  ctx.colliders.push({ min: [x0, 0, zf], max: [x1, h, zb] });
  return g;
}

// ================================================================== 右墙拱形实木落地全身镜（mirrorMaterial 盒投影实时银镜）
function buildFloorMirror(ctx, lib) {
  const g = group('floorMirror');
  const { xWall, zMid, w, h, lean } = FLOOR_MIRROR;
  const rArch = w * 0.5, strH = h - rArch, rimW = 0.028, dep = 0.026;
  const tilt = Math.atan2(lean, h);

  // 局部坐标系构建：立在 y=0 之上，镜面朝向 -X（即局部法线朝 +Z，再绕 Y 旋转 -PI/2 并绕 Z 倾斜）
  const local = group('mirrorRig');

  // 拱形外框（带U型边框条：左立柱、右立柱、底框、顶部半圆拱）
  const rimPts = [];
  const seg = 32;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * PI;
    rimPts.push(V3(-Math.cos(a) * (rArch - rimW * 0.5), strH + Math.sin(a) * (rArch - rimW * 0.5), 0));
  }
  const archGeo = tube(rimPts, rimW * 0.52, { tubular: seg, radial: 10, cap: true }).scale(1, 1, dep / rimW);
  const frameGeos = [
    boxAt(-rArch, 0, -dep * 0.5, rimW, strH, dep, { r: 0.004, rs: 2 }),
    boxAt(rArch - rimW, 0, -dep * 0.5, rimW, strH, dep, { r: 0.004, rs: 2 }),
    boxAt(-rArch, 0, -dep * 0.5, w, rimW, dep, { r: 0.004, rs: 2 }),
    archGeo,
  ];
  add(local, merge(frameGeos), lib.oakV, 'mirrorOakFrame');

  // 拱形背板（挡住后墙透光）
  const shape = new THREE.Shape();
  shape.moveTo(-rArch + 0.008, 0.008);
  shape.lineTo(rArch - 0.008, 0.008);
  shape.lineTo(rArch - 0.008, strH);
  shape.absarc(0, strH, rArch - 0.008, 0, PI, false);
  shape.closePath();
  const backGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false, curveSegments: 32 }).translate(0, 0, -dep * 0.4);
  add(local, backGeo, lib.oakH, 'mirrorBacking');

  // 拱形玻璃银镜面板（面向局部 +Z）
  const glassShape = new THREE.Shape();
  const rgGlass = rArch - rimW + 0.002;
  glassShape.moveTo(-rgGlass, rimW - 0.002);
  glassShape.lineTo(rgGlass, rimW - 0.002);
  glassShape.lineTo(rgGlass, strH);
  glassShape.absarc(0, strH, rgGlass, 0, PI, false);
  glassShape.closePath();
  const glassGeo = new THREE.ShapeGeometry(glassShape, 32).translate(0, 0, 0.002);
  const mPane = add(local, glassGeo, mirrorMaterial(ctx, [0.955, 0.960, 0.950]), 'floorMirrorPane', {
    gi: false,
    bakeOccluder: false,
  });
  mPane.renderOrder = 2;

  // 旋转顺序 YXZ：先绕 X 轴后仰 (-tilt) 使顶部贴靠墙面，再绕 Y 轴朝向房内 (-X)
  local.rotation.order = 'YXZ';
  local.rotation.x = -tilt;
  local.rotation.y = -PI / 2 - 0.06;
  local.position.set(xWall - lean - 0.025, 0.002, zMid);
  g.add(local);

  ctx.colliders.push({ min: [xWall - lean - 0.12, 0, zMid - rArch], max: [xWall, h, zMid + rArch] });
  return g;
}

// ================================================================== 圈绒奶油莫兰迪地毯
function buildRug(ctx) {
  const g = group('rug');
  const { x0, x1, z0, z1, h } = RUG, th = h, rr = 0.012;
  const edge = [0, 0.004, 0.009, 0.016, 0.03];
  const axis = (a, b) => {
    const out = edge.map((e) => a + e), lo = a + edge[edge.length - 1], hi = b - edge[edge.length - 1], n = Math.ceil((hi - lo) / 0.045);
    for (let k = 1; k < n; k++) out.push(lo + ((hi - lo) * k) / n);
    for (let k = edge.length - 1; k >= 0; k--) out.push(b - edge[k]);
    return out;
  };
  const xs = axis(x0, x1), zs = axis(z0, z1), nx = xs.length - 1, nz = zs.length - 1;

  // 柔和微质感奶油+淡几何圈绒肌理贴图
  const N = 512, Hf = new Float32Array(N * N), col = new Uint8Array(N * N * 4);
  const rows = 64, cols = 36, base = [0.942, 0.908, 0.855];
  for (let y = 0; y < N; y++) {
    const v = y / N, r = Math.floor(v * rows), fy = v * rows - r, offr = hash2(r, 11, 5);
    for (let x = 0; x < N; x++) {
      const uu = (x / N) * cols + offr, c = Math.floor(uu), fx = uu - c, cm = c % cols;
      const h1 = hash2(cm, r, 21), h2 = hash2(cm, r, 37);
      const ex = (fx - 0.5) * 2, ey = (fy - 0.5) * 2;
      const b = Math.sqrt(Math.max(0, 1 - ex * ex * 0.92) * Math.max(0, 1 - ey * ey * 0.88)) * (0.65 + 0.35 * h1);
      const hgt = b + (hash2(x, y, 3) - 0.5) * 0.06;
      const i = y * N + x; Hf[i] = hgt;
      // 极淡莫兰迪菱格暗纹（微差明度塑造精致纺织工艺）
      const dg = Math.abs(Math.sin(v * PI * 4) + Math.sin((x / N) * PI * 4)) < 0.14 ? 0.94 : 1.0;
      const k = (0.76 + 0.24 * hgt + (h2 - 0.5) * 0.05) * dg;
      col[i * 4] = clamp(base[0] * k) * 255;
      col[i * 4 + 1] = clamp(base[1] * k * 0.99) * 255;
      col[i * 4 + 2] = clamp(base[2] * k * 0.97) * 255;
      col[i * 4 + 3] = 255;
    }
  }
  const rp = [2.2, 2.2];
  const rugMat = pbr({
    map: dataTex(col, N, N, { srgb: true, repeat: rp }),
    normalMap: dataTex(normalData(Hf, N, N, 2.8), N, N, { repeat: rp }),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.96, vertexColors: true,
    sheen: 0.45, sheenRoughness: 0.85, sheenColor: sc(0.95, 0.92, 0.86),
  }, { phys: true, bake: { albedo: base.map((c) => Math.pow(c, 2.2) * 0.86) } });

  const P = (x, z, p, up) => {
    const e = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    const prof = e >= rr ? 1 : Math.sqrt(1 - (1 - e / rr) ** 2);
    const inner = smoothstep(0.02, 0.2, e);
    const lift = 0.004 * Math.exp(-(((x - x0) ** 2 + (z - z0) ** 2) / (0.09 * 0.09)));
    p.x = x + 0.004 * (fbm2(z * 1.1 + 3.3, x * 0.25, { oct: 2, seed: 61 }) - 0.5) * 2;
    p.z = z + 0.004 * (fbm2(x * 1.1 + 8.1, z * 0.25, { oct: 2, seed: 67 }) - 0.5) * 2;
    p.y = 0.0005 + th * prof * (0.94 + 0.12 * fbm2(x * 6, z * 6, { oct: 2, seed: 71 })) + inner * 0.0014 * (fbm2(x * 2.2, z * 2.2, { oct: 2, seed: 73 }) - 0.4) + lift + up;
    p.u = p.x; p.v = p.z;
    p.c = (0.93 + 0.07 * fbm2(x * 1.6 + 1.7, z * 1.6, { oct: 3, seed: 79 })) * (0.94 + 0.06 * smoothstep(0, 0.03, e));
  };
  add(g, gridGeo(nx, nz, (i, j, p) => P(xs[i], zs[j], p, 0), { flip: true, colors: true }), rugMat, 'rug', { bakeOccluder: false });

  // 燕麦包边织带
  const tape = ctx.M.oatmealLinen;
  const up = 0.0005, strips = [];
  strips.push(gridGeo(3, nz, (i, j, p) => P(xs[i], zs[j], p, up), { flip: true }), gridGeo(3, nz, (i, j, p) => P(xs[nx - 3 + i], zs[j], p, up), { flip: true }));
  strips.push(gridGeo(nx, 3, (i, j, p) => P(xs[i], zs[j], p, up), { flip: true }), gridGeo(nx, 3, (i, j, p) => P(xs[i], zs[nz - 3 + j], p, up), { flip: true }));
  add(g, merge(strips), tape, 'rugBinding', { bakeOccluder: false });
  return g;
}

// ================================================================== 花苞百褶布艺飞碟吊灯（熄灭状态）
function buildCeilingLight(ctx, lib) {
  const { M } = ctx;
  const g = group('ceilingLight');
  const cx = 2.45, cz = 2.05, cy = 2.12;
  const R = 0.24, H = 0.13, pleats = 36, nu = pleats * 4, nv = 24;

  // 百褶弧形布艺飞碟灯罩
  const shadeGeo = gridGeo(nu, nv, (i, j, p) => {
    const a = (i / nu) * TAU_C(), t = j / nv;
    const pleat = Math.sin(pleats * a) * 0.007 * Math.sin(t * PI * 0.85 + 0.15);
    const r = lerp(0.055, R, Math.sin(t * PI * 0.56)) + pleat;
    const y = cy + H * 0.5 - Math.pow(t, 1.35) * H;
    p.x = cx + r * Math.cos(a);
    p.z = cz + r * Math.sin(a);
    p.y = y;
    p.u = (i / nu) * 4;
    p.v = t;
  }, { closedU: true });
  function TAU_C() { return 2 * PI; }
  add(g, shadeGeo, M.lampShade, 'pendantPleatedShade');

  const hw = [
    // 拉丝黄铜吸顶盘与吊线固定环
    lathe([[0, 2.47], [0.015, 2.47], [0.048, 2.482], [0.052, 2.5]], 24).translate(cx, 0, cz),
    cyl(0.0024, cy + H * 0.45, 2.475, 10).translate(cx, 0, cz),
    lathe([[0, cy + H * 0.3], [0.016, cy + H * 0.3], [0.022, cy + H * 0.52], [0.012, cy + H * 0.58], [0, cy + H * 0.58]], 20).translate(cx, 0, cz),
  ];
  add(g, merge(hw), lib.brass, 'pendantHardware', { bakeOccluder: false });
  add(g, new THREE.SphereGeometry(0.042, 20, 14).scale(1, 0.72, 1).translate(cx, cy - 0.032, cz), pbr([0.96, 0.94, 0.90], 0.35), 'pendantDiffuserBulb');
  return g;
}

// ================================================================== 床头柜 + 女性床头好物
function paintAlarmDigitsTex(w, h) {
  const c = makeCanvas(256, 96), x = c2d(c);
  x.fillStyle = '#181412'; x.fillRect(0, 0, 256, 96);
  x.shadowColor = 'rgba(255, 204, 150, 0.65)';
  x.shadowBlur = 12;
  x.fillStyle = '#ffe5c4';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '600 48px "Courier New", monospace';
  x.fillText('07:12', 128, 50);
  return c;
}

function makeBook(lib, o) {
  const { w, d, t, cover, top = cover, spine = cover, hard = false, name = 'book' } = o;
  const g = group(name), tc = hard ? 0.0022 : 0.0007, ov = hard ? 0.003 : 0.0004;
  const B = { r: hard ? 0.001 : 0.0003, rs: hard ? 2 : 1, maxEdge: 0.035 };
  add(g, boxAt(0, t - tc, -d * 0.5, w, tc, d, B), top, name + 'Top');
  add(g, boxAt(0, 0, -d * 0.5, w, tc, d, B), cover, name + 'Cover');
  add(g, boxAt(-0.0004, 0, -d * 0.5, tc + 0.0004, t, d, B), spine, name + 'Spine');
  add(g, boxAt(tc, tc, -d * 0.5 + ov, w - tc - ov, t - 2 * tc, d - 2 * ov, { r: 0.0005, rs: 1, maxEdge: 0.06, skip: ['py', 'ny'] }), lib.pages, name + 'Pages');
  return g;
}

function paintNsBookCover() {
  const W = 384, H = 560, c = makeCanvas(W, H), x = c2d(c);
  x.fillStyle = '#ebdfd7'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#b98b82'; x.beginPath(); x.arc(W * 0.5, H * 0.38, 92, 0, 2 * PI); x.fill();
  x.fillStyle = '#f2e8df'; x.beginPath(); x.arc(W * 0.55, H * 0.36, 48, 0, 2 * PI); x.fill();
  x.fillStyle = '#4a3d38'; x.textAlign = 'center';
  x.font = '600 32px Georgia, serif'; x.fillText('L E T T E R S', W * 0.5, H * 0.68);
  x.font = 'italic 22px Georgia, serif'; x.fillText('at dawn', W * 0.5, H * 0.74);
  return c;
}

function paintHandCream() {
  const W = 256, H = 256, c = makeCanvas(W, H), x = c2d(c);
  x.fillStyle = '#e7d5d2'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#f8f3ee'; x.fillRect(16, 40, W - 32, H - 80);
  x.fillStyle = '#5a4946'; x.textAlign = 'center';
  x.font = '600 26px Georgia, serif'; x.fillText('ROSE & SILK', W * 0.5, 112);
  x.font = '18px Georgia, serif'; x.fillText('hand balm  50 ml', W * 0.5, 146);
  return c;
}

function buildNightstand(ctx, lib) {
  const { M } = ctx;
  const g = group('nightstand'), N = NIGHTSTAND;
  const tx0 = N.x0 + 0.01, tz0 = N.z0 + 0.01, tw = 0.46, td = 0.42, top = N.h, tt = 0.022;

  // 圆角奶油橡木顶板 + 弧角框 + 单抽屉面板（朝向 -Z）+ 下层置物板
  add(g, boxAt(tx0, top - tt, tz0, tw, tt, td, { r: 0.008, rs: 3, maxEdge: 0.02 }), lib.oakH, 'nsTop');
  const drH = 0.14, drY0 = top - tt - drH - 0.012;
  add(g, merge([
    boxAt(tx0 + 0.02, drY0, tz0 + 0.02, tw - 0.04, drH + 0.012, td - 0.04, { r: 0.005, rs: 2 }),
    boxAt(tx0 + 0.026, 0.15, tz0 + 0.026, tw - 0.052, 0.016, td - 0.052, { r: 0.004, rs: 2 }),
  ]), M.oatPaint, 'nsBody');
  // 抽屉面与黄铜圆钮（朝 -Z）
  add(g, boxAt(tx0 + 0.024, drY0 + 0.005, tz0 + 0.006, tw - 0.048, drH - 0.008, 0.016, { r: 0.004, rs: 2 }), M.creamLacquer, 'nsDrawerFace');
  add(g, lathe([[0, 0], [0.005, 0], [0.006, 0.008], [0.013, 0.012], [0.013, 0.018], [0.006, 0.020], [0, 0.020]], 20).rotateX(-PI / 2).translate(tx0 + tw * 0.5, drY0 + drH * 0.5, tz0 + 0.005), lib.brass, 'nsKnob');

  // 四条微倾实木桌腿 + 黄铜套脚
  const lw = 0.028, lh = top - 0.01;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = add(g, swapUV(cyl(lw * 0.5, 0.025, lh, 16, lw * 0.65).translate(0, -lh, 0)), lib.oakV, 'nsLeg');
    leg.position.set(tx0 + tw * 0.5 + sx * (tw * 0.5 - 0.042), top - 0.01, tz0 + td * 0.5 + sz * (td * 0.5 - 0.042));
    leg.rotation.set(-sz * 0.03, 0, sx * 0.03);
    add(g, cyl(lw * 0.52, 0, 0.026, 16, lw * 0.56).translate(tx0 + tw * 0.5 + sx * (tw * 0.5 - 0.040), 0.001, tz0 + td * 0.5 + sz * (td * 0.5 - 0.040)), lib.brass, 'nsBrassFoot');
  }

  const Y = top + 0.0003;

  // 1. 蘑菇百褶床头小台灯（右后角）
  const lp = group('bedsideMushroomLamp');
  add(lp, lathe([[0, 0], [0.056, 0], [0.058, 0.012], [0.044, 0.06], [0.022, 0.135], [0.016, 0.165], [0, 0.165]], 28), M.ceramicCream, 'lampCeramBase');
  add(lp, cyl(0.005, 0.165, 0.215, 16), lib.brass, 'lampStemBrass');
  const nuL = 96, nvL = 14;
  const shadeL = gridGeo(nuL, nvL, (i, j, p) => {
    const a = (i / nuL) * 2 * PI, t = j / nvL;
    const pleat = Math.sin(32 * a) * 0.005 * (0.3 + 0.7 * t);
    const r = lerp(0.036, 0.122, Math.pow(t, 0.85)) + pleat;
    p.x = r * Math.cos(a); p.z = r * Math.sin(a); p.y = lerp(0.268, 0.158, t);
    p.u = (i / nuL) * 3; p.v = t;
  }, { closedU: true });
  add(lp, shadeL, M.lampShade, 'bedsideLampShade');
  add(lp, new THREE.SphereGeometry(0.012, 12, 10).translate(0, 0.272, 0), lib.brass, 'lampFinial');
  lp.position.set(tx0 + 0.34, Y, tz0 + 0.30);
  g.add(lp);

  // 2. 奶油圆角复古数字闹钟（左后角，面向房间与床）
  const ck = group('alarmClock');
  add(ck, roundedBox(0.112, 0.052, 0.044, { r: 0.008, rs: 3 }).translate(0, 0.027, 0), M.creamLacquer, 'clockCase');
  const ledTex = canvasTex(paintAlarmDigitsTex(), { srgb: true, wrap: false });
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
  ledMat.userData.bake = { ignore: true };
  add(ck, gridPlane(0.088, 0.034, 0.04).rotateY(PI).translate(0, 0.027, -0.0226), ledMat, 'clockFace', { gi: false, bakeOccluder: false });
  ck.position.set(tx0 + 0.125, Y, tz0 + 0.26);
  ck.rotation.y = 0.26;
  g.add(ck);

  // 3. 精装散文集 + 下层书架书本 + 粉色软管护手霜 + 金边首饰碟（放金耳环和戒指）
  const book = makeBook(lib, {
    w: 0.135, d: 0.195, t: 0.022,
    cover: M.oatPaint,
    top: canvasMat(paintNsBookCover(), 0.135, 0.195, { roughness: 0.6 }),
    spine: M.dustyRosePaint,
    hard: true,
    name: 'nsBook',
  });
  book.position.set(tx0 + 0.15, Y, tz0 + 0.12);
  book.rotation.y = -0.18;
  g.add(book);

  // 护手霜软管斜放在桌前
  const creamGroup = group('handCream');
  add(creamGroup, lathe([[0, 0], [0.012, 0], [0.012, 0.016], [0.008, 0.018], [0, 0.018]], 20), M.creamLacquer, 'creamCap');
  add(creamGroup, lathe([[0, 0.018], [0.017, 0.026], [0.019, 0.095], [0.022, 0.112], [0.022, 0.118], [0, 0.118]], 24).scale(1, 1, 0.58), canvasMat(paintHandCream(), 0.04, 0.12, { roughness: 0.55 }), 'creamTube');
  creamGroup.rotation.z = PI / 2 - 0.06;
  creamGroup.rotation.y = 0.52;
  creamGroup.position.set(tx0 + 0.36, Y + 0.011, tz0 + 0.10);
  g.add(creamGroup);

  // 珍珠白贝壳/金边首饰碟 + 一对金耳环与珍珠戒指
  const trayG = group('nsJewelryDish');
  add(trayG, lathe([[0, 0.001], [0.028, 0.001], [0.044, 0.011], [0.046, 0.013], [0.043, 0.014], [0.025, 0.005], [0, 0.0045]], 36), M.ceramicCream, 'nsDishBody');
  add(trayG, new THREE.TorusGeometry(0.0445, 0.0012, 8, 36).rotateX(PI / 2).translate(0, 0.013, 0), lib.gold, 'nsDishGoldRim', { bakeOccluder: false });
  add(trayG, new THREE.TorusGeometry(0.009, 0.0011, 8, 24).rotateX(PI / 2).translate(-0.008, 0.006, 0.004), lib.gold, 'nsRing', { bakeOccluder: false });
  add(trayG, new THREE.SphereGeometry(0.0032, 12, 10).translate(-0.008, 0.008, 0.013), M.pearl, 'nsRingPearl', { bakeOccluder: false });
  add(trayG, new THREE.SphereGeometry(0.0028, 12, 10).translate(0.011, 0.007, -0.004), M.pearl, 'nsEarring1', { bakeOccluder: false });
  add(trayG, new THREE.SphereGeometry(0.0028, 12, 10).translate(0.018, 0.007, 0.003), M.pearl, 'nsEarring2', { bakeOccluder: false });
  trayG.position.set(tx0 + 0.25, Y, tz0 + 0.14);
  g.add(trayG);

  // 玻璃水杯（清透+气泡）
  const wg = group('nsWaterGlass');
  const r0 = 0.029, r1 = 0.034, hg = 0.095, wl = 0.002;
  add(wg, lathe([[0, 0.0005], [r0 - 0.002, 0.0005], [r0, 0.003], [r1, hg], [r1 - wl, hg], [r0 - wl, 0.01], [0, 0.01]], 36), lib.glass, 'nsGlassBody').renderOrder = 5;
  add(wg, lathe([[0, 0.0105], [r0 - wl - 0.001, 0.0105], [r1 - wl - 0.002, 0.064], [0, 0.064]], 36), lib.water, 'nsGlassWater').renderOrder = 4;
  wg.position.set(tx0 + 0.12, Y, tz0 + 0.08);
  g.add(wg);

  ctx.colliders.push({ min: [N.x0, 0, N.z0], max: [N.x1, top, N.z1] });
  return g;
}

// ================================================================== 窗台静物与花束花艺（严格避开 x=0.72 石头绿植，集中于 x=1.45..2.22）
function paintCandleLabel() {
  const W = 512, H = 280, c = makeCanvas(W, H), x = c2d(c);
  x.fillStyle = '#f2ece1'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#6c6258'; x.lineWidth = 3; x.strokeRect(16, 16, W - 32, H - 32);
  x.fillStyle = '#3b332c'; x.textAlign = 'center';
  x.font = '22px Georgia, serif'; x.fillText('N O . 0 7', W * 0.5, 76);
  x.font = '600 38px Georgia, serif'; x.fillText('M O R N I N G  F I G', W * 0.5, 146);
  x.font = 'italic 22px Georgia, serif'; x.fillText('&  w h i t e  t e a  ·  1 8 0 g', W * 0.5, 196);
  return c;
}

function paintWatercolorBookCover() {
  const W = 384, H = 560, c = makeCanvas(W, H), x = c2d(c);
  x.fillStyle = '#e4ddd2'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#8fa090'; x.beginPath(); x.ellipse(W * 0.45, H * 0.36, 75, 110, 0.25, 0, 2 * PI); x.fill();
  x.fillStyle = '#d3ada9'; x.beginPath(); x.arc(W * 0.62, H * 0.42, 52, 0, 2 * PI); x.fill();
  x.fillStyle = '#3f453f'; x.textAlign = 'center';
  x.font = '600 32px Georgia, serif'; x.fillText('J A R D I N', W * 0.5, H * 0.70);
  x.font = 'italic 22px Georgia, serif'; x.fillText('poèmes du matin', W * 0.5, H * 0.76);
  return c;
}

function buildBloom(petalsMat, leafMat, rng, size = 1) {
  const bg = group('flowerBloom');
  const layers = [
    { n: 5, r: 0.011 * size, h: 0.022 * size, tilt: 0.28 },
    { n: 7, r: 0.019 * size, h: 0.020 * size, tilt: 0.68 },
    { n: 9, r: 0.026 * size, h: 0.016 * size, tilt: 1.08 },
  ];
  layers.forEach((L, li) => {
    for (let k = 0; k < L.n; k++) {
      const a = (k / L.n) * 2 * PI + li * 0.5 + rng.range(-0.15, 0.15);
      const pw = L.r * 0.9, ph = L.h;
      const pGeo = gridGeo(8, 8, (i, j, p) => {
        const u = (i / 8 - 0.5) * 2, v = j / 8;
        const cup = (1 - u * u) * 0.004 * Math.sin(v * PI);
        const w = pw * Math.sin(PI * Math.pow(v, 0.62));
        const curl = 0.005 * Math.pow(v, 2.2) * size;
        p.x = u * w;
        p.y = v * ph;
        p.z = cup + curl;
      });
      const pm = mesh(pGeo, petalsMat, 'petal');
      pm.rotation.y = a;
      pm.rotation.x = L.tilt + rng.range(-0.1, 0.1);
      pm.position.set(Math.cos(a) * L.r * 0.16, 0.002 * li, -Math.sin(a) * L.r * 0.16);
      bg.add(pm);
    }
  });
  // 花萼与金色花芯点缀
  add(bg, new THREE.SphereGeometry(0.0045 * size, 10, 8), pbr([0.85, 0.72, 0.42], 0.65), 'stamen', { bakeOccluder: false });
  add(bg, lathe([[0, -0.005 * size], [0.005 * size, -0.001], [0.009 * size, 0.004 * size], [0, 0.003 * size]], 12), leafMat, 'calyx', { bakeOccluder: false });
  return bg;
}

function buildSillArrangement(ctx, lib) {
  const { M } = ctx;
  const g = group('sillArrangement');
  const Y = ROOM.win.y0 + 0.0045;
  const rng = new RNG(2026);

  // 1. 磨砂杏色玻璃杯香薰蜡烛（x = 1.50, z = -0.035）
  const jar = group('sillCandle');
  const R = 0.036, Hh = 0.086, rw = R - 0.0035, yw = 0.052;
  add(jar, lathe([[0, 0.01], [rw, 0.01], [rw, yw]], 32), lib.wax, 'candleWax');
  add(jar, lathe([[0, yw], [rw * 0.45, yw - 0.002], [rw, yw + 0.002]], 32), lib.wax, 'candleWaxPool');
  add(jar, tube([V3(0, yw - 0.001, 0), V3(0.001, yw + 0.006, 0.0005), V3(0.003, yw + 0.0085, 0.001)], 0.0008, { tubular: 6, radial: 6 }), lib.soot, 'candleWick', { bakeOccluder: false });
  const lblGeo = gridGeo(20, 2, (i, j, p) => {
    const a = lerp(-0.9, 0.9, i / 20);
    p.x = (R + 0.0004) * Math.sin(a); p.z = (R + 0.0004) * Math.cos(a); p.y = lerp(0.018, 0.062, j / 2);
    p.u = i / 20; p.v = j / 2;
  });
  add(jar, lblGeo, canvasMat(paintCandleLabel(), 1, 1, { roughness: 0.72 }), 'candleLabel', { bakeOccluder: false });
  add(jar, lathe([[0, 0.0004], [R - 0.002, 0.0004], [R, 0.004], [R, Hh], [R - 0.0032, Hh], [R - 0.0032, 0.01], [0, 0.01]], 36), lib.glassPink, 'candleGlassJar').renderOrder = 6;
  jar.position.set(1.50, Y, -0.035);
  jar.rotation.y = 0.18;
  g.add(jar);

  // 2. 窗台灵魂主角：奶油竖棱陶瓷花瓶 + 柔粉洋桔梗 & 奶白花枝 & 尤加利叶（x = 1.78, z = -0.045，正对 CAMS.sill）
  const vg = group('sillFlowerVase');
  const nuV = 72, nvV = 24, vH = 0.185;
  const vaseProf = (t) => {
    const base = 0.042, belly = 0.066, neck = 0.028, lip = 0.035;
    if (t < 0.45) return lerp(base, belly, Math.sin((t / 0.45) * PI * 0.5));
    if (t < 0.85) return lerp(belly, neck, smoothstep(0.45, 0.85, t));
    return lerp(neck, lip, smoothstep(0.85, 1.0, t));
  };
  const vaseOuter = gridGeo(nuV, nvV, (i, j, p) => {
    const a = (i / nuV) * 2 * PI, t = j / nvV;
    const flute = Math.sin(24 * a) * 0.0018 * smoothstep(0.05, 0.25, t) * (1 - smoothstep(0.88, 1.0, t));
    const r = vaseProf(t) + flute;
    p.x = r * Math.cos(a); p.z = r * Math.sin(a); p.y = t * vH;
    p.u = (i / nuV) * 3; p.v = t;
  }, { closedU: true, flip: true });
  add(vg, vaseOuter, M.ceramicCream, 'vaseFlutedBody');
  add(vg, lathe([[0.033, vH], [0.026, vH - 0.004], [0.025, vH - 0.05], [0, vH - 0.05]], 28), M.ceramicCream, 'vaseRimInner');

  // 枝叶、花朵（每支自然朝窗光和房间微微歪斜）
  const stems = [
    { pts: [V3(0, 0.13, 0), V3(-0.018, 0.22, 0.012), V3(-0.048, 0.295, 0.032)], bloom: M.flowerBlush, scale: 1.08, tilt: [0.35, 0.2, 0.42] },
    { pts: [V3(0.004, 0.13, -0.002), V3(0.026, 0.23, 0.015), V3(0.052, 0.315, 0.026)], bloom: M.flowerCream, scale: 0.96, tilt: [0.25, -0.4, -0.35] },
    { pts: [V3(-0.004, 0.13, 0.003), V3(-0.005, 0.25, -0.012), V3(0.006, 0.345, -0.016)], bloom: M.flowerBlush, scale: 0.85, tilt: [-0.22, 0.6, 0.12] },
    { pts: [V3(0.006, 0.13, 0.005), V3(0.032, 0.19, 0.035), V3(0.068, 0.242, 0.055)], bloom: M.flowerCream, scale: 0.72, tilt: [0.52, -0.1, -0.5] },
  ];
  stems.forEach((st, idx) => {
    add(vg, tube(st.pts, (t) => lerp(0.0026, 0.0018, t), { tubular: 12, radial: 6 }), M.stemGreen, `vaseStem${idx}`);
    const tip = st.pts[st.pts.length - 1];
    const bl = buildBloom(st.bloom, M.eucalyptusLeaf, rng, st.scale);
    bl.position.copy(tip);
    bl.rotation.set(st.tilt[0], st.tilt[1], st.tilt[2]);
    vg.add(bl);
  });
  // 两枝散落的灰绿尤加利圆叶枝
  for (let eb = 0; eb < 2; eb++) {
    const sgn = eb === 0 ? -1 : 1;
    const pts = [V3(sgn * 0.008, 0.14, 0), V3(sgn * 0.045, 0.24, 0.022 * sgn), V3(sgn * 0.088, 0.32, 0.038 * sgn)];
    add(vg, tube(pts, 0.0014, { tubular: 10, radial: 6 }), M.stemGreen, `eucStem${eb}`);
    const leaves = [];
    for (let k = 1; k <= 5; k++) {
      const f = k / 5.5, px = lerp(pts[0].x, pts[2].x, f), py = lerp(pts[0].y, pts[2].y, f), pz = lerp(pts[0].z, pts[2].z, f);
      const rLeaf = lerp(0.016, 0.009, f);
      const lg = new THREE.CylinderGeometry(rLeaf, rLeaf * 0.9, 0.0008, 12).rotateX(0.5 * sgn).rotateZ(sgn * 0.4).translate(px + (k & 1 ? 0.009 : -0.009), py, pz);
      leaves.push(lg);
    }
    add(vg, merge(leaves), M.eucalyptusLeaf, `eucLeaves${eb}`, { bakeOccluder: false });
  }
  vg.position.set(1.76, Y, -0.048);
  g.add(vg);

  // 3. 窗台水渍印记与一小叠花草画集 + 彩色木铅笔（x = 2.08..2.22）
  const wrCanvas = makeCanvas(128, 128), wrCtx = c2d(wrCanvas);
  wrCtx.fillStyle = '#000'; wrCtx.fillRect(0, 0, 128, 128);
  wrCtx.strokeStyle = 'rgba(255,255,255,0.42)'; wrCtx.lineWidth = 3;
  wrCtx.beginPath(); wrCtx.arc(64, 64, 50, 0, 2 * PI); wrCtx.stroke();
  const waterRing = add(g, gridPlane(0.095, 0.095, 0.025).rotateX(-PI / 2).translate(1.63, Y - 0.0002, -0.055), decalMat(alphaTex(wrCanvas, [152, 138, 120], { wrap: false }), { roughness: 0.9 }), 'sillWaterRing', { bakeOccluder: false });
  waterRing.renderOrder = -1;

  const sillBook = makeBook(lib, {
    w: 0.145, d: 0.21, t: 0.016,
    cover: M.sagePaint,
    top: canvasMat(paintWatercolorBookCover(), 0.145, 0.21, { roughness: 0.65 }),
    spine: M.creamLacquer,
    hard: true,
    name: 'sillPoetryBook',
  });
  sillBook.rotation.y = PI / 2 + 0.08;
  sillBook.position.set(2.08, Y, -0.032);
  g.add(sillBook);

  // 黄铜书签尺 / 铅笔在诗集上
  add(g, cylX(0.0036, -0.075, 0.075, 6).translate(2.14, Y + 0.0195, -0.025), M.dustyRosePaint, 'sillPencilBody', { bakeOccluder: false });
  return g;
}

// ================================================================== 左墙法式莫兰迪植物与线条挂画
function paintBotanicalArt(seed, variant) {
  const W = 512, H = 680, c = makeCanvas(W, H), x = c2d(c);
  // 温柔亚麻纸底 + 大理石暖白卡纸框
  x.fillStyle = '#faf6f0'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#ede5da'; x.fillRect(52, 60, W - 104, H - 120);

  if (variant === 0) {
    // 莫兰迪拱门与尤加利轮廓
    x.fillStyle = '#d7b5ae';
    x.beginPath();
    x.moveTo(130, 560); x.lineTo(130, 310); x.arc(W * 0.5, 310, W * 0.5 - 130, PI, 0, false); x.lineTo(W - 130, 560); x.closePath();
    x.fill();
    x.strokeStyle = '#3b4a42'; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(250, 520); x.quadraticCurveTo(220, 340, 290, 180); x.stroke();
    x.fillStyle = '#586c5e';
    for (let k = 0; k < 7; k++) {
      const py = 200 + k * 44, px = 260 + Math.sin(k * 0.9) * 28;
      x.beginPath(); x.ellipse(px - 26, py, 20, 12, -0.4, 0, 2 * PI); x.fill();
      x.beginPath(); x.ellipse(px + 24, py - 12, 18, 11, 0.5, 0, 2 * PI); x.fill();
    }
  } else {
    // 马蒂斯风柔和单线少女花瓶轮廓
    x.fillStyle = '#bcc5ba';
    x.beginPath(); x.ellipse(W * 0.52, H * 0.48, 120, 165, -0.15, 0, 2 * PI); x.fill();
    x.fillStyle = '#e7cec7';
    x.beginPath(); x.arc(W * 0.42, H * 0.35, 68, 0, 2 * PI); x.fill();
    x.strokeStyle = '#36322f'; x.lineWidth = 5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(200, 480); x.bezierCurveTo(185, 330, 295, 290, 265, 220); x.bezierCurveTo(250, 185, 315, 190, 300, 280); x.stroke();
  }
  x.fillStyle = '#706860'; x.textAlign = 'center';
  x.font = '18px Georgia, serif'; x.fillText(variant === 0 ? 'ATELIER  BOTANIQUE  ·  PARIS' : 'MATIN  CALME  ·  NO. IV', W * 0.5, H - 28);
  return c;
}

function buildFramedArt(ctx, lib) {
  const g = group('framedArt');
  const specs = [
    { z: 2.52, y: 1.46, w: 0.44, h: 0.58, variant: 0, name: 'artFrameLeftBig' },
    { z: 3.12, y: 1.54, w: 0.34, h: 0.44, variant: 1, name: 'artFrameLeftSmall' },
  ];
  const glassMat = pbr([0.96, 0.97, 0.96], 0.06, 0.04, { transparent: true, opacity: 0.14, depthWrite: false, bake: { ignore: true } });

  for (const s of specs) {
    const fg = group(s.name);
    const rw = 0.022, d = 0.024;
    const hw = s.w * 0.5, hh = s.h * 0.5;
    // 挂在左墙 x = 0.002（面朝 +X）
    const frameParts = [
      boxAt(0, hh - rw, -hw, d, rw, s.w, { r: 0.002 }),
      boxAt(0, -hh, -hw, d, rw, s.w, { r: 0.002 }),
      boxAt(0, -hh + rw, -hw, d, s.h - 2 * rw, rw, { r: 0.002 }),
      boxAt(0, -hh + rw, hw - rw, d, s.h - 2 * rw, rw, { r: 0.002 }),
    ];
    add(fg, merge(frameParts), lib.oakV, s.name + 'Frame');
    add(fg, gridPlane(s.w - 2 * rw, s.h - 2 * rw, 0.08).rotateY(PI / 2).translate(0.010, 0, 0), canvasMat(paintBotanicalArt(101, s.variant), s.w - 2 * rw, s.h - 2 * rw, { roughness: 0.88 }), s.name + 'Canvas', { bakeOccluder: false });
    add(fg, gridPlane(s.w - 2 * rw, s.h - 2 * rw, 0.12).rotateY(PI / 2).translate(0.016, 0, 0), glassMat, s.name + 'Glass', { gi: false, bakeOccluder: false }).renderOrder = 4;
    fg.position.set(0.002, s.y, s.z);
    g.add(fg);
  }
  return g;
}

export async function build(ctx) {
  const lib = makeLib(ctx.M);
  const root = group('fixtures');
  root.add(buildCurtains(ctx, lib));
  root.add(buildRadiator(ctx, lib));
  root.add(buildWardrobe(ctx, lib));
  root.add(buildFloorMirror(ctx, lib));
  root.add(buildRug(ctx));
  root.add(buildCeilingLight(ctx, lib));
  root.add(buildNightstand(ctx, lib));
  root.add(buildSillArrangement(ctx, lib));
  root.add(buildFramedArt(ctx, lib));
  ctx.scene.add(root);
}
