// 房间建筑壳体：零 T 缝洞口墙体、32cm 窗龛、双扇带胶条五金窗、微尘双层玻璃及实时盒投影镜面材质。
import * as THREE from 'three';
import { ROOM } from './layout.js';
import { GI } from '../core/gi.js';
import { pbr } from './materials.js';
import { gridPlane, boxAt, roundedBox, cyl, tube, merge, mesh, group } from '../core/geo.js';

/** 共享顶点的严格齐缝带洞细分平面（范围 x∈[0,W], y∈[0,H]，面朝 +Z）。 */
export function holedPlane(W, H, holes = [], maxEdge = 0.05) {
  const xsSet = [0, W], ysSet = [0, H];
  for (const h of holes) {
    xsSet.push(h.x0, h.x1);
    ysSet.push(h.y0, h.y1);
  }
  const uniq = (arr) => [...new Set(arr.map((v) => Math.round(v * 1e5) / 1e5))].sort((a, b) => a - b);
  const bx = uniq(xsSet), by = uniq(ysSet);

  const expand = (breaks) => {
    const out = [breaks[0]];
    for (let i = 0; i < breaks.length - 1; i++) {
      const a = breaks[i], b = breaks[i + 1], len = b - a;
      const n = Math.max(1, Math.ceil(len / maxEdge));
      for (let k = 1; k <= n; k++) out.push(a + (len * k) / n);
    }
    return out;
  };
  const xs = expand(bx), ys = expand(by);
  const nx = xs.length, ny = ys.length;
  const pos = new Float32Array(nx * ny * 3);
  const nor = new Float32Array(nx * ny * 3);
  const uv = new Float32Array(nx * ny * 2);

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      pos[k * 3] = xs[i]; pos[k * 3 + 1] = ys[j]; pos[k * 3 + 2] = 0;
      nor[k * 3] = 0; nor[k * 3 + 1] = 0; nor[k * 3 + 2] = 1;
      uv[k * 2] = xs[i]; uv[k * 2 + 1] = ys[j];
    }
  }
  const inHole = (cx, cy) => holes.some((h) => cx > h.x0 && cx < h.x1 && cy > h.y0 && cy < h.y1);
  const idx = [];
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const cx = 0.5 * (xs[i] + xs[i + 1]);
      const cy = 0.5 * (ys[j] + ys[j + 1]);
      if (inHole(cx, cy)) continue;
      const a = j * nx + i, b = a + 1, c = a + nx + 1, d = a + nx;
      idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** 微尘+擦拭痕+真实菲涅耳畸变窗玻璃材质（不参与光线追踪遮挡）。 */
export function glassMaterial() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      envMap: { value: null },
      giBoxMin: GI.uniforms.giBoxMin,
      giBoxMax: GI.uniforms.giBoxMax,
      giProbePos: GI.uniforms.giProbePos,
    },
    vertexShader: `
      varying vec3 vW;
      varying vec2 vUv;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: `
      varying vec3 vW;
      varying vec2 vUv;
      uniform samplerCube envMap;
      uniform vec3 giBoxMin;
      uniform vec3 giBoxMax;
      uniform vec3 giProbePos;

      float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.1); return fract(p.x * p.y); }
      float n2(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
                   mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      vec3 boxProj(vec3 p, vec3 dir) {
        vec3 inv = 1.0 / mix(dir, sign(dir) * 1e-5 + vec3(1e-6), lessThan(abs(dir), vec3(1e-5)));
        vec3 r1 = (giBoxMax - p) * inv;
        vec3 r2 = (giBoxMin - p) * inv;
        vec3 rm = max(r1, r2);
        float d = min(min(rm.x, rm.y), rm.z);
        return normalize(p + dir * d - giProbePos);
      }
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        // 双层玻璃轻微鼓胀微畸变
        vec2 bow = (vUv - 0.5) * 0.012;
        vec3 N = normalize(vec3(bow.x, bow.y, 1.0));
        if (V.z < 0.0) N = -N;
        vec3 R = reflect(-V, N);
        vec3 refl = textureCube(envMap, boxProj(vW, R)).rgb;
        float cosT = clamp(dot(N, V), 0.0, 1.0);
        float fres = 0.045 + 0.38 * pow(1.0 - cosT, 5.0);

        // 框边微尘、水雾和擦拭曲线痕迹
        float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float edgeDust = smoothstep(0.14, 0.0, edge);
        float fineDust = n2(vUv * 42.0) * 0.6 + n2(vUv * 120.0) * 0.4;
        float wipe = smoothstep(0.18, 0.45, length(vUv - vec2(0.55, 0.44)));
        float haze = clamp(edgeDust * 0.045 + fineDust * 0.016 * wipe, 0.0, 0.09);

        vec3 dustCol = vec3(0.75, 0.72, 0.68);
        vec3 col = refl * fres + dustCol * haze;
        float alpha = clamp(fres * 0.85 + haze * 1.1, 0.04, 0.48);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  mat.userData.bake = { ignore: true };
  return mat;
}

/** 真实盒投影银镜材质（用于落地穿衣镜、桌面化妆镜），需由 ctx.mirrors 绑定 envMap。 */
export function mirrorMaterial(ctx, tint = [0.955, 0.962, 0.955]) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      envMap: { value: null },
      giBoxMin: GI.uniforms.giBoxMin,
      giBoxMax: GI.uniforms.giBoxMax,
      giProbePos: GI.uniforms.giProbePos,
      uTint: { value: new THREE.Color(...tint) },
    },
    vertexShader: `
      varying vec3 vW;
      varying vec3 vN;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: `
      varying vec3 vW;
      varying vec3 vN;
      uniform samplerCube envMap;
      uniform vec3 giBoxMin;
      uniform vec3 giBoxMax;
      uniform vec3 giProbePos;
      uniform vec3 uTint;

      vec3 boxProj(vec3 p, vec3 dir) {
        vec3 inv = 1.0 / mix(dir, sign(dir) * 1e-5 + vec3(1e-6), lessThan(abs(dir), vec3(1e-5)));
        vec3 r1 = (giBoxMax - p) * inv;
        vec3 r2 = (giBoxMin - p) * inv;
        vec3 rm = max(r1, r2);
        float d = min(min(rm.x, rm.y), rm.z);
        return normalize(p + dir * d - giProbePos);
      }
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, N);
        vec3 dir = boxProj(vW, R);
        vec3 refl = textureCube(envMap, dir).rgb;
        float cosT = clamp(dot(N, V), 0.0, 1.0);
        float fres = 0.89 + 0.11 * pow(1.0 - cosT, 5.0);
        gl_FragColor = vec4(refl * fres * uTint, 1.0);
      }
    `,
  });
  mat.userData.bake = { ignore: true };
  if (ctx && ctx.mirrors) ctx.mirrors.push(mat);
  return mat;
}

export function buildRoom(ctx) {
  const { M } = ctx;
  const { W, D, H, wallT: T, win: w, door } = ROOM;
  const g = group('room');

  // ---------- 主墙体、地板、顶棚（精细网格支持逐顶点柔和晨光过渡） ----------
  const floorG = gridPlane(W, D, 0.04).rotateX(-Math.PI / 2).translate(W / 2, 0, D / 2);
  g.add(mesh(floorG, M.floor, 'floor'));

  const ceilG = gridPlane(W, D, 0.06).rotateX(Math.PI / 2).translate(W / 2, H, D / 2);
  g.add(mesh(ceilG, M.ceiling, 'ceiling'));

  const frontG = holedPlane(W, H, [{ x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1 }], 0.045);
  g.add(mesh(frontG, M.wall, 'wall-front'));

  // 室外墙皮（避免窗洞光线穿透墙角与提供室外摄影背墙质感）
  const extG = holedPlane(W + 0.4, H + 0.4, [{
    x0: W + 0.2 - w.x1, x1: W + 0.2 - w.x0,
    y0: w.y0 + 0.2, y1: w.y1 + 0.2,
  }], 0.08).rotateY(Math.PI).translate(W + 0.2, -0.2, -T);
  g.add(mesh(extG, M.wallWarm, 'wall-exterior'));

  const backG = holedPlane(W, H, [], 0.05).rotateY(Math.PI).translate(W, 0, D);
  g.add(mesh(backG, M.wallWarm, 'wall-back'));

  const leftG = holedPlane(D, H, [], 0.05).rotateY(Math.PI / 2).translate(0, 0, D);
  g.add(mesh(leftG, M.wall, 'wall-left'));

  const rightG = holedPlane(D, H, [{ x0: door.z0, x1: door.z1, y0: 0, y1: door.h }], 0.05)
    .rotateY(-Math.PI / 2).translate(W, 0, 0);
  g.add(mesh(rightG, M.wall, 'wall-right'));

  // ---------- 32cm 窗洞四面内壁、窗台与硅胶美缝 ----------
  const revTop = gridPlane(w.x1 - w.x0, T, 0.035).rotateX(Math.PI / 2)
    .translate((w.x0 + w.x1) / 2, w.y1, -T / 2);
  const revLeft = gridPlane(T, w.y1 - w.y0, 0.035).rotateY(Math.PI / 2)
    .translate(w.x0, (w.y0 + w.y1) / 2, -T / 2);
  const revRight = gridPlane(T, w.y1 - w.y0, 0.035).rotateY(-Math.PI / 2)
    .translate(w.x1, (w.y0 + w.y1) / 2, -T / 2);
  g.add(mesh(revTop, M.wall, 'win-rev-top'));
  g.add(mesh(revLeft, M.wall, 'win-rev-left'));
  g.add(mesh(revRight, M.wall, 'win-rev-right'));

  // 哑光微颗粒人造石内窗台（挑出室内 +0.045，延伸至窗框）
  const sillG = boxAt(w.x0 - 0.035, w.y0 - 0.028, w.frameZ0, (w.x1 - w.x0) + 0.07, 0.032, 0.048 - w.frameZ0, {
    r: 0.004, rs: 2, maxEdge: 0.035,
  });
  g.add(mesh(sillG, M.sill, 'sill'));

  // 外窗台防雨斜板
  const extSill = boxAt(w.x0 - 0.04, w.y0 - 0.032, -T - 0.03, (w.x1 - w.x0) + 0.08, 0.024, 0.14, { r: 0.003, maxEdge: 0.05 });
  g.add(mesh(extSill, M.wallWarm, 'ext-sill'));

  // 阴角防漏光外围密封壳（只作遮挡体防止墙接缝泄漏微光，不渲染可见内部）
  const shieldParts = [
    boxAt(-0.18, -0.15, -0.02, 0.16, H + 0.3, D + 0.2), // 左外遮挡
    boxAt(W + 0.02, -0.15, -0.02, 0.16, H + 0.3, D + 0.2), // 右外遮挡
    boxAt(-0.1, H + 0.02, -0.34, W + 0.2, 0.14, D + 0.5), // 顶上遮挡
    boxAt(-0.1, -0.16, -0.34, W + 0.2, 0.14, D + 0.5), // 地板底遮挡
    boxAt(-0.1, -0.15, D + 0.02, W + 0.2, H + 0.3, 0.16), // 后墙外遮挡
  ];
  const shield = mesh(merge(shieldParts), pbr([0.04, 0.04, 0.04], 1, 0), 'light-shield');
  shield.userData.gi = false;
  g.add(shield);

  // ---------- 精致双扇铝合金/炭灰内窗、中挺、黑色胶条与拉丝黄铜执手 ----------
  const fZ0 = w.frameZ0, fZ1 = w.frameZ1, fD = fZ1 - fZ0, fW = 0.042;
  const fGeos = [
    boxAt(w.x0, w.y1 - fW, fZ0, w.x1 - w.x0, fW, fD, { r: 0.003, maxEdge: 0.04 }), // 上框
    boxAt(w.x0, w.y0, fZ0, w.x1 - w.x0, fW, fD, { r: 0.003, maxEdge: 0.04 }), // 下框
    boxAt(w.x0, w.y0, fZ0, fW, w.y1 - w.y0, fD, { r: 0.003, maxEdge: 0.04 }), // 左框
    boxAt(w.x1 - fW, w.y0, fZ0, fW, w.y1 - w.y0, fD, { r: 0.003, maxEdge: 0.04 }), // 右框
    boxAt(w.mullion - 0.026, w.y0, fZ0, 0.052, w.y1 - w.y0, fD, { r: 0.003, maxEdge: 0.04 }), // 中立挺
  ];
  g.add(mesh(merge(fGeos), M.winFrame, 'window-frame'));

  // 左右两扇窗扇内框
  const addSash = (sx0, sx1) => {
    const sw = 0.036, sy0 = w.y0 + fW - 0.004, sy1 = w.y1 - fW + 0.004;
    const sz0 = fZ0 + 0.022, sd = fD - 0.032;
    const sGeos = [
      boxAt(sx0, sy1 - sw, sz0, sx1 - sx0, sw, sd, { r: 0.0025, maxEdge: 0.04 }),
      boxAt(sx0, sy0, sz0, sx1 - sx0, sw, sd, { r: 0.0025, maxEdge: 0.04 }),
      boxAt(sx0, sy0, sz0, sw, sy1 - sy0, sd, { r: 0.0025, maxEdge: 0.04 }),
      boxAt(sx1 - sw, sy0, sz0, sw, sy1 - sy0, sd, { r: 0.0025, maxEdge: 0.04 }),
    ];
    return sGeos;
  };
  const sGeos = [
    ...addSash(w.x0 + fW - 0.004, w.mullion - 0.022),
    ...addSash(w.mullion + 0.022, w.x1 - fW + 0.004),
  ];
  g.add(mesh(merge(sGeos), M.winSash, 'window-sash'));

  // 四周黑色 EPDM 密封胶条（极细黑线勾勒建筑写实感）
  const gaskGeos = [];
  const addGasket = (gx0, gx1) => {
    const gw = 0.006, gy0 = w.y0 + 0.072, gy1 = w.y1 - 0.072, gz = w.glassZ - 0.006, gd = 0.012;
    gaskGeos.push(
      boxAt(gx0, gy1 - gw, gz, gx1 - gx0, gw, gd, { r: 0.001, maxEdge: 0.05 }),
      boxAt(gx0, gy0, gz, gx1 - gx0, gw, gd, { r: 0.001, maxEdge: 0.05 }),
      boxAt(gx0, gy0, gz, gw, gy1 - gy0, gd, { r: 0.001, maxEdge: 0.05 }),
      boxAt(gx1 - gw, gy0, gz, gw, gy1 - gy0, gd, { r: 0.001, maxEdge: 0.05 }),
    );
  };
  addGasket(w.x0 + 0.072, w.mullion - 0.056);
  addGasket(w.mullion + 0.056, w.x1 - 0.072);
  g.add(mesh(merge(gaskGeos), M.winGasket, 'window-gasket'));

  // 窗户执手（右扇内框装香槟金铜极简执手）
  const hX = w.mullion + 0.042, hY = 1.38, hZ = w.glassZ + 0.042;
  const hGeos = [
    boxAt(hX - 0.014, hY - 0.04, hZ, 0.028, 0.08, 0.012, { r: 0.003 }),
    tube([
      new THREE.Vector3(hX, hY + 0.01, hZ + 0.012),
      new THREE.Vector3(hX, hY + 0.01, hZ + 0.036),
      new THREE.Vector3(hX, hY - 0.095, hZ + 0.038),
    ], 0.007, { tubular: 18, radial: 8 }),
  ];
  g.add(mesh(merge(hGeos), M.winHandle, 'window-handle'));

  // 双扇中空玻璃（不遮挡 GI、仅作高精度反射/灰尘散射）
  const glassMat = glassMaterial();
  ctx.glass = glassMat;
  const addPane = (px0, px1, nm) => {
    const pw = px1 - px0, ph = (w.y1 - 0.076) - (w.y0 + 0.076);
    const pg = new THREE.PlaneGeometry(pw, ph, 16, 16);
    pg.translate((px0 + px1) / 2, (w.y0 + w.y1) / 2, w.glassZ);
    const pm = mesh(pg, glassMat, nm);
    pm.userData.gi = false;
    pm.userData.bakeOccluder = false;
    g.add(pm);
  };
  addPane(w.x0 + 0.074, w.mullion - 0.058, 'window-glass-l');
  addPane(w.mullion + 0.058, w.x1 - 0.074, 'window-glass-r');

  // ---------- 奶油踢脚线 ----------
  const bh = 0.078, bt = 0.014;
  const baseGeos = [
    boxAt(0, 0, 0, w.x0 - 0.002, bh, bt, { r: 0.002, maxEdge: 0.08 }),
    boxAt(w.x0 - 0.002, 0, 0, w.x1 - w.x0 + 0.004, bh, bt, { r: 0.002, maxEdge: 0.08 }),
    boxAt(w.x1 + 0.002, 0, 0, W - w.x1 - 0.002, bh, bt, { r: 0.002, maxEdge: 0.08 }),
    boxAt(0, 0, D - bt, W, bh, bt, { r: 0.002, maxEdge: 0.08 }),
    boxAt(0, 0, 0, bt, bh, D, { r: 0.002, maxEdge: 0.08 }),
    boxAt(W - bt, 0, 0, bt, bh, door.z0 - 0.04, { r: 0.002, maxEdge: 0.08 }),
    boxAt(W - bt, 0, door.z1 + 0.04, bt, bh, D - (door.z1 + 0.04), { r: 0.002, maxEdge: 0.08 }),
  ];
  g.add(mesh(merge(baseGeos), M.baseboard, 'baseboards'));

  // ---------- 右墙卧室木门、极简奶油门套与黄铜门把手 ----------
  const dfw = 0.052, dfd = 0.036;
  const dfGeos = [
    boxAt(W - 0.012, 0, door.z0 - dfw, dfd, door.h + dfw, dfw, { r: 0.003, maxEdge: 0.06 }),
    boxAt(W - 0.012, 0, door.z1, dfd, door.h + dfw, dfw, { r: 0.003, maxEdge: 0.06 }),
    boxAt(W - 0.012, door.h, door.z0 - dfw, dfd, dfw, door.z1 - door.z0 + dfw * 2, { r: 0.003, maxEdge: 0.06 }),
    // 门套内口
    boxAt(W - 0.005, door.h, door.z0, 0.14, 0.02, door.z1 - door.z0, { r: 0.002, maxEdge: 0.08 }),
    boxAt(W - 0.005, 0, door.z0 - 0.016, 0.14, door.h, 0.018, { r: 0.002, maxEdge: 0.08 }),
    boxAt(W - 0.005, 0, door.z1 - 0.002, 0.14, door.h, 0.018, { r: 0.002, maxEdge: 0.08 }),
  ];
  g.add(mesh(merge(dfGeos), M.doorFrame, 'door-frame'));

  // 门扇（略嵌入门洞内 3cm，带简约法式凹凸线框）
  const dx = W - 0.012, dw = door.z1 - door.z0 - 0.008;
  const doorGeos = [
    boxAt(dx, 0.005, door.z0 + 0.004, 0.042, door.h - 0.01, dw, { r: 0.003, maxEdge: 0.06 }),
    boxAt(dx - 0.006, 1.08, door.z0 + 0.12, 0.008, 0.76, dw - 0.24, { r: 0.002, maxEdge: 0.06 }),
    boxAt(dx - 0.006, 0.16, door.z0 + 0.12, 0.008, 0.74, dw - 0.24, { r: 0.002, maxEdge: 0.06 }),
  ];
  g.add(mesh(merge(doorGeos), M.door, 'door-leaf'));

  // 门把手（拉丝黄铜 L 型执手，位于 z0 + 0.11）
  const dhZ = door.z0 + 0.11, dhY = 1.02, dhX = dx - 0.006;
  const dhGeos = [
    cyl(0.025, -0.004, 0.005, 18).rotateZ(Math.PI / 2).translate(dhX, dhY, dhZ),
    tube([
      new THREE.Vector3(dhX, dhY, dhZ),
      new THREE.Vector3(dhX - 0.042, dhY, dhZ),
      new THREE.Vector3(dhX - 0.044, dhY, dhZ + 0.11),
    ], 0.008, { tubular: 14, radial: 8 }),
  ];
  g.add(mesh(merge(dhGeos), M.brass, 'door-handle'));

  // ---------- 墙壁奶油开关面板与插座 ----------
  const addSwitch = (x, y, z, rotY = 0) => {
    const sw = group('switch');
    const sg = [
      roundedBox(0.086, 0.086, 0.010, { r: 0.003, maxEdge: 0.04 }),
      boxAt(-0.024, -0.022, 0.004, 0.048, 0.044, 0.008, { r: 0.002, maxEdge: 0.04 }),
    ];
    const m = mesh(merge(sg), M.switchFace, 'switch-plate');
    sw.add(m);
    sw.rotation.y = rotY;
    sw.position.set(x, y, z);
    g.add(sw);
  };
  addSwitch(W - 0.004, 1.18, door.z0 - 0.16, -Math.PI / 2); // 门旁主灯开关
  addSwitch(1.54, 0.66, D - 0.004, Math.PI); // 床头壁面双开插座
  addSwitch(2.60, 0.34, 0.004, 0); // 书桌旁地脚电源插座

  // 配置 Bake 窗口传送口、室内部区域及包围盒
  ctx.bake.portal = {
    x0: w.x0,
    x1: w.x1,
    y0: w.y0,
    y1: w.y1,
    z: 0,
    area: (w.x1 - w.x0) * (w.y1 - w.y0),
  };
  ctx.bake.room = [0.0005, 0.0005, 0.0005, W - 0.0005, H - 0.0005, D - 0.0005];
  ctx.roomBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(W, H, D));
  ctx.scene.add(g);
  return g;
}
