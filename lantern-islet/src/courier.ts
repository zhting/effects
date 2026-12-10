import { surface, type Point } from './assets';

export const facings = ['south', 'west', 'east', 'north'] as const;
export type Facing = typeof facings[number];

export const facingLabel: Record<Facing, string> = {
  south: '朝下', west: '朝左', east: '朝右', north: '朝上',
};

const width = 48;
const height = 55;
const anchor = { x: 24, y: 46 };
const steps = [
  { reach: 13, lift: 0 }, { reach: 7, lift: 0 }, { reach: 0, lift: 0 }, { reach: -7, lift: 0 },
  { reach: -13, lift: 0 }, { reach: -7, lift: 4 }, { reach: 0, lift: 6 }, { reach: 7, lift: 5 },
];
const bounce = [0, 1, 2, 1, 0, 1, 2, 1];
export const walkFrameCount = steps.length;
export const walkContactFrames = new Set([0, walkFrameCount / 2]);

type Painter = CanvasRenderingContext2D;
type Vertices = [number, number][];
const ink = '#281c1c';
const leather = '#603b2d';
const coat = '#786648';
const coatLight = '#ad925d';
const darkOrange = '#91391f';
const orange = '#cf6029';
const sun = '#f59a43';

function polygon(ctx: Painter, color: string, vertices: Vertices) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...vertices[0]);
  for (const vertex of vertices.slice(1)) ctx.lineTo(...vertex);
  ctx.closePath();
  ctx.fill();
}

function limb(ctx: Painter, color: string, thickness: number, start: Point, joint: Point, end: Point) {
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(joint.x, joint.y);
  ctx.lineTo(end.x, end.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = thickness + 2;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.lineWidth = thickness;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function leg(ctx: Painter, hip: Point, foot: Point, side: boolean, far: boolean) {
  const knee = { x: Math.round((hip.x + foot.x) / 2) + (side ? 2 : 0), y: Math.round((hip.y + foot.y) / 2) };
  limb(ctx, far ? '#414337' : '#626650', 5, hip, knee, foot);
  const { x, y } = foot;
  const toe = side ? 6 : 4;
  polygon(ctx, ink, [[x - 4, y - 3], [x + 2, y - 3], [x + toe, y], [x + toe, y + 3], [x - 4, y + 3]]);
  polygon(ctx, far ? '#573830' : '#86523a', [[x - 3, y - 2], [x + 1, y - 2], [x + toe - 1, y], [x + toe - 1, y + 1], [x - 3, y + 1]]);
}

function arm(ctx: Painter, shoulder: Point, hand: Point, far: boolean) {
  const elbow = { x: Math.round((shoulder.x + hand.x) / 2), y: hand.y - 4 };
  limb(ctx, far ? '#584b39' : coatLight, 5, shoulder, elbow, hand);
  ctx.fillStyle = far ? '#8b5a3b' : '#d19964';
  ctx.fillRect(hand.x - 1, hand.y - 1, 3, 3);
}

function body(ctx: Painter, side: boolean, back: boolean) {
  const left = side ? 18 : 16;
  const right = side ? 30 : 32;
  polygon(ctx, ink, [[left - 2, 26], [21, 23], [28, 23], [right + 1, 27], [right, 35], [right + 2, 38], [left, 40], [left - 2, 35]]);
  polygon(ctx, coat, [[left, 27], [22, 24], [27, 24], [right, 28], [right - 1, 35], [right, 37], [left + 1, 38], [left, 34]]);
  polygon(ctx, coatLight, [[left + 1, 27], [22, 25], [27, 26], [right - 3, 32], [left + 2, 31]]);
  polygon(ctx, leather, [[left, 34], [right - 1, 33], [right, 36], [left, 37]]);
  if (back) {
    polygon(ctx, ink, [[17, 27], [20, 25], [28, 25], [31, 28], [32, 35], [29, 38], [19, 38], [16, 35]]);
    polygon(ctx, '#9d6240', [[19, 27], [27, 26], [30, 29], [30, 35], [28, 36], [19, 36], [18, 34]]);
    polygon(ctx, '#c48750', [[19, 27], [27, 26], [30, 29], [26, 31], [19, 30]]);
    ctx.fillStyle = '#f3bb77';
    ctx.fillRect(23, 30, 3, 3);
  } else {
    polygon(ctx, ink, [[left + 1, 26], [left + 4, 25], [right, 34], [right - 2, 36]]);
    polygon(ctx, '#b77948', [[left + 2, 26], [left + 4, 26], [right - 1, 34], [right - 2, 35]]);
    polygon(ctx, ink, [[left - 2, 31], [left + 4, 30], [left + 6, 33], [left + 5, 39], [left - 2, 39], [left - 4, 36]]);
    polygon(ctx, '#985b35', [[left - 2, 32], [left + 4, 32], [left + 4, 37], [left - 2, 38], [left - 3, 36]]);
    ctx.fillStyle = '#d5a05f';
    ctx.fillRect(left - 1, 32, 4, 2);
  }
}

function hood(ctx: Painter, side: boolean, back: boolean, flutter: number) {
  polygon(ctx, ink, side
    ? [[12, 24], [20, 20], [29, 21], [28, 27], [19, 26], [10 - flutter, 29], [8 - flutter, 27]]
    : [[13, 24], [20, 21], [31, 22], [34, 25], [29, 27], [19, 27], [10 - flutter, 30], [8 - flutter, 28]]);
  polygon(ctx, darkOrange, [[13, 25], [19, 22], [30, 23], [31, 25], [20, 26], [10 - flutter, 29], [9 - flutter, 28]]);
  polygon(ctx, sun, [[15, 24], [21, 22], [30, 23], [28, 24], [20, 24], [11 - flutter, 27]]);

  polygon(ctx, ink, side
    ? [[13, 17], [15, 9], [20, 5], [26, 5], [31, 9], [33, 15], [36, 18], [32, 21], [30, 24], [20, 24], [15, 21]]
    : [[12, 17], [14, 10], [18, 6], [24, 4], [30, 7], [34, 11], [36, 18], [33, 22], [28, 25], [20, 25], [15, 22]]);
  polygon(ctx, darkOrange, [[14, 17], [16, 10], [21, 6], [26, 6], [30, 9], [33, 15], [34, 18], [30, 22], [26, 24], [21, 24], [16, 21]]);
  polygon(ctx, orange, [[15, 16], [17, 10], [21, 7], [25, 6], [29, 9], [32, 14], [30, 16], [27, 21], [20, 22], [16, 19]]);
  polygon(ctx, sun, [[15, 15], [17, 10], [21, 7], [25, 6], [28, 8], [23, 9], [19, 12], [18, 16]]);

  if (back) {
    polygon(ctx, '#ad4823', [[24, 8], [26, 9], [28, 14], [27, 21], [25, 23], [24, 21], [26, 15]]);
    ctx.fillStyle = '#ed7f35';
    ctx.fillRect(22, 21, 5, 2);
    return;
  }

  polygon(ctx, ink, side
    ? [[22, 14], [27, 13], [31, 15], [34, 18], [32, 21], [29, 23], [24, 21], [21, 18]]
    : [[17, 16], [20, 13], [24, 12], [29, 13], [32, 17], [30, 21], [26, 23], [22, 23], [18, 21]]);
  polygon(ctx, '#e6aa78', side
    ? [[25, 15], [29, 15], [31, 17], [33, 18], [30, 21], [27, 22], [24, 20], [23, 18]]
    : [[19, 16], [22, 14], [27, 14], [30, 17], [29, 20], [26, 22], [22, 22], [19, 20]]);
  ctx.fillStyle = ink;
  ctx.fillRect(side ? 29 : 21, 17, 2, 2);
  if (!side) ctx.fillRect(27, 17, 2, 2);
  ctx.fillStyle = '#fff0c5';
  ctx.fillRect(side ? 28 : 23, 20, 3, 1);
}

function pose(facing: Facing, frame: number) {
  const { canvas, context: ctx } = surface(width, height);
  const side = facing === 'east' || facing === 'west';
  const back = facing === 'north';
  const idle = { reach: 0, lift: 0 };
  const left = frame < 0 ? idle : steps[frame];
  const right = frame < 0 ? idle : steps[(frame + steps.length / 2) % steps.length];
  const bob = frame < 0 ? 0 : bounce[frame];
  const sway = side || frame < 0 ? 0 : Math.sign(left.reach);

  if (facing === 'west') {
    ctx.translate(anchor.x * 2, 0);
    ctx.scale(-1, 1);
  }

  const leftHip = { x: side ? 23 : 20 + sway, y: 35 - bob };
  const rightHip = { x: side ? 26 : 28 + sway, y: 35 - bob };
  const projection = back ? -1 : 1;
  const leftFoot = side
    ? { x: leftHip.x + left.reach - 2, y: 43 - left.lift }
    : { x: 20, y: 43 + Math.round(left.reach * .32 * projection) - left.lift };
  const rightFoot = side
    ? { x: rightHip.x + right.reach + 1, y: 43 - right.lift }
    : { x: 28, y: 43 + Math.round(right.reach * .32 * projection) - right.lift };
  const leftLeg = { hip: leftHip, foot: leftFoot };
  const rightLeg = { hip: rightHip, foot: rightFoot };
  const [far, near] = side || leftFoot.y <= rightFoot.y ? [leftLeg, rightLeg] : [rightLeg, leftLeg];
  leg(ctx, far.hip, far.foot, side, true);
  leg(ctx, near.hip, near.foot, side, false);

  ctx.translate(sway, -bob);
  const leftSwing = Math.round(left.reach * .62);
  const rightSwing = Math.round(right.reach * .62);
  if (side) arm(ctx, { x: 23, y: 28 }, { x: 22 - leftSwing, y: 37 - Math.round(Math.abs(leftSwing) / 4) }, true);
  else arm(ctx, { x: 16, y: 28 }, { x: 13 + Math.round(leftSwing / 4), y: 37 - Math.round(leftSwing / 4) * projection }, back);
  body(ctx, side, back);
  if (side) arm(ctx, { x: 25, y: 28 }, { x: 25 - rightSwing, y: 37 - Math.round(Math.abs(rightSwing) / 4) }, false);
  else arm(ctx, { x: 32, y: 28 }, { x: 35 + Math.round(rightSwing / 4), y: 37 - Math.round(rightSwing / 4) * projection }, false);
  hood(ctx, side, back, frame < 0 ? 0 : Math.round((left.lift + right.lift + bob) / 3));
  return canvas;
}

export function createCourier() {
  const sprites = new Map(facings.map(facing => [facing, {
    idle: pose(facing, -1), frames: steps.map((_, index) => pose(facing, index)),
  }]));
  const atlas = surface(width * (walkFrameCount + 1), height * facings.length);
  facings.forEach((facing, row) => {
    const { idle, frames } = sprites.get(facing)!;
    [idle, ...frames].forEach((image, col) => atlas.context.drawImage(image, col * width, row * height));
  });
  return { sprites, anchor, atlas: atlas.canvas, width, height };
}
