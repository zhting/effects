// 解析晨光穹顶着色器与 CPU 路径追踪天空参数（奶油莫兰迪柔和天光 + 微曦淡紫粉朝霞）。
import * as THREE from 'three';
import { GI } from '../core/gi.js';

const glow = new THREE.Vector3(-0.34, 0.19, -0.92).normalize();

export const SKY = {
  // 清晨淡天蓝天顶到柔暖奶杏地平线的线性辐射强度
  zenith: [0.34, 0.46, 0.72],
  horizon: [0.96, 0.90, 0.88],
  ground: [0.12, 0.12, 0.11],
  glow: [0.46, 0.34, 0.25],
  glowDir: [glow.x, glow.y, glow.z],
};

const VERT = `
varying vec3 vDir;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vDir = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = `
varying vec3 vDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uGlow;
uniform vec3 uGlowDir;
uniform float uExt;

float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * n2(p);
    p = rot * p * 2.05;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 d = normalize(vDir);
  vec3 col;
  if (d.y >= 0.0) {
    float t = sqrt(d.y);
    float g = max(0.0, dot(d, uGlowDir));
    col = mix(uHorizon, uZenith, t) + uGlow * (g * g);

    // 高层散射轻薄晨云
    vec2 uv = d.xz / (d.y + 0.22) * 1.45;
    float c1 = fbm(uv + vec2(1.7, 3.2));
    float c2 = fbm(uv * 2.3 - vec2(4.1, 0.9));
    float cl = smoothstep(0.47, 0.78, c1 * 0.7 + c2 * 0.3) * smoothstep(0.02, 0.26, d.y);
    vec3 cloudLit = uHorizon * 1.18 + uGlow * (0.65 + 0.55 * g);
    vec3 cloudShd = mix(uZenith * 1.05, uHorizon * 0.88, 0.55);
    col = mix(col, mix(cloudShd, cloudLit, smoothstep(0.38, 0.72, c2)), cl * 0.42);
  } else {
    float t = clamp(-d.y * 4.0, 0.0, 1.0);
    col = mix(uHorizon * 0.65, uGround, t);
  }
  gl_FragColor = vec4(col * uExt * 0.45, 1.0);
}
`;

export function addSky(scene) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(...SKY.zenith) },
      uHorizon: { value: new THREE.Color(...SKY.horizon) },
      uGround: { value: new THREE.Color(...SKY.ground) },
      uGlow: { value: new THREE.Color(...SKY.glow) },
      uGlowDir: { value: new THREE.Vector3(...SKY.glowDir) },
      uExt: GI.uniforms.giExt,
    },
  });
  mat.userData.bake = { ignore: true };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(220, 48, 24), mat);
  dome.name = 'sky-dome';
  dome.userData.gi = false;
  dome.userData.bakeOccluder = false;
  dome.frustumCulled = false;
  scene.add(dome);
  return dome;
}
