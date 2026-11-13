// 卧室房间与家具布局基准坐标（单位：米；X: 0..4.8 沿窗墙，Z: 0..4.0 进深，Y: 0..2.5 高度）。
export const ROOM = {
  W: 4.8,
  D: 4.0,
  H: 2.5,
  wallT: 0.32,
  win: {
    x0: 0.55,
    x1: 2.45,
    y0: 0.86,
    y1: 2.26,
    mullion: 1.50,
    frameZ0: -0.22,
    frameZ1: -0.10,
    glassZ: -0.16,
  },
  door: { z0: 3.10, z1: 3.92, h: 2.02 },
};

export const BED = { x0: 0.10, x1: 1.58, z0: 1.90, z1: 3.98, topH: 0.48 };
export const NIGHTSTAND = { x0: 1.62, x1: 2.12, z0: 3.50, z1: 3.96, h: 0.52 };
export const WARDROBE = { x0: 2.42, x1: 3.60, z0: 3.40, z1: 3.98, h: 2.10 };
export const DESK = { x0: 2.66, x1: 4.10, z0: 0.04, z1: 0.72, h: 0.745 };
export const FLOOR_MIRROR = { xWall: 4.78, zMid: 1.42, w: 0.66, h: 1.70, lean: 0.14 };
export const COAT_RACK = { x0: 4.30, x1: 4.74, z0: 1.98, z1: 2.86, h: 1.62 };
export const RADIATOR = { x0: 0.72, x1: 2.22, z0: 0.02, z1: 0.115, y0: 0.14, y1: 0.72 };
export const CURTAIN = { z: 0.215, yTop: 2.40, yBot: 0.015, x0: 0.24, x1: 2.64 };
export const RUG = { x0: 1.40, x1: 3.22, z0: 1.15, z1: 3.05, h: 0.014 };
export const SHELVES = { x0: 2.74, x1: 3.88, d: 0.22, y1: 1.38, y2: 1.78 };
export const POSTCARDS = { x0: 2.52, x1: 3.16, y0: 0.88, y1: 1.32 };
export const PLANT_SHELF = { x0: 0.06, x1: 0.48, z0: 0.06, z1: 0.48 };
