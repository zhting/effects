import { path, type Point, type Sprite } from './assets';
import { height, interactionPoints, land, landmarks, light, stones, width, type InteractionPoint } from './island';

function outline(context: CanvasRenderingContext2D, points: Point[], fill: string, stroke: string) {
  path(context, points);
  context.fillStyle = fill;
  context.strokeStyle = stroke;
  context.fill();
  context.stroke();
}

export function paintMap(context: CanvasRenderingContext2D) {
  context.save();
  context.fillStyle = 'rgba(8, 27, 36, .58)';
  context.fillRect(0, 0, width, height);
  context.lineWidth = 4;
  outline(context, land, 'rgba(87, 210, 164, .25)', '#93f2bf');
  for (const points of [...landmarks.map(landmark => landmark.foot), ...stones]) {
    outline(context, points, 'rgba(232, 102, 67, .42)', '#ffac8d');
  }
  context.setLineDash([8, 8]);
  for (const landmark of landmarks) outline(context, landmark.cut.outline, 'transparent', '#abd4ef');
  context.setLineDash([]);
  context.font = '600 23px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const { name, position: point } of interactionPoints) {
    context.beginPath();
    context.arc(point.x, point.y, 8, 0, Math.PI * 2);
    context.fillStyle = '#ffe1a0';
    context.fill();
    context.strokeStyle = '#26352d';
    context.lineWidth = 8;
    context.strokeText(name, point.x, point.y + 30);
    context.fillText(name, point.x, point.y + 30);
  }
  context.restore();
}

export function paintLight(context: CanvasRenderingContext2D, time: number) {
  context.save();
  const turn = time * .0014;
  const { x, y } = light;
  context.globalCompositeOperation = 'screen';
  const glow = context.createRadialGradient(x, y, 1, x, y, 102);
  glow.addColorStop(0, '#fff2be');
  glow.addColorStop(.23, '#ffc15dbb');
  glow.addColorStop(1, '#f19a2b00');
  context.fillStyle = glow;
  context.fillRect(x - 102, y - 102, 204, 204);
  const ray = context.createRadialGradient(x, y, 14, x, y, 360);
  ray.addColorStop(0, '#ffdc6bab');
  ray.addColorStop(1, '#ffb55000');
  context.fillStyle = ray;
  context.beginPath();
  context.moveTo(x, y);
  context.arc(x, y, 360, turn - .12, turn + .12);
  context.closePath();
  context.fill();
  context.restore();
}

export function paintPin(context: CanvasRenderingContext2D, point: Point, color: string, radius = 15) {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.beginPath();
  context.ellipse(point.x, point.y, radius, radius * .48, 0, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

export function paintInteraction(context: CanvasRenderingContext2D, spot: InteractionPoint, progress: number) {
  const { x, y } = spot.position;
  context.save();
  context.globalAlpha = Math.min(1, (1 - progress) * 3);

  if (spot.id === 'pine') {
    context.lineWidth = 4;
    context.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const px = x - 95 + i * 14 + progress * 76 + Math.sin(progress * 8 + i) * 12;
      const py = y - 183 - (i % 4) * 16 + progress * 137;
      context.strokeStyle = i % 3 ? '#b0cc66' : '#efe0a3';
      context.beginPath();
      context.moveTo(px, py);
      context.lineTo(px + 8, py + Math.cos(progress * 7 + i) * 5);
      context.stroke();
    }
  } else if (spot.id === 'reef') {
    const scuttle = Math.min(1, progress * 1.35);
    context.translate(Math.round(x + 8 + scuttle * 91), Math.round(y - 22 + Math.sin(progress * 42) * 3));
    context.fillStyle = '#3f3229aa';
    context.fillRect(-11, 1, 23, 6);
    context.fillStyle = '#f39569';
    context.fillRect(-8, -8, 16, 11);
    context.fillRect(-14, -12, 6, 7);
    context.fillRect(8, -12, 6, 7);
    context.fillStyle = '#af523a';
    const step = Math.round(Math.sin(progress * 48) * 3);
    context.fillRect(-11, step, 4, 5);
    context.fillRect(7, -step, 4, 5);
    context.fillStyle = '#38241d';
    context.fillRect(-5, -8, 3, 3);
    context.fillRect(2, -8, 3, 3);
  } else if (spot.id === 'dock') {
    context.lineWidth = 4;
    context.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const swell = (progress + i / 3) % 1;
      context.globalAlpha = Math.sin(swell * Math.PI) * Math.min(1, (1 - progress) * 2);
      context.strokeStyle = i % 2 ? '#abf6e6' : '#e7fff1';
      context.beginPath();
      context.ellipse(x + 34, y + 63, 24 + swell * 66, 8 + swell * 19, .16, -.25, Math.PI * .96);
      context.stroke();
    }
  }

  context.restore();
}

export function paintSprite(context: CanvasRenderingContext2D, { image, x, y }: Sprite, bend = 0) {
  if (Math.abs(bend) < 1) {
    context.drawImage(image, x, y);
    return;
  }
  // Sway increases toward the crown and falls to zero above the fixed roots.
  const root = image.height - 25;
  for (let row = 0; row < root; row += 8) {
    const rows = Math.min(8, root - row);
    const shift = Math.round(bend * Math.pow(1 - row / root, 1.55));
    context.drawImage(image, 0, row, image.width, rows, x + shift, y + row, image.width, rows);
  }
  context.drawImage(image, 0, root, image.width, image.height - root,
    x, y + root, image.width, image.height - root);
}
