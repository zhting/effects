// 卧室场景总装配入口：依次创建天空、材质、建筑壳体并按固定顺序加载 src/scene/parts/*.js 模块。
import * as THREE from 'three';
import { SKY, addSky } from './sky.js';
import { makeMaterials } from './materials.js';
import { buildRoom } from './room.js';
import { RNG } from '../core/rng.js';

const PART_MODS = import.meta.glob('./parts/*.js', { eager: true });

export async function buildScene(onProgress = () => {}) {
  const scene = new THREE.Scene();
  const M = makeMaterials();
  const ctx = {
    scene,
    M,
    rng: new RNG(20260702),
    colliders: [],
    animated: [],
    mirrors: [],
    glass: null,
    bake: {
      sky: SKY,
      maxDepth: 9,
    },
    roomBox: null,
  };

  onProgress('晨光天空');
  addSky(scene);

  onProgress('奶油墙面与结构');
  buildRoom(ctx);

  const parts = Object.values(PART_MODS)
    .filter((m) => typeof m.build === 'function')
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  for (const p of parts) {
    if (p.label) onProgress(p.label);
    await p.build(ctx);
  }

  return { scene, ctx };
}
