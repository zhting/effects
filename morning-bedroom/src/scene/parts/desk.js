// 书桌与女性梳妆双区（左梳妆拱镜/香氛/口红/刷筒，右轻薄本/手账/鹅颈灯）+ 羊羔绒梳妆转椅 + 双层置物架 + 墙面明信片拼贴。
import * as THREE from 'three';
import { DESK, SHELVES, POSTCARDS } from '../layout.js';
import { pbr, fabric, sc, woodMaps, lacquerNormal } from '../materials.js';
import { mirrorMaterial } from '../room.js';
import { RNG, clamp, lerp, smoothstep } from '../../core/rng.js';
import { makeCanvas, canvasTex, avgColor } from '../../core/tex.js';
import { boxAt, roundedBox, gridPlane, tube, lathe, cyl, merge, surface, mesh, group } from '../../core/geo.js';

export const order = 4;
export const label = '书桌、梳妆台、壁挂搁板与转椅';

const PI = Math.PI;
const TAU = PI * 2;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function add(parent, geo, mat, name, opts = {}) {
  const m = mesh(geo, mat, name);
  if (opts.gi !== undefined) m.userData.gi = opts.gi;
  if (opts.bakeOccluder !== undefined) m.userData.bakeOccluder = opts.bakeOccluder;
  parent.add(m);
  return m;
}

function c2d(c) { return c.getContext('2d', { willReadFrequently: true }); }

function canvasMat(canvas, w = 1, h = 1, params = {}) {
  const tex = canvasTex(canvas, { srgb: true, wrap: false, repeat: [1 / w, 1 / h] });
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  return pbr({ map: tex, roughness: 0.72, ...params }, { bake: { albedo: avgColor(d) } });
}

// ================================================================== 桌面与壁挂明信片纹理绘制
function paintDeskCardsAtlas() {
  const W = 1024, H = 1024, cv = makeCanvas(W, H), c = c2d(cv);
  c.fillStyle = '#f2ede4'; c.fillRect(0, 0, W, H);

  const cards = [];
  const drawCard = (ix, iy, fn) => {
    const pad = 16, cw = 224, ch = 310;
    const x = ix * 256 + pad, y = iy * 340 + pad;
    c.fillStyle = '#faf6f0'; c.fillRect(x, y, cw, ch);
    c.save(); c.beginPath(); c.rect(x, y, cw, ch); c.clip(); c.translate(x, y);
    fn(c, cw, ch);
    c.restore();
    cards.push({ u0: x / W, u1: (x + cw) / W, v0: 1 - (y + ch) / H, v1: 1 - y / H });
  };

  // 0: 尤加利植物线描
  drawCard(0, 0, (ctx, w, h) => {
    ctx.fillStyle = '#f6f2ea'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d8dfd3'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.44, 65, 88, 0.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#405044'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(w * 0.48, h * 0.84); ctx.quadraticCurveTo(w * 0.42, h * 0.5, w * 0.58, h * 0.16); ctx.stroke();
    ctx.fillStyle = '#6d8270';
    for (let k = 0; k < 6; k++) {
      const py = h * (0.24 + k * 0.09), px = w * (0.52 - Math.sin(k) * 0.05);
      ctx.beginPath(); ctx.ellipse(px - 18, py, 14, 9, -0.4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(px + 18, py - 8, 13, 8, 0.4, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#5a6158'; ctx.textAlign = 'center'; ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText('eucalia verde · no. 04', w * 0.5, h * 0.92);
  });

  // 1: 莫兰迪拱门日光
  drawCard(1, 0, (ctx, w, h) => {
    ctx.fillStyle = '#efe7dc'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d3ada5';
    ctx.beginPath(); ctx.moveTo(45, 250); ctx.lineTo(45, 135); ctx.arc(w * 0.5, 135, w * 0.5 - 45, PI, 0); ctx.lineTo(w - 45, 250); ctx.fill();
    ctx.fillStyle = '#e8c49a'; ctx.beginPath(); ctx.arc(w * 0.65, 90, 26, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#4e4540'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(40, 268); ctx.lineTo(w - 40, 268); ctx.stroke();
  });

  // 2: 法式排版诗歌卡
  drawCard(2, 0, (ctx, w, h) => {
    ctx.fillStyle = '#faf7f1'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d8b7b0'; ctx.beginPath(); ctx.arc(w * 0.76, h * 0.16, 16, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3b3734'; ctx.textAlign = 'left'; ctx.font = 'italic 30px Georgia, serif';
    ['le matin', 'est doux', 'et clair.'].forEach((t, i) => ctx.fillText(t, 28, 92 + i * 38));
    ctx.fillRect(28, 224, 42, 2);
    ctx.font = '11px Georgia, serif'; ctx.fillText('EDITIONS DU MATIN · NO. 11', 28, 256);
  });

  // 3: 莫兰迪四色色卡
  drawCard(3, 0, (ctx, w, h) => {
    ctx.fillStyle = '#faf8f4'; ctx.fillRect(0, 0, w, h);
    const sw = [['#e7d8c5', 'oatmeal'], ['#c99e98', 'dusty rose'], ['#97a896', 'sage'], ['#f2ebe0', 'cream']];
    sw.forEach(([col, nm], i) => {
      const y = 26 + i * 68;
      ctx.fillStyle = col; ctx.fillRect(28, y, w - 56, 42);
      ctx.fillStyle = '#554f4b'; ctx.font = '12px monospace'; ctx.fillText(nm, 28, y + 57);
    });
  });

  // 4: 粉玫瑰植物插画
  drawCard(0, 1, (ctx, w, h) => {
    ctx.fillStyle = '#f4ede5'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4f5a4f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w * 0.5, 255); ctx.quadraticCurveTo(w * 0.44, 170, w * 0.55, 95); ctx.stroke();
    ctx.fillStyle = '#d9ada9'; ctx.beginPath(); ctx.arc(w * 0.55, 88, 28, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c48f8b'; ctx.beginPath(); ctx.arc(w * 0.54, 86, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6f7e6c'; ctx.beginPath(); ctx.ellipse(w * 0.4, 175, 20, 10, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4c4642'; ctx.textAlign = 'center'; ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText('rosa alba · studio print', w * 0.5, 285);
  });

  // 5: 晨海微光风景
  drawCard(1, 1, (ctx, w, h) => {
    ctx.fillStyle = '#f8f5ef'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 20, 0, 200);
    g.addColorStop(0, '#adc0cc'); g.addColorStop(0.55, '#dcd8cf'); g.addColorStop(1, '#f0d8c6');
    ctx.fillStyle = g; ctx.fillRect(20, 20, w - 40, h - 55);
    ctx.fillStyle = 'rgba(255,248,236,0.9)'; ctx.beginPath(); ctx.arc(w * 0.65, 115, 18, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8b9da4'; ctx.fillRect(20, 175, w - 40, h - 210);
  });

  // 6: 小幅相框装饰画（搁板专用）
  drawCard(2, 1, (ctx, w, h) => {
    ctx.fillStyle = '#f5f0e7'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e7dfd3'; ctx.fillRect(30, 34, w - 60, h - 68);
    ctx.fillStyle = '#c49d98'; ctx.beginPath(); ctx.arc(w * 0.44, h * 0.44, 40, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9aa89b'; ctx.beginPath(); ctx.arc(w * 0.62, h * 0.56, 36, 0, TAU); ctx.fill();
  });

  return { tex: canvasTex(cv, { srgb: true, wrap: false }), cards };
}

function paintNoteAndBook() {
  const c = makeCanvas(512, 512), x = c2d(c);
  x.fillStyle = '#f4efe6'; x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#c59994'; x.fillRect(24, 24, 220, 320);
  x.fillStyle = '#faf6f0'; x.fillRect(54, 72, 160, 140);
  x.fillStyle = '#4a3d39'; x.textAlign = 'center'; x.font = '600 22px Georgia, serif';
  x.fillText('A U R O R A', 134, 130);
  x.font = 'italic 16px Georgia, serif'; x.fillText('journal', 134, 160);
  return canvasTex(c, { srgb: true, wrap: false });
}

// ================================================================== 书桌本体（左侧面板腿+右三层抽屉圆润桌面）
function buildDeskStructure(ctx, oakMat) {
  const g = group('deskStructure');
  const { M } = ctx;
  const { x0, x1, z0, z1, h } = DESK;
  const T = 0.026, yb = h - T, W = x1 - x0, D = z1 - z0;

  // 圆润奶油橡木桌面
  add(g, boxAt(x0, yb, z0, W, T, D, { r: 0.008, rs: 3, maxEdge: 0.025 }), oakMat, 'deskTopOak');

  // 左侧双立柱斜脚（奶油漆与橡木拼接，优雅不笨重）
  const legW = 0.036;
  for (const lz of [z0 + 0.09, z1 - 0.09]) {
    const leg = add(g, cyl(legW * 0.45, 0, yb + 0.004, 18, legW * 0.6), oakMat, 'deskLeftLeg');
    leg.position.set(x0 + 0.11, 0, lz);
    leg.rotation.z = 0.05;
    add(g, cyl(legW * 0.46, 0, 0.025, 16, legW * 0.48).translate(x0 + 0.11, 0.001, lz), M.brass, 'deskLeftFoot');
  }
  add(g, boxAt(x0 + 0.10, yb - 0.055, z0 + 0.08, 0.022, 0.055, D - 0.16, { r: 0.003 }), M.oatPaint, 'deskLeftRail');
  // 背面横向加固横梁
  add(g, boxAt(x0 + 0.11, yb - 0.11, z0 + 0.03, W - 0.48, 0.09, 0.018, { r: 0.002 }), M.creamLacquer, 'deskBackApron');

  // 右侧三抽屉边柜体（x = x1 - 0.40 .. x1）
  const px0 = x1 - 0.40, pw = 0.40, pd = D - 0.03, pz0 = z0 + 0.015;
  add(g, boxAt(px0, 0.08, pz0, pw, yb - 0.08, pd - 0.02, { r: 0.004, rs: 2 }), M.creamLacquer, 'deskDrawerCabinet');
  add(g, boxAt(px0 + 0.02, 0.0, pz0 + 0.03, pw - 0.04, 0.08, pd - 0.06, { r: 0.002 }), M.oatPaint, 'deskCabinetPlinth');

  // 三个抽屉面板 + 圆形拉丝黄铜旋钮（面向 +Z）
  const dh = (yb - 0.11) / 3;
  for (let k = 0; k < 3; k++) {
    const dy = 0.095 + k * dh;
    add(g, boxAt(px0 + 0.006, dy, z1 - 0.022, pw - 0.012, dh - 0.006, 0.018, { r: 0.004, rs: 2 }), M.creamLacquer, `deskDrawerFace${k}`);
    add(g, lathe([[0, 0], [0.005, 0], [0.006, 0.007], [0.012, 0.011], [0.012, 0.016], [0, 0.016]], 20)
      .rotateX(PI / 2).translate(px0 + pw * 0.5, dy + dh * 0.5, z1 - 0.004), M.brass, `deskDrawerKnob${k}`);
  }

  ctx.colliders.push({ min: [x0, 0, z0], max: [x1, h, z1] });
  return g;
}

// ================================================================== 羊羔绒拱弧靠背梳妆转椅
function buildVanityChair(ctx) {
  const { M } = ctx;
  const g = group('vanityChair');
  const cx = 3.38, cz = 1.03, yaw = PI - 0.28; // 面向斜左前梳妆与工作区

  const rig = group('chairRig');
  // 1. 拉丝黄铜五爪底脚 + 居中升降金属杆
  add(rig, cyl(0.018, 0.11, 0.40, 20), M.brass, 'chairGasCylinder');
  add(rig, cyl(0.032, 0.095, 0.16, 20), M.brass, 'chairHub');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const dx = Math.cos(a), dz = Math.sin(a);
    const arm = tube([V3(dx * 0.025, 0.125, dz * 0.025), V3(dx * 0.15, 0.095, dz * 0.15), V3(dx * 0.25, 0.042, dz * 0.25)], 0.011, { tubular: 10, radial: 10 });
    add(rig, arm, M.brass, `chairLeg${i}`);
    add(rig, new THREE.CylinderGeometry(0.018, 0.018, 0.016, 16).rotateZ(PI / 2).rotateY(-a).translate(dx * 0.25, 0.019, dz * 0.25), M.creamLacquer, `chairCaster${i}`);
  }

  // 2. 饱满圆润奶白羊羔绒座垫（坐面中心 y ≈ 0.46）
  const seatR = 0.245, seatH = 0.092, ySeat = 0.405;
  const seatGeo = lathe([
    [0, ySeat], [seatR * 0.85, ySeat], [seatR, ySeat + 0.022],
    [seatR + 0.008, ySeat + seatH * 0.55], [seatR * 0.95, ySeat + seatH],
    [seatR * 0.5, ySeat + seatH + 0.006], [0, ySeat + seatH + 0.004],
  ], 40);
  add(rig, seatGeo, M.boucleCream, 'chairSeatCushion');

  // 3. 标志性拱弧围绕式羊羔绒矮靠背（高约 0.78，两端圆润收拢封闭，方便 clutter.js 搭针织衫）
  const nu = 48, nv = 24;
  const backGeo = surface((u, v, p) => {
    const endCap = Math.pow(Math.sin(u * PI), 0.32);
    const a = lerp(-PI * 0.65, PI * 0.65, u);
    const ang = a - PI / 2; // 背部集中在 -Z（即椅子的后方）
    const rCenter = 0.228;
    const archH = 0.45 + 0.55 * Math.cos(a * 0.72);
    const yBase = ySeat + seatH * 0.55 + 0.135 * archH;
    const thick = 0.036 * endCap;
    const halfH = 0.118 * archH * endCap;
    const rr = rCenter + thick * Math.cos(v * TAU);
    const yy = yBase + halfH * Math.sin(v * TAU);
    p.set(rr * Math.cos(ang), yy, rr * Math.sin(ang));
  }, nu, nv, { flip: true });
  add(rig, backGeo, M.boucleCream, 'chairBackrest');

  // 连接靠背与坐垫的双黄铜弧架
  for (const sx of [-1, 1]) {
    const st = tube([V3(sx * 0.08, ySeat + 0.02, -0.06), V3(sx * 0.11, ySeat + 0.04, -0.20), V3(sx * 0.12, ySeat + 0.15, -0.225)], 0.009, { tubular: 12, radial: 10 });
    add(rig, st, M.brass, `chairBackPost${sx}`);
  }

  rig.position.set(cx, 0, cz);
  rig.rotation.y = yaw;
  g.add(rig);

  // 记录椅背参考信息给 clutter.js 使用
  ctx.chair = { cx, cz, yaw, backTopY: 0.76, backRadius: 0.228 };
  ctx.colliders.push({ min: [cx - 0.28, 0, cz - 0.28], max: [cx + 0.28, 0.80, cz + 0.28] });
  return g;
}

// ================================================================== 女性专属梳妆区（x = 2.74..3.42, 正对 CAMS.vanity）
function buildVanityZone(ctx) {
  const { M } = ctx;
  const g = group('vanityZone');
  const Y = DESK.h + 0.0005;

  // 1. 拱形拉丝黄铜桌面梳妆镜（x = 3.24, z = 0.22，朝斜前方房心转）
  const mg = group('vanityArchMirror');
  const mW = 0.24, mH = 0.31, rArch = mW * 0.5, rim = 0.007;
  // 水磨石圆盘底座 + 细长黄铜支架
  add(mg, lathe([[0, 0], [0.068, 0], [0.072, 0.003], [0.072, 0.012], [0.068, 0.015], [0, 0.015]], 32), M.terrazzo, 'vanityMirrorBase');
  add(mg, cyl(0.006, 0.015, 0.055, 16), M.brass, 'vanityMirrorPost');

  const mPanel = group('vanityMirrorPanel');
  const strH = mH - rArch;
  const rimPts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * PI;
    rimPts.push(V3(-Math.cos(a) * rArch, strH + Math.sin(a) * rArch, 0));
  }
  const archRim = tube(rimPts, rim, { tubular: 24, radial: 10, cap: true });
  add(mPanel, merge([
    cyl(rim, 0, strH, 10).translate(-rArch, 0, 0),
    cyl(rim, 0, strH, 10).translate(rArch, 0, 0),
    cyl(rim, -rArch, rArch, 10).rotateZ(PI / 2),
    archRim,
  ]), M.brass, 'vanityMirrorFrame');

  // 背板 + 银镜面（面向局部 +Z）
  const sh = new THREE.Shape();
  sh.moveTo(-rArch + 0.004, 0.004); sh.lineTo(rArch - 0.004, 0.004); sh.lineTo(rArch - 0.004, strH);
  sh.absarc(0, strH, rArch - 0.004, 0, PI, false); sh.closePath();
  add(mPanel, new THREE.ShapeGeometry(sh, 24).rotateY(PI).translate(0, 0, -0.002), M.brass, 'vanityMirrorBack');
  const pane = add(mPanel, new THREE.ShapeGeometry(sh, 24).translate(0, 0, 0.002), mirrorMaterial(ctx, [0.96, 0.96, 0.955]), 'vanityMirrorPane', {
    gi: false,
    bakeOccluder: false,
  });
  pane.renderOrder = 2;

  mPanel.position.set(0, 0.055, 0);
  mPanel.rotation.x = -0.10; // 微仰便于照面，同时倒映清晨天光
  mg.add(mPanel);
  mg.position.set(3.24, Y, 0.22);
  mg.rotation.y = 0.26;
  g.add(mg);

  // 2. 圆角水磨石美妆托盘 + 金边（x = 3.04, z = 0.38）
  const tray = group('vanityTray');
  const tR = 0.125;
  add(tray, lathe([[0, 0.001], [tR - 0.006, 0.001], [tR, 0.004], [tR, 0.015], [tR - 0.005, 0.015], [tR - 0.008, 0.007], [0, 0.007]], 40), M.terrazzo, 'trayBody');
  add(tray, new THREE.TorusGeometry(tR - 0.002, 0.0018, 8, 40).rotateX(PI / 2).translate(0, 0.0145, 0), M.goldGloss, 'trayGoldRim', { bakeOccluder: false });
  tray.position.set(3.04, Y, 0.37);
  g.add(tray);

  const TY = Y + 0.0075;

  // 2a. 粉晶方瓶香氛（x = 2.98, z = 0.34）
  const pf1 = group('perfumePink');
  add(pf1, roundedBox(0.044, 0.062, 0.026, { r: 0.006, rs: 3 }).translate(0, 0.031, 0), M.glassPink, 'pf1Glass').renderOrder = 5;
  add(pf1, roundedBox(0.036, 0.046, 0.018, { r: 0.003, rs: 2 }).translate(0, 0.027, 0), pbr([0.92, 0.72, 0.73], 0.1, 0, { transparent: true, opacity: 0.55, bake: { ignore: true } }), 'pf1Juice').renderOrder = 4;
  add(pf1, cyl(0.007, 0.062, 0.072, 16), M.goldGloss, 'pf1Neck');
  add(pf1, new THREE.SphereGeometry(0.013, 18, 14).translate(0, 0.084, 0), M.creamLacquer, 'pf1Cap');
  pf1.position.set(2.98, TY, 0.34); pf1.rotation.y = 0.25;
  g.add(pf1);

  // 2b. 透明棱柱玻璃香水瓶（x = 3.05, z = 0.32）
  const pf2 = group('perfumeClear');
  add(pf2, lathe([[0, 0], [0.020, 0], [0.022, 0.045], [0.018, 0.052], [0, 0.052]], 24), M.glassClear, 'pf2Bottle').renderOrder = 5;
  add(pf2, cyl(0.006, 0.052, 0.062, 16), M.goldGloss, 'pf2Spray');
  add(pf2, cyl(0.010, 0.062, 0.084, 20), M.brass, 'pf2Cap');
  pf2.position.set(3.055, TY, 0.315);
  g.add(pf2);

  // 2c. 护肤面霜玻璃罐（x = 3.10, z = 0.40）+ 精华滴管瓶（x = 3.01, z = 0.43）
  add(g, merge([
    cyl(0.023, 0, 0.032, 24).translate(3.10, TY, 0.40),
    cyl(0.022, 0.032, 0.044, 24).translate(3.10, TY, 0.40),
  ]), M.ceramicCream, 'faceCreamJar');
  add(g, cyl(0.0225, 0.031, 0.034, 24).translate(3.10, TY, 0.40), M.goldGloss, 'creamGoldRing');

  add(g, merge([
    cyl(0.013, 0, 0.058, 20).translate(3.00, TY, 0.43),
    cyl(0.009, 0.058, 0.070, 16).translate(3.00, TY, 0.43),
  ]), M.ceramicBlush, 'serumBottle');
  add(g, lathe([[0, 0], [0.007, 0], [0.007, 0.018], [0, 0.022]], 16).translate(3.00, TY + 0.070, 0.43), M.creamLacquer, 'serumDropper');

  // 2d. 敞开口红 + 丝绒口红管 + 口红盖（x = 3.07, z = 0.44）
  const lip1 = group('lipstickOpen');
  add(lip1, roundedBox(0.018, 0.034, 0.018, { r: 0.002, rs: 2 }).translate(0, 0.017, 0), M.creamLacquer, 'lip1Case');
  add(lip1, cyl(0.0068, 0.034, 0.052, 18), M.goldGloss, 'lip1Tube');
  // 斜切面口红膏体
  const stick = new THREE.CylinderGeometry(0.0052, 0.0054, 0.022, 16);
  const pos = stick.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0.004) pos.setY(i, pos.getY(i) - pos.getZ(i) * 0.85);
  }
  stick.computeVertexNormals();
  add(lip1, stick.translate(0, 0.060, 0), M.lipstickRose, 'lip1Bullet', { bakeOccluder: false });
  lip1.position.set(3.065, TY, 0.435); lip1.rotation.y = -0.35;
  g.add(lip1);

  const lip2 = group('lipstickClosed');
  add(lip2, roundedBox(0.017, 0.068, 0.017, { r: 0.0025, rs: 2 }).translate(0, 0.034, 0), M.goldGloss, 'lip2GoldBody');
  lip2.position.set(3.165, Y, 0.45); lip2.rotation.z = PI / 2; lip2.rotation.y = 0.65;
  g.add(lip2);

  // 3. 奶油竖纹陶瓷化妆刷筒 + 4 支大小美妆刷（x = 2.86, z = 0.25）
  const bCup = group('makeupBrushCup');
  add(bCup, lathe([[0, 0.001], [0.032, 0.001], [0.036, 0.006], [0.037, 0.098], [0.034, 0.100], [0.032, 0.097], [0.031, 0.008], [0, 0.008]], 36), M.ceramicCream, 'brushCupBody');
  const brushes = [
    { rTop: 0.016, hHead: 0.034, hStick: 0.115, tilt: [0.18, 0.2, 0.12] },
    { rTop: 0.011, hHead: 0.026, hStick: 0.125, tilt: [-0.14, 0.5, -0.18] },
    { rTop: 0.006, hHead: 0.016, hStick: 0.130, tilt: [0.12, 1.4, -0.15] },
    { rTop: 0.005, hHead: 0.014, hStick: 0.128, tilt: [-0.16, 2.2, 0.14] },
  ];
  brushes.forEach((b, idx) => {
    const br = group(`brush${idx}`);
    add(br, cyl(0.0038, 0, b.hStick, 12, 0.0046), M.creamLacquer, `brushHandle${idx}`);
    add(br, cyl(0.0048, b.hStick, b.hStick + 0.024, 12, 0.0054), M.goldGloss, `brushFerrule${idx}`);
    add(br, lathe([[0.005, b.hStick + 0.024], [b.rTop, b.hStick + 0.024 + b.hHead * 0.6], [b.rTop * 0.65, b.hStick + 0.024 + b.hHead], [0, b.hStick + 0.024 + b.hHead]], 16), M.petalPinkFabric, `brushBristles${idx}`, { bakeOccluder: false });
    br.rotation.set(b.tilt[0], b.tilt[1], b.tilt[2]);
    br.position.set(Math.cos(idx * 1.5) * 0.010, 0.008, Math.sin(idx * 1.5) * 0.010);
    bCup.add(br);
  });
  bCup.position.set(2.86, Y, 0.25);
  g.add(bCup);

  return g;
}

// ================================================================== 右侧书桌工作区（护眼台灯 + 轻薄本 + 手账咖啡）
function buildWorkZone(ctx) {
  const { M } = ctx;
  const g = group('workZone');
  const Y = DESK.h + 0.0005;

  // 1. 弧形鹅颈奶油护眼小台灯（x = 3.92, z = 0.18，熄灭状态）
  const lp = group('deskLamp');
  add(lp, lathe([[0, 0], [0.068, 0], [0.072, 0.004], [0.070, 0.014], [0.012, 0.018], [0.009, 0.032], [0, 0.032]], 32), M.creamLacquer, 'deskLampBase');
  const pts = [V3(0, 0.028, 0), V3(0, 0.21, 0), V3(-0.02, 0.34, 0.02), V3(-0.08, 0.39, 0.05), V3(-0.14, 0.37, 0.08), V3(-0.165, 0.33, 0.10)];
  add(lp, tube(pts, 0.0052, { tubular: 36, radial: 10 }), M.brass, 'deskLampNeck');
  const end = pts[pts.length - 1];
  const shade = lathe([[0, -0.006], [0.045, -0.056], [0.049, -0.066], [0.052, -0.066], [0.048, -0.058], [0.024, -0.015], [0.012, 0]], 28)
    .rotateZ(-0.42).rotateY(-0.35).translate(end.x, end.y, end.z);
  add(lp, shade, M.sagePaint, 'deskLampHead');
  add(lp, new THREE.SphereGeometry(0.016, 14, 10).translate(end.x - 0.012, end.y - 0.036, end.z + 0.008), M.paperWarm, 'deskLampBulb', { bakeOccluder: false });
  lp.position.set(3.92, Y, 0.18);
  g.add(lp);

  // 2. 玫瑰银超薄折叠笔记本电脑（合盖或微倾放置于 x = 3.66, z = 0.42，旁放淡鼠尾草手机与无线耳机盒）
  const lap = group('laptopGroup');
  add(lap, roundedBox(0.304, 0.0095, 0.212, { r: 0.003, rs: 2 }).translate(0, 0.005, 0), M.chrome, 'laptopBase');
  add(lap, roundedBox(0.304, 0.0052, 0.212, { r: 0.0025, rs: 2 }).translate(0, 0.0125, 0), pbr([0.89, 0.85, 0.84], 0.26, 0.85), 'laptopLid');
  add(lap, cyl(0.0036, -0.11, 0.11, 12).rotateZ(PI / 2).translate(0, 0.010, -0.102), M.darkMetal, 'laptopHinge');
  lap.position.set(3.66, Y, 0.42); lap.rotation.y = -0.12;
  g.add(lap);

  // 鼠尾草绿手机与奶油无线耳机盒（x = 3.84, z = 0.56）
  add(g, roundedBox(0.072, 0.008, 0.146, { r: 0.004, rs: 2 }).rotateY(-0.2).translate(3.86, Y + 0.004, 0.55), M.sagePaint, 'deskPhone');
  add(g, roundedBox(0.058, 0.022, 0.045, { r: 0.008, rs: 3 }).translate(3.94, Y + 0.011, 0.45), M.creamLacquer, 'deskEarbudCase');

  // 3. 莫兰迪手账本 + 黄铜笔 + 奶油陶瓷马克杯（x = 3.45, z = 0.52 / 3.92, z = 0.34）
  const nbMat = pbr({ map: paintNoteAndBook(), roughness: 0.72 }, { bake: { albedo: [0.76, 0.62, 0.58] } });
  const nb = group('journalNotebook');
  add(nb, roundedBox(0.145, 0.012, 0.205, { r: 0.002, rs: 2 }).translate(0, 0.008, 0), M.paperWarm, 'nbPages');
  add(nb, roundedBox(0.148, 0.002, 0.210, { r: 0.001, rs: 1 }).translate(0, 0.015, 0), nbMat, 'nbCover');
  add(nb, cyl(0.0042, -0.068, 0.068, 12).rotateZ(PI / 2).rotateY(0.45).translate(0.01, 0.020, 0.01), M.brass, 'nbBrassPen', { bakeOccluder: false });
  nb.position.set(3.48, Y, 0.54); nb.rotation.y = 0.16;
  g.add(nb);

  // 陶瓷马克杯（燕麦拿铁杯）
  const mug = group('deskLatteMug');
  add(mug, lathe([[0, 0.001], [0.032, 0.001], [0.038, 0.008], [0.040, 0.088], [0.036, 0.088], [0.035, 0.010], [0, 0.010]], 32), M.ceramicCream, 'mugBody');
  add(mug, tube([V3(0.038, 0.070, 0), V3(0.064, 0.072, 0), V3(0.068, 0.048, 0), V3(0.060, 0.024, 0), V3(0.038, 0.024, 0)], 0.0048, { tubular: 24, radial: 10 }), M.ceramicCream, 'mugHandle');
  add(mug, new THREE.CircleGeometry(0.035, 24).rotateX(-PI / 2).translate(0, 0.066, 0), pbr([0.62, 0.44, 0.30], 0.14), 'mugLatteSurface');
  mug.position.set(3.92, Y, 0.34); mug.rotation.y = -0.8;
  g.add(mug);

  return g;
}

// ================================================================== 双层橡木壁挂搁板与墙面莫兰迪明信片拼贴
function buildShelvesAndCards(ctx, oakMat) {
  const { M } = ctx;
  const g = group('shelvesAndCards');
  const { x0, x1, d, y1, y2 } = SHELVES, T = 0.018;

  // 1. 两层奶油橡木悬浮搁板 + 哑光白铁角撑
  [y1, y2].forEach((yt, idx) => {
    add(g, boxAt(x0, yt - T, 0.0005, x1 - x0, T, d - 0.0005, { r: 0.002, rs: 2, maxEdge: 0.02 }), oakMat, `shelfBoard${idx}`);
    for (const bx of [x0 + 0.06, x1 - 0.06]) {
      add(g, merge([
        boxAt(bx - 0.011, yt - T - 0.003, 0.0005, 0.022, 0.003, 0.145, { r: 0.001 }),
        boxAt(bx - 0.011, yt - T - 0.10, 0.0005, 0.022, 0.10, 0.003, { r: 0.001 }),
      ]), M.creamLacquer, `shelfBracket${idx}`);
    }
  });

  // 注意：SHELVES.y1 的左端 x = 2.86 处已由 plants.js 放置一盆粉色蔓绿绒！所以下层从 x = 3.18 开始陈设
  const bookCols = [M.oatPaint, M.dustyRosePaint, M.sagePaint, M.creamLacquer];
  const books = [
    { x: 3.18, t: 0.024, h: 0.21, dep: 0.145, col: bookCols[0] },
    { x: 3.21, t: 0.020, h: 0.19, dep: 0.138, col: bookCols[1] },
    { x: 3.235, t: 0.028, h: 0.22, dep: 0.150, col: bookCols[2] },
    { x: 3.268, t: 0.022, h: 0.20, dep: 0.140, col: bookCols[3] },
  ];
  books.forEach((b, k) => {
    add(g, boxAt(b.x, y1, 0.015, b.t, b.h, b.dep, { r: 0.0015 }), b.col, `shelfBook${k}`);
  });
  // 斜靠书本与横向叠放小画册
  const leanBook = mesh(boxAt(0, 0, 0, 0.022, 0.205, 0.145, { r: 0.0015 }), bookCols[1], 'shelfBookLean');
  leanBook.rotation.z = -0.22; leanBook.position.set(3.33, y1, 0.02);
  g.add(leanBook);

  add(g, boxAt(3.46, y1, 0.03, 0.16, 0.020, 0.135, { r: 0.0015 }), M.oatPaint, 'shelfStackA');
  add(g, boxAt(3.47, y1 + 0.021, 0.035, 0.145, 0.016, 0.125, { r: 0.0015 }), M.dustyRosePaint, 'shelfStackB');

  // 下层右端：莫兰迪琥珀磨砂藤条香薰挥发瓶（x = 3.74）
  const dif = group('reedDiffuser');
  add(dif, lathe([[0, 0], [0.032, 0], [0.035, 0.072], [0.014, 0.088], [0.014, 0.098], [0, 0.098]], 28), M.ceramicSage, 'diffuserBottle');
  for (let rIdx = 0; rIdx < 5; rIdx++) {
    const ang = (rIdx / 5) * TAU + 0.3;
    const reed = tube([V3(0, 0.08, 0), V3(Math.cos(ang) * 0.036, 0.195, Math.sin(ang) * 0.032)], 0.0014, { tubular: 6, radial: 5 });
    add(dif, reed, oakMat, `diffuserReed${rIdx}`, { bakeOccluder: false });
  }
  dif.position.set(3.74, y1, 0.11);
  g.add(dif);

  // 2. 明信片拼贴与上层搁板小画框（使用统一的图集贴图）
  const atlas = paintDeskCardsAtlas();
  const cardMat = pbr({ map: atlas.tex, roughness: 0.80, side: THREE.DoubleSide }, { bake: { albedo: [0.76, 0.72, 0.66], twoSided: true } });

  const makeUVCard = (w, h, uvRect) => {
    const pl = new THREE.PlaneGeometry(w, h, 2, 2);
    const uv = pl.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, lerp(uvRect.u0, uvRect.u1, uv.getX(i)), lerp(uvRect.v0, uvRect.v1, uv.getY(i)));
    }
    return pl;
  };

  // 上层搁板 y2 = 1.78：小木框装饰画 + 干燥花束粉陶罐 + 扩香石膏片
  const pf = group('shelfMiniFrame');
  const fw = 0.145, fh = 0.195, fb = 0.011;
  add(pf, merge([
    boxAt(-fw * 0.5, fh - fb, 0, fw, fb, 0.014, { r: 0.001 }),
    boxAt(-fw * 0.5, 0, 0, fw, fb, 0.014, { r: 0.001 }),
    boxAt(-fw * 0.5, fb, 0, fb, fh - 2 * fb, 0.014, { r: 0.001 }),
    boxAt(fw * 0.5 - fb, fb, 0, fb, fh - 2 * fb, 0.014, { r: 0.001 }),
  ]), oakMat, 'shelfFrameBorder');
  add(pf, makeUVCard(fw - 2 * fb, fh - 2 * fb, atlas.cards[6]).translate(0, fh * 0.5, 0.008), cardMat, 'shelfFramePrint', { bakeOccluder: false });
  pf.position.set(3.04, y2, 0.045); pf.rotation.x = -0.14; pf.rotation.y = 0.08;
  g.add(pf);

  // 上层粉色小圆陶罐 + 干花枝
  const dryPot = group('shelfDryVase');
  add(dryPot, lathe([[0, 0], [0.032, 0], [0.045, 0.055], [0.018, 0.105], [0.022, 0.115], [0, 0.115]], 24), M.ceramicBlush, 'shelfVaseBody');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 0.9 - 0.5;
    add(dryPot, tube([V3(0, 0.09, 0), V3(Math.sin(a) * 0.03, 0.18, 0.015), V3(Math.sin(a) * 0.055, 0.24, 0.028)], 0.0012, { tubular: 6, radial: 5 }), M.stemGreen, `dryStem${i}`, { bakeOccluder: false });
    add(dryPot, new THREE.SphereGeometry(0.010, 8, 6).scale(0.8, 1.4, 0.8).translate(Math.sin(a) * 0.055, 0.242, 0.028), i & 1 ? M.flowerCream : M.flowerBlush, `dryTuft${i}`, { bakeOccluder: false });
  }
  dryPot.position.set(3.30, y2, 0.105);
  g.add(dryPot);

  // 墙面和纸胶带明信片组（严格设置 bakeOccluder: false 防止墙体暗环伪影）
  const wallCards = [
    { x: 2.78, y: 1.04, w: 0.115, h: 0.158, rot: -0.04, cardIdx: 0 },
    { x: 2.94, y: 1.12, w: 0.108, h: 0.148, rot: 0.035, cardIdx: 2 },
    { x: 3.10, y: 1.00, w: 0.118, h: 0.162, rot: -0.025, cardIdx: 4 },
    { x: 2.86, y: 0.86, w: 0.112, h: 0.145, rot: 0.025, cardIdx: 1 },
    { x: 3.04, y: 0.83, w: 0.105, h: 0.142, rot: 0.045, cardIdx: 3 },
    { x: 3.24, y: 0.96, w: 0.110, h: 0.152, rot: -0.03, cardIdx: 5 },
  ];
  const tapeMat = M.sagePaint;
  wallCards.forEach((wc, idx) => {
    const cg = group(`wallPostcard${idx}`);
    add(cg, makeUVCard(wc.w, wc.h, atlas.cards[wc.cardIdx]), cardMat, `postcardSheet${idx}`, { bakeOccluder: false });
    add(cg, boxAt(-0.018, wc.h * 0.5 - 0.005, 0.0004, 0.036, 0.011, 0.0005), tapeMat, `postcardTape${idx}`, { bakeOccluder: false });
    cg.position.set(wc.x, wc.y, 0.0025);
    cg.rotation.z = wc.rot;
    g.add(cg);
  });

  return g;
}

export async function build(ctx) {
  const wm = woodMaps([0.93, 0.87, 0.77], 0.14, 712, [1.5, 1.5]);
  const oakMat = pbr([1, 1, 1], 0.85, 0, {
    map: wm.map, roughnessMap: wm.roughnessMap, normalMap: wm.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55), bake: { albedo: wm.albedo },
  });

  const root = group('deskAndVanity');
  root.add(buildDeskStructure(ctx, oakMat));
  root.add(buildVanityChair(ctx));
  root.add(buildVanityZone(ctx));
  root.add(buildWorkZone(ctx));
  root.add(buildShelvesAndCards(ctx, oakMat));
  ctx.scene.add(root);
}
