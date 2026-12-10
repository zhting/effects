import type { Point } from './assets';

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function contains(outline: Point[], { x, y }: Point) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function crossesBoundary(from: Point, to: Point, outline: Point[]) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[j];
    const b = outline[i];
    const edgeX = b.x - a.x;
    const edgeY = b.y - a.y;
    const determinant = dx * edgeY - dy * edgeX;
    const x = a.x - from.x;
    const y = a.y - from.y;
    if (Math.abs(determinant) < 1e-9) continue;
    const alongMovement = (x * edgeY - y * edgeX) / determinant;
    const alongEdge = (x * dy - y * dx) / determinant;
    if (alongMovement >= 0 && alongMovement <= 1 && alongEdge >= 0 && alongEdge <= 1) return true;
  }
  return false;
}

export function createNavigation(width: number, height: number, land: Point[], obstacles: Point[][]) {
  const cell = 16;
  const radius = 9;
  const samples = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
  function canStand(position: Point) {
    return samples.every(({ x, y }) => {
      const sample = { x: position.x + x * radius, y: position.y + y * radius };
      return contains(land, sample) && !obstacles.some(obstacle => contains(obstacle, sample));
    });
  }

  function canTraverse(from: Point, to: Point) {
    if (!canStand(to)) return false;
    return samples.every(({ x, y }) => {
      const start = { x: from.x + x * radius, y: from.y + y * radius };
      const end = { x: to.x + x * radius, y: to.y + y * radius };
      return !crossesBoundary(start, end, land) && !obstacles.some(obstacle => crossesBoundary(start, end, obstacle));
    });
  }

  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const nodes = Array.from({ length: columns * rows }, (_, index) => ({
    x: (index % columns + .5) * cell,
    y: (Math.floor(index / columns) + .5) * cell,
  }));
  const walkable = nodes.map(canStand);

  function route(from: Point, to: Point) {
    if (!canStand(to)) return [];
    if (canTraverse(from, to)) return [to];
    let start = -1;
    let shortest = Infinity;
    nodes.forEach((node, index) => {
      const gap = distance(from, node);
      if (walkable[index] && gap < shortest && canTraverse(from, node)) {
        shortest = gap;
        start = index;
      }
    });
    if (start === -1) return [];

    const previous = new Int32Array(nodes.length).fill(-1);
    const queue = [start];
    previous[start] = start;
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head];
      const current = nodes[index];
      if (distance(current, to) < cell * 2 && canTraverse(current, to)) {
        const points = [to, current];
        let step = index;
        while (step !== start) {
          step = previous[step];
          points.push(nodes[step]);
        }
        const ordered = points.reverse();
        const corners: Point[] = [];
        let anchor = from;
        for (let i = 0; i < ordered.length;) {
          // Retain the furthest visible waypoint so grid search does not create zigzags.
          let next = ordered.length - 1;
          while (next > i && !canTraverse(anchor, ordered[next])) next--;
          anchor = ordered[next];
          corners.push(anchor);
          i = next + 1;
        }
        return corners;
      }

      const x = index % columns;
      const y = Math.floor(index / columns);
      for (const offset of samples.slice(1)) {
        const nextX = x + offset.x;
        const nextY = y + offset.y;
        if (nextX < 0 || nextX >= columns || nextY < 0 || nextY >= rows) continue;
        const next = nextY * columns + nextX;
        if (!walkable[next] || previous[next] !== -1 || !canTraverse(current, nodes[next])) continue;
        previous[next] = index;
        queue.push(next);
      }
    }
    return [];
  }

  return { canStand, canTraverse, route };
}
