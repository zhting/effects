export interface Point { x: number; y: number }

export interface Cutout {
  outline: Point[];
  donor: Point;
  sandPatch?: { source: [number, number, number, number]; target: [number, number, number, number]; shadow: Point[] };
}

export interface Sprite {
  image: HTMLCanvasElement;
  x: number;
  y: number;
}

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前浏览器无法创建 Canvas 2D。');
  return { canvas, context };
}

export function path(context: CanvasRenderingContext2D, points: Point[]) {
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) context.lineTo(point.x, point.y);
  context.closePath();
}

export function separate(source: HTMLImageElement, cuts: Cutout[]) {
  const ground = surface(source.naturalWidth, source.naturalHeight);
  ground.context.drawImage(source, 0, 0);
  const sprites = cuts.map(({ outline, donor, sandPatch }): Sprite => {
    const x = Math.floor(Math.min(...outline.map(point => point.x))) - 1;
    const y = Math.floor(Math.min(...outline.map(point => point.y))) - 1;
    const width = Math.ceil(Math.max(...outline.map(point => point.x))) - x + 2;
    const height = Math.ceil(Math.max(...outline.map(point => point.y))) - y + 2;
    const { canvas, context } = surface(width, height);
    context.save();
    context.translate(-x, -y);
    path(context, outline);
    context.clip();
    context.drawImage(source, 0, 0);
    context.restore();

    for (const region of sandPatch ? [outline, sandPatch.shadow] : [outline]) {
      ground.context.save();
      path(ground.context, region);
      ground.context.clip();
      if (sandPatch) ground.context.drawImage(source, ...sandPatch.source, ...sandPatch.target);
      else ground.context.drawImage(source, donor.x, donor.y);
      ground.context.restore();
    }
    return { image: canvas, x, y };
  });
  return { ground: ground.canvas, sprites };
}
