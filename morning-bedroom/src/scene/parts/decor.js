// 女性卧室浪漫软装：右墙极简橡木黄铜落地衣帽架（含鼠尾草连衣裙/奶油外套/围巾/编织包）、衣柜旁棉绳脏衣篮与华夫格浴巾、床头串灯拍立得照片、软木留言板。
import * as THREE from 'three';
import { COAT_RACK, WARDROBE, NIGHTSTAND } from '../layout.js';
import { pbr, fabric, sc, woodMaps } from '../materials.js';
import { RNG, clamp, lerp, smoothstep, fbm2, vnoise2 } from '../../core/rng.js';
import { makeCanvas, field, normalTex, canvasTex, avgColor } from '../../core/tex.js';
import { boxAt, roundedBox, gridPlane, tube, lathe, cyl, merge, surface, mesh, group } from '../../core/geo.js';

export const order = 6;
export const label = '衣帽架、编织篮、灯串照片与软木板';

const PI = Math.PI;
const TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function add(parent, geo, mat, name, opts = {}) {
  const m = mesh(geo, mat, name);
  if (opts.gi !== undefined) m.userData.gi = opts.gi;
  if (opts.bakeOccluder !== undefined) m.userData.bakeOccluder = opts.bakeOccluder;
  parent.add(m);
  return m;
}

function c2d(c) { return c.getContext('2d', { willReadFrequently: true }); }

// ================================================================== 程序化华夫格、绳编法线及照片墙/软木板纸片纹理
function ropeNormalTex() {
  const N = 256, S = 8;
  const H = field(N, N, (u, v) => {
    const row = Math.sin(v * PI * S * 2);
    const twist = Math.sin((u * 14 + v * S) * TAU) * 0.42;
    const fine = (vnoise2(u * 64, v * 64, 17, 64) - 0.5) * 0.2;
    return 0.5 + 0.35 * Math.max(-0.4, row) + twist * 0.25 + fine;
  });
  return normalTex(H, N, N, 3.0);
}

function waffleNormalTex() {
  const N = 256, C = 18;
  const H = field(N, N, (u, v) => {
    const fx = (u * C) % 1, fy = (v * C) % 1;
    const dx = Math.abs(fx - 0.5) * 2, dy = Math.abs(fy - 0.5) * 2;
    return Math.max(Math.pow(dx, 2.0), Math.pow(dy, 2.0)) + (vnoise2(u * 80, v * 80, 5, 80) - 0.5) * 0.22;
  });
  return normalTex(H, N, N, 2.8);
}

function paintPolaroidsAtlas() {
  const CW = 160, CH = 196, n = 5;
  const cv = makeCanvas(CW * n, CH), c = c2d(cv);
  const r = new RNG(917);
  for (let k = 0; k < n; k++) {
    const x0 = k * CW, m = 14, ix = x0 + m, iy = m, iw = CW - 2 * m, ih = CW - 2 * m;
    c.fillStyle = '#faf6ee'; c.fillRect(x0, 0, CW, CH);
    c.save(); c.beginPath(); c.rect(ix, iy, iw, ih); c.clip();
    const grad = (a, b) => { const g = c.createLinearGradient(0, iy, 0, iy + ih); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
    if (k === 0) {
      c.fillStyle = grad('#d9c8c4', '#f6e3d3'); c.fillRect(ix, iy, iw, ih);
      c.fillStyle = '#fff5e6'; c.beginPath(); c.arc(ix + iw * 0.68, iy + ih * 0.42, 16, 0, TAU); c.fill();
      c.fillStyle = '#8b9b96'; c.fillRect(ix, iy + ih * 0.68, iw, ih);
    } else if (k === 1) {
      c.fillStyle = grad('#e4eadf', '#b4c5b2'); c.fillRect(ix, iy, iw, ih);
      for (let q = 0; q < 7; q++) {
        c.fillStyle = q & 1 ? '#5e6f5d' : '#7f937d';
        c.fillRect(ix + r.range(10, iw - 18), iy + ih * 0.25, r.range(5, 11), ih * 0.75);
      }
    } else if (k === 2) {
      c.fillStyle = '#f3e9e4'; c.fillRect(ix, iy, iw, ih);
      c.fillStyle = '#d9ada8'; c.beginPath(); c.arc(ix + iw * 0.5, iy + ih * 0.45, 28, 0, TAU); c.fill();
      c.fillStyle = '#829584'; c.fillRect(ix + iw * 0.48, iy + ih * 0.65, 4, ih * 0.35);
    } else if (k === 3) {
      c.fillStyle = grad('#ccd7de', '#f2e0d2'); c.fillRect(ix, iy, iw, ih);
      c.fillStyle = '#9aa8b3'; c.beginPath(); c.moveTo(ix, iy + ih); c.lineTo(ix + iw * 0.4, iy + ih * 0.52); c.lineTo(ix + iw, iy + ih * 0.85); c.lineTo(ix + iw, iy + ih); c.fill();
    } else {
      c.fillStyle = '#e9e0d3'; c.fillRect(ix, iy, iw, ih);
      c.fillStyle = '#6c5848'; c.beginPath(); c.arc(ix + iw * 0.5, iy + ih * 0.52, 26, 0, TAU); c.fill();
      c.fillStyle = '#efe3d2'; c.beginPath(); c.arc(ix + iw * 0.5, iy + ih * 0.52, 20, 0, TAU); c.fill();
      c.fillStyle = '#9c7858'; c.beginPath(); c.arc(ix + iw * 0.5, iy + ih * 0.52, 17, 0, TAU); c.fill();
    }
    c.fillStyle = 'rgba(255,244,230,0.09)'; c.fillRect(ix, iy, iw, ih);
    c.restore();
    // 底下复古手写标注线条
    c.fillStyle = '#9c9288'; c.fillRect(x0 + 28, CH - 24, 52, 2);
  }
  const data = c.getImageData(0, 0, CW * n, CH).data;
  return { tex: canvasTex(cv, { srgb: true, wrap: false }), n, avg: avgColor(data) };
}

function paintPinboardCards() {
  const cv = makeCanvas(512, 384), c = c2d(cv);
  c.fillStyle = '#f6f1e8'; c.fillRect(0, 0, 512, 384);
  const drawBox = (x, y, w, h, fn) => {
    c.fillStyle = '#fcf9f2'; c.fillRect(x, y, w, h);
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y);
    fn(c, w, h); c.restore();
  };
  drawBox(16, 16, 220, 160, (ctx, w, h) => {
    ctx.fillStyle = '#dce4db'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#536455'; ctx.font = 'italic 24px Georgia, serif'; ctx.fillText('Morning Notes', 22, 46);
    ctx.fillStyle = '#737c73'; ctx.font = '14px Georgia, serif';
    ctx.fillText('• open windows for breeze', 22, 86);
    ctx.fillText('• fresh freesias & tea', 22, 114);
  });
  drawBox(264, 16, 228, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f2deda'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8928d'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.45, 42, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'italic 18px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Lille Studio', w * 0.5, h * 0.85);
  });
  drawBox(16, 200, 220, 168, (ctx, w, h) => {
    ctx.fillStyle = '#f5ede2'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6c5a4c'; ctx.lineWidth = 2; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#4a3d34'; ctx.font = '700 22px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('NOVEMBER', w * 0.5, 48);
    ctx.font = '14px monospace'; ctx.fillText('12  13  14  15  16', w * 0.5, 92);
    ctx.fillText('19  20  21  22  23', w * 0.5, 118);
  });
  drawBox(264, 200, 228, 168, (ctx, w, h) => {
    ctx.fillStyle = '#e5ece8'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#697e70'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.48, 38, 56, 0.25, 0, TAU); ctx.fill();
  });
  return {
    tex: canvasTex(cv, { srgb: true, wrap: false }),
    rects: [
      { u0: 16 / 512, u1: 236 / 512, v0: 1 - 176 / 384, v1: 1 - 16 / 384 },
      { u0: 264 / 512, u1: 492 / 512, v0: 1 - 176 / 384, v1: 1 - 16 / 384 },
      { u0: 16 / 512, u1: 236 / 512, v0: 1 - 368 / 384, v1: 1 - 200 / 384 },
      { u0: 264 / 512, u1: 492 / 512, v0: 1 - 368 / 384, v1: 1 - 200 / 384 },
    ],
  };
}

// ================================================================== 右墙极简奶油橡木+黄铜落地衣帽架（含连衣裙/风衣/围巾/手提篮）
function buildCoatRack(root, oakMat, ctx) {
  const { M } = ctx;
  const { x0, x1, z0, z1, h } = COAT_RACK;
  const xc = (x0 + x1) * 0.5, hw = (x1 - x0) * 0.44;
  const g = group('coatRack');

  // 1. A字形奶油橡木侧立柱架 + 下层置物搁条 + 顶部拉丝黄铜横杆
  const rackGeos = [];
  for (const zLeg of [z0 + 0.04, z1 - 0.04]) {
    const legTopZ = lerp(zLeg, (z0 + z1) * 0.5, 0.06);
    rackGeos.push(
      tube([V3(xc - hw, 0.01, zLeg), V3(xc - hw * 0.35, h - 0.02, legTopZ)], 0.012, { tubular: 8, radial: 12 }),
      tube([V3(xc + hw, 0.01, zLeg), V3(xc + hw * 0.35, h - 0.02, legTopZ)], 0.012, { tubular: 8, radial: 12 }),
      boxAt(xc - hw + 0.01, 0.19, zLeg - 0.01, hw * 2 - 0.02, 0.018, 0.02, { r: 0.002 }),
    );
  }
  // 下层木质百叶条搁板（y = 0.21）
  for (let s = -2; s <= 2; s++) {
    const bx = xc + s * (hw * 0.28);
    rackGeos.push(boxAt(bx - 0.014, 0.208, z0 + 0.03, 0.028, 0.014, (z1 - z0) - 0.06, { r: 0.002 }));
  }
  add(g, merge(rackGeos), oakMat, 'coatRackOakFrame');

  // 顶部拉丝黄铜横衣杆（沿 Z 方向，y = h - 0.05 = 1.57）
  const barY = h - 0.05;
  add(g, merge([
    cyl(0.011, z0 - 0.02, z1 + 0.02, 20).rotateX(PI / 2).translate(xc, barY, 0),
    new THREE.SphereGeometry(0.015, 14, 12).translate(xc, barY, z0 - 0.02),
    new THREE.SphereGeometry(0.015, 14, 12).translate(xc, barY, z1 + 0.02),
  ]), M.brass, 'coatRackBrassRod');

  // 原木衣架辅助函数（挂在 zPos 处，肩宽沿 X 方向）
  const buildHanger = (zPos, ry = 0) => {
    const hg = group('woodHanger');
    const hook = tube([V3(0, 0.008, 0), V3(0, -0.02, 0.012), V3(0, -0.045, 0)], 0.0022, { tubular: 12, radial: 6 });
    add(hg, hook, M.brass, 'hangerHook', { bakeOccluder: false });
    const bar = tube([V3(-0.185, -0.105, 0), V3(-0.08, -0.062, 0), V3(0, -0.048, 0), V3(0.08, -0.062, 0), V3(0.185, -0.105, 0)], 0.007, { tubular: 20, radial: 8 });
    add(hg, bar, oakMat, 'hangerWood');
    hg.position.set(xc, barY, zPos);
    hg.rotation.y = ry;
    return hg;
  };

  // 2. 鼠尾草绿法式亚麻泡泡袖连衣裙（z = 2.24）
  g.add(buildHanger(2.24, 0.06));
  {
    const dress = group('sageLinenDress');
    const L = 0.96, waistT = 0.34, yTop = barY - 0.052;
    const nu = 44, nv = 40;
    const bodyGeo = surface((u, v, p) => {
      const a = u * TAU;
      const hwX = lerp(0.145, 0.115, smoothstep(0, waistT, v)) + 0.14 * smoothstep(waistT, 1.0, v);
      const hdZ = lerp(0.036, 0.028, smoothstep(0, waistT, v)) + 0.035 * smoothstep(waistT, 1.0, v);
      const fold = 0.012 * smoothstep(waistT * 0.85, 1.0, v) * Math.sin(a * 7 + v * 3);
      const xx = (hwX + fold * Math.cos(a)) * Math.cos(a);
      const zz = (hdZ + fold * Math.sin(a)) * Math.sin(a);
      const yy = yTop - L * v - 0.018 * (1 - Math.abs(Math.cos(a))) * smoothstep(0, 0.15, v);
      p.set(xx, yy, zz);
    }, nu, nv, { closedU: true });
    add(dress, bodyGeo, M.sageLinen, 'dressBody');

    // 泡泡短/七分袖
    for (const sx of [-1, 1]) {
      const sleevePts = [V3(sx * 0.14, yTop - 0.05, 0), V3(sx * 0.21, yTop - 0.16, 0.01 * sx), V3(sx * 0.22, yTop - 0.36, 0.015 * sx)];
      add(dress, tube(sleevePts, (t) => 0.044 * (1 - 0.28 * t) * (1 + 0.2 * Math.sin(t * PI)), { tubular: 14, radial: 14 }), M.sageLinen, `dressSleeve${sx}`);
    }
    dress.position.set(xc, 0, 2.24); dress.rotation.y = 0.06;
    g.add(dress);
  }

  // 3. 奶油燕麦针织薄外套（z = 2.48）
  g.add(buildHanger(2.48, -0.05));
  {
    const coat = group('creamShortCoat');
    const L = 0.68, yTop = barY - 0.052;
    const bodyGeo = surface((u, v, p) => {
      const a = lerp(-PI * 0.85, PI * 0.85, u); // 前襟自然留出一丝微敞开口
      const hwX = lerp(0.165, 0.195, v);
      const hdZ = lerp(0.042, 0.052, v) + 0.008 * Math.cos(u * PI * 6) * v;
      p.set(hwX * Math.sin(a), yTop - L * v, hdZ * Math.cos(a));
    }, 36, 28, { flip: true });
    add(coat, bodyGeo, M.oatmealLinen, 'coatBody');
    for (const sx of [-1, 1]) {
      const sp = [V3(sx * 0.16, yTop - 0.05, 0), V3(sx * 0.22, yTop - 0.22, 0), V3(sx * 0.21, yTop - 0.48, 0.02)];
      add(coat, tube(sp, (t) => lerp(0.048, 0.036, t), { tubular: 14, radial: 12 }), M.oatmealLinen, `coatSleeve${sx}`);
    }
    coat.position.set(xc, 0, 2.48); coat.rotation.y = -0.05;
    g.add(coat);
  }

  // 4. 搭挂在黄铜杆末端的藕粉羊毛流苏围巾（z = 2.70）
  {
    const scG = group('hangingScarf');
    const scarfGeo = surface((u, v, p) => {
      const q = (u - 0.5) * 0.14;
      const hang = v * 0.95;
      const loop = hang < 0.08 ? Math.sin((hang / 0.08) * PI) * 0.022 : 0;
      const fold = 0.008 * Math.sin(u * PI * 3 + v * 5) * smoothstep(0.08, 0.4, hang);
      const sway = (u - 0.5) * 0.02 * v;
      p.set(xc + lerp(-0.024, 0.024, Math.cos(hang * 2) * 0.5 + 0.5) + (hang > 0.1 ? (Math.sin(v * 20) * 0.004) : 0) + (q > 0 ? 0.015 : -0.015), barY + 0.016 - hang * 0.72 + loop, 2.70 + q + fold + sway);
    }, 18, 36);
    add(scG, scarfGeo, M.knitRose, 'blushScarfDrape');
    g.add(scG);
  }

  // 5. 底层搁架上的奶油草编包 + 圆帽盒（x = 4.52, y = 0.224）
  const bag = group('wovenToteFloor');
  add(bag, roundedBox(0.11, 0.18, 0.24, { r: 0.025, rs: 3 }).translate(0, 0.09, 0), M.ropeMat, 'floorBagBody');
  add(bag, new THREE.TorusGeometry(0.055, 0.006, 8, 20, PI).translate(0, 0.175, 0).rotateY(PI / 2), M.oatPaint, 'floorBagHandle');
  bag.position.set(xc, 0.222, 2.24); bag.rotation.y = 0.15;
  g.add(bag);

  add(g, cyl(0.115, 0.222, 0.34, 28), M.creamLacquer, 'hatBoxBase');
  add(g, cyl(0.122, 0.325, 0.355, 28), M.dustyRosePaint, 'hatBoxLid');
  g.getObjectByName('hatBoxBase').position.set(xc - 0.02, 0, 2.58);
  g.getObjectByName('hatBoxLid').position.set(xc - 0.02, 0, 2.58);

  ctx.colliders.push({ min: [x0, 0, z0], max: [x1, h, z1] });
  root.add(g);
}

// ================================================================== 衣柜旁双色棉绳脏衣收纳篮 + 柔粉华夫格浴巾
function buildHamper(root, ctx) {
  const { M } = ctx;
  const cx = 3.84, cz = 3.68, H = 0.42, R0 = 0.16, R1 = 0.195;
  const ropeNorm = ropeNormalTex(); ropeNorm.repeat.set(6, 4);
  const ropeMat = fabric([0.92, 0.885, 0.825], [0.46, 0.42, 0.36], {
    roughness: 0.94, normalMap: ropeNorm, normalScale: new THREE.Vector2(1.2, 1.2), trans: 0.10,
  });

  const wob = (a, y) => 1 + (y / H) * (0.03 * Math.cos(2 * a + 0.6) + 0.015 * Math.cos(3 * a + 1.8));
  const basketWall = surface((u, v, p) => {
    const a = u * TAU;
    const isInner = v > 0.52;
    const t = isInner ? lerp(1, 0, (v - 0.52) / 0.48) : clamp(v / 0.48, 0, 1);
    const lip = (v >= 0.48 && v <= 0.52) ? 0.008 * Math.sin(((v - 0.48) / 0.04) * PI) : 0;
    const y = clamp(t * H + lip, 0.002, H + 0.01);
    const rr = (lerp(R0, R1, t) - (isInner ? 0.012 : 0)) * wob(a, y);
    p.set(cx + rr * Math.cos(a), y, cz + rr * Math.sin(a));
  }, 56, 32, { closedU: true });
  add(root, basketWall, ropeMat, 'hamperBody');

  // 篮底盘与鼓起织物堆
  add(root, cyl(R0 - 0.015, 0.002, 0.025, 28).translate(cx, 0, cz), ropeMat, 'hamperBottom');
  const laundryGeo = surface((u, v, p) => {
    const a = u * TAU, r = (R1 - 0.025) * v;
    const y = H - 0.08 + 0.065 * fbm2(r * Math.cos(a) * 6 + 2, r * Math.sin(a) * 6 + 5, { oct: 3, seed: 37 }) - 0.04 * v * v;
    p.set(cx + r * Math.cos(a), y, cz + r * Math.sin(a));
  }, 36, 14, { closedU: true });
  add(root, laundryGeo, M.bedSheet, 'hamperLaundry');

  // 双棉绳环提手
  for (const a0 of [PI * 0.5 + 0.15, -PI * 0.5 + 0.15]) {
    const hPts = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, a = a0 + (t - 0.5) * 0.58;
      const y = H - 0.07 + 0.115 * Math.pow(Math.sin(t * PI), 0.78);
      const r = lerp(R0, R1, clamp(y / H, 0, 1)) * wob(a, H) + 0.008;
      hPts.push(V3(cx + r * Math.cos(a), y, cz + r * Math.sin(a)));
    }
    add(root, tube(hPts, 0.008, { tubular: 16, radial: 8 }), ropeMat, 'hamperHandle');
  }

  // 搭在篮边朝房内(-Z / -X)一侧的柔藕粉华夫格浴巾
  const wNorm = waffleNormalTex(); wNorm.repeat.set(3.5, 3.5);
  const towelMat = fabric([0.87, 0.75, 0.74], [0.5, 0.38, 0.37], {
    roughness: 0.96, normalMap: wNorm, normalScale: new THREE.Vector2(1.0, 1.0), trans: 0.2,
  });
  const towelGeo = surface((u, v, p) => {
    const q = u * 2 - 1, s = v * 0.44;
    const aCenter = -PI * 0.65;
    let rho, y;
    if (s < 0.14) { rho = -0.02 - 0.1 * (0.14 - s); y = H - 0.006 - (0.14 - s); }
    else if (s < 0.19) { const th = PI - ((s - 0.14) / 0.05) * PI; rho = 0.02 * Math.cos(th); y = H - 0.006 + 0.02 * Math.sin(th); }
    else {
      const d = s - 0.19;
      rho = 0.022 + 0.028 * d + 0.015 * smoothstep(0, 0.1, d) * (0.8 + 0.5 * Math.cos(q * 2.2 * PI + 0.6));
      y = H - 0.006 - d;
    }
    const a = aCenter + q * 0.78, r = R1 + rho;
    p.set(cx + r * Math.cos(a), y, cz + r * Math.sin(a));
  }, 30, 36);
  add(root, towelGeo, towelMat, 'hamperWaffleTowel');

  ctx.colliders.push({ min: [cx - R1 - 0.02, 0, cz - R1 - 0.02], max: [cx + R1 + 0.02, H + 0.08, cz + R1 + 0.02] });
}

// ================================================================== 床头后墙串灯与拍立得拍照片墙（z = 3.992，全员 bakeOccluder: false）
function buildFairyLights(root, oakMat, ctx) {
  const { M } = ctx;
  const ZW = 3.992, r = new RNG(4407);
  const anchors = [[0.18, 2.08], [0.58, 2.15], [1.02, 2.13], [1.46, 2.07]];
  const pts = [V3(0.16, 1.68, ZW), V3(0.17, 1.88, ZW)];
  for (let k = 0; k < anchors.length; k++) {
    const [x0, y0] = anchors[k];
    pts.push(V3(x0, y0, ZW));
    if (k === anchors.length - 1) break;
    const [x1, y1] = anchors[k + 1], sag = r.range(0.075, 0.105);
    for (let q = 1; q < 6; q++) {
      const t = q / 6;
      pts.push(V3(lerp(x0, x1, t), lerp(y0, y1, t) - sag * 4 * t * (1 - t), ZW - 0.002 * Math.sin(PI * t)));
    }
  }
  pts.push(V3(1.50, 1.92, ZW), V3(1.51, 1.78, ZW));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength();

  const wireGeos = [tube(pts, 0.001, { tubular: 160, radial: 5, curve })];
  const bulbGeos = [], pegGeos = [], photoGeos = [], P = V3();
  const ph = paintPolaroidsAtlas();
  const cw = 0.096, ch = 0.118, STEP = 0.105, photoAt = [1, 4, 6, 9, 11];
  let nb = 0, np = 0;

  for (let s = 0.42; s < len - 0.18; s += STEP, nb++) {
    curve.getPointAt(s / len, P);
    bulbGeos.push(new THREE.SphereGeometry(0.0115, 10, 8).translate(P.x, P.y - 0.014, P.z - 0.003));
    wireGeos.push(cyl(0.003, -0.006, 0, 8).translate(P.x, P.y, P.z - 0.001));
    if (!photoAt.includes(nb) || np >= ph.n) continue;

    curve.getPointAt((s + STEP * 0.5) / len, P);
    const tilt = r.range(-0.08, 0.08);
    const g = gridPlane(cw, ch, 0.04);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (np + uv.getX(i) / cw) / ph.n, uv.getY(i) / ch);
      pos.setZ(i, 0.003 * (pos.getX(i) / cw) ** 2 * 4);
    }
    g.computeVertexNormals();
    photoGeos.push(g.translate(0, -ch * 0.5 - 0.004, 0).rotateY(PI).rotateZ(tilt).translate(P.x, P.y, ZW - 0.004));
    pegGeos.push(roundedBox(0.0065, 0.022, 0.005, { r: 0.001, rs: 1 }).translate(0, -0.006, 0).rotateZ(tilt).translate(P.x, P.y, ZW - 0.005));
    np++;
  }
  const clips = anchors.map(([x, y]) => roundedBox(0.012, 0.016, 0.004, { r: 0.002 }).translate(x, y, ZW - 0.001));

  add(root, merge(wireGeos), M.creamLacquer, 'fairyLightWire', { bakeOccluder: false });
  add(root, merge(bulbGeos), M.pearl, 'fairyLightBulbs', { bakeOccluder: false });
  add(root, merge(clips), M.creamLacquer, 'fairyLightClips', { bakeOccluder: false });
  add(root, merge(pegGeos), oakMat, 'photoPegs', { bakeOccluder: false });
  const photoMat = pbr({ map: ph.tex, roughness: 0.58, side: THREE.DoubleSide }, { bake: { albedo: ph.avg, twoSided: true } });
  add(root, merge(photoGeos), photoMat, 'polaroidPhotos', { bakeOccluder: false });
}

// ================================================================== 后墙床头柜上方奶油木框软木留言板
function buildCorkPinboard(root, oakMat, ctx) {
  const { M } = ctx;
  const cx = 1.88, cy = 1.44, zWall = 3.994;
  const w = 0.54, h = 0.40, rw = 0.018, d = 0.016;
  const board = group('corkPinboard');

  const frame = merge([
    boxAt(-w * 0.5, h * 0.5 - rw, -d, w, rw, d, { r: 0.002 }),
    boxAt(-w * 0.5, -h * 0.5, -d, w, rw, d, { r: 0.002 }),
    boxAt(-w * 0.5, -h * 0.5 + rw, -d, rw, h - 2 * rw, d, { r: 0.002 }),
    boxAt(w * 0.5 - rw, -h * 0.5 + rw, -d, rw, h - 2 * rw, d, { r: 0.002 }),
  ]);
  add(board, frame, oakMat, 'pinboardFrame', { bakeOccluder: false });
  add(board, boxAt(-w * 0.5 + rw, -h * 0.5 + rw, -d * 0.5, w - 2 * rw, h - 2 * rw, d * 0.45, { r: 0.001 }), M.cork, 'pinboardCork', { bakeOccluder: false });

  const pc = paintPinboardCards();
  const cardMat = pbr({ map: pc.tex, roughness: 0.78, side: THREE.DoubleSide }, { bake: { albedo: [0.76, 0.72, 0.66], twoSided: true } });
  const pins = [
    { dx: -0.11, dy: 0.08, cw: 0.16, ch: 0.115, rz: 0.05, rect: pc.rects[0], pinCol: M.brass },
    { dx: 0.11, dy: 0.075, cw: 0.15, ch: 0.11, rz: -0.06, rect: pc.rects[1], pinCol: M.dustyRosePaint },
    { dx: -0.10, dy: -0.07, cw: 0.155, ch: 0.12, rz: -0.04, rect: pc.rects[2], pinCol: M.sagePaint },
    { dx: 0.12, dy: -0.065, cw: 0.145, ch: 0.11, rz: 0.07, rect: pc.rects[3], pinCol: M.brass },
  ];
  pins.forEach((p, idx) => {
    const pl = new THREE.PlaneGeometry(p.cw, p.ch).rotateY(PI);
    const uv = pl.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, lerp(p.rect.u0, p.rect.u1, uv.getX(i)), lerp(p.rect.v0, p.rect.v1, uv.getY(i)));
    }
    const cardM = mesh(pl, cardMat, `pinCard${idx}`);
    cardM.position.set(p.dx, p.dy, -d * 0.55 - 0.002 * idx);
    cardM.rotation.z = p.rz;
    cardM.userData.bakeOccluder = false;
    board.add(cardM);

    const pinHead = mesh(new THREE.SphereGeometry(0.0042, 10, 8), p.pinCol, `pinThumbtack${idx}`);
    pinHead.position.set(p.dx, p.dy + p.ch * 0.38, -d * 0.55 - 0.005);
    pinHead.userData.bakeOccluder = false;
    board.add(pinHead);
  });

  board.position.set(cx, cy, zWall);
  root.add(board);
}

export async function build(ctx) {
  const wm = woodMaps([0.92, 0.85, 0.74], 0.14, 519, [1.4, 1.4]);
  const oakMat = pbr([1, 1, 1], 0.84, 0, {
    map: wm.map, roughnessMap: wm.roughnessMap, normalMap: wm.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5), bake: { albedo: wm.albedo },
  });

  const root = group('decor');
  buildCoatRack(root, oakMat, ctx);
  buildHamper(root, ctx);
  buildFairyLights(root, oakMat, ctx);
  buildCorkPinboard(root, oakMat, ctx);
  ctx.scene.add(root);
}
