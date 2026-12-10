import { surface } from './assets';

// The flattened scene supplies the foam and foliage texture for these feathered regions.
const waterPatches = [
  { x: 434, y: 68, width: 112, height: 56, driftX: 11, driftY: -8 },
  { x: 691, y: 102, width: 122, height: 54, driftX: 15, driftY: -5 },
  { x: 1239, y: 237, width: 103, height: 60, driftX: -13, driftY: -7 },
  { x: 1341, y: 311, width: 92, height: 89, driftX: -10, driftY: 11 },
  { x: 1383, y: 509, width: 110, height: 84, driftX: -14, driftY: 9 },
  { x: 1373, y: 598, width: 104, height: 75, driftX: -12, driftY: -7 },
  { x: 1469, y: 755, width: 96, height: 111, driftX: 12, driftY: 5 },
  { x: 1304, y: 844, width: 168, height: 102, driftX: -14, driftY: 9 },
  { x: 1025, y: 888, width: 161, height: 98, driftX: 13, driftY: 11 },
  { x: 708, y: 980, width: 160, height: 58, driftX: 12, driftY: 6 },
  { x: 358, y: 931, width: 147, height: 98, driftX: -13, driftY: 11 },
  { x: 179, y: 863, width: 138, height: 76, driftX: 14, driftY: 6 },
  { x: 62, y: 648, width: 73, height: 106, driftX: 10, driftY: 12 },
  { x: 52, y: 532, width: 79, height: 92, driftX: -8, driftY: 11 },
  { x: 94, y: 259, width: 124, height: 96, driftX: 13, driftY: 8 },
];

const plantPatches = [
  { x: 267, y: 433, width: 104, height: 83 },
  { x: 286, y: 619, width: 98, height: 72 },
  { x: 450, y: 634, width: 96, height: 62 },
  { x: 544, y: 561, width: 97, height: 72 },
  { x: 687, y: 317, width: 118, height: 81 },
  { x: 780, y: 338, width: 112, height: 78 },
  { x: 746, y: 465, width: 66, height: 60 },
  { x: 692, y: 605, width: 70, height: 50 },
  { x: 695, y: 754, width: 111, height: 86 },
  { x: 922, y: 501, width: 88, height: 74 },
  { x: 1047, y: 658, width: 112, height: 86 },
  { x: 1102, y: 436, width: 77, height: 76 },
  { x: 1111, y: 317, width: 91, height: 72 },
  { x: 1205, y: 500, width: 107, height: 74 },
];

const openWater = [
  { x: 35, y: 32, width: 228, height: 119 },
  { x: 649, y: 22, width: 449, height: 61 },
  { x: 1100, y: 88, width: 370, height: 82 },
  { x: 1456, y: 241, width: 63, height: 410 },
  { x: 1390, y: 815, width: 113, height: 133 },
  { x: 1030, y: 954, width: 360, height: 51 },
  { x: 87, y: 942, width: 266, height: 61 },
];

type Region = typeof plantPatches[number];
const poseCount = 9;
const restPose = Math.floor(poseCount / 2);
const tau = Math.PI * 2;
const between = (min: number, max: number) => min + Math.random() * (max - min);

function swell(duration: number, now: number) {
  const phase = between(0, tau);
  const speed = between(.00065, .0012);
  let start = now - between(0, duration);
  let end = start + duration * between(.85, 1.35);
  let strength = between(.65, 1) * (Math.random() < .5 ? -1 : 1);
  return (time: number) => {
    if (time >= end) {
      start = time + between(150, 1350);
      end = start + duration * between(.75, 1.35);
      strength = between(.65, 1) * (Math.random() < .5 ? -1 : 1);
    }
    const progress = Math.max(0, (time - start) / (end - start));
    return Math.sin(progress * tau) * strength * .8 + Math.sin(time * speed + phase) * .26;
  };
}

function animateRegion(
  region: Region,
  warp: (context: CanvasRenderingContext2D, x: number, y: number, amount: number) => void,
) {
  const { width, height } = region;
  const x = Math.round(region.x - width / 2);
  const y = Math.round(region.y - height / 2);
  const mask = surface(width, height);
  mask.context.scale(width / 2, height / 2);
  const fade = mask.context.createRadialGradient(1, 1, .58, 1, 1, 1);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(.79, '#ffffff46');
  fade.addColorStop(1, '#ffffff00');
  mask.context.fillStyle = fade;
  mask.context.fillRect(0, 0, 2, 2);

  const poses = Array.from({ length: poseCount }, (_, index) => {
    if (index === restPose) return undefined;
    const pose = surface(width, height);
    warp(pose.context, x, y, (index - restPose) / restPose);
    pose.context.globalCompositeOperation = 'destination-in';
    pose.context.drawImage(mask.canvas, 0, 0);
    return pose.canvas;
  });

  return (context: CanvasRenderingContext2D, amount: number) => {
    const index = Math.round((Math.max(-1, Math.min(1, amount)) + 1) * restPose);
    const pose = poses[index];
    if (pose) context.drawImage(pose, x, y);
  };
}

function createGlint(region: Region, start: number) {
  return {
    x: between(region.x, region.x + region.width - 29),
    y: between(region.y, region.y + region.height - 4),
    width: between(9, 23),
    strength: between(.17, .49),
    start,
    length: between(1050, 2550),
  };
}

export function createAmbience(ground: HTMLCanvasElement, now: number) {
  const wind = swell(2350, now);
  const water = waterPatches.map(region => ({
    amount: swell(between(1450, 2500), now),
    draw: animateRegion(region, (context, x, y, amount) => {
      context.drawImage(ground, x + Math.round(amount * region.driftX), y + Math.round(amount * region.driftY),
        region.width, region.height, 0, 0, region.width, region.height);
    }),
  }));
  const plants = plantPatches.map(region => ({
    amount: swell(between(1050, 1950), now),
    draw: animateRegion(region, (context, x, y, amount) => {
      for (let row = 0; row < region.height; row += 4) {
        const bend = Math.round(14 * amount * Math.pow(1 - row / region.height, 1.3));
        const rows = Math.min(4, region.height - row);
        context.drawImage(ground, x - bend, y + row, region.width, rows, 0, row, region.width, rows);
      }
    }),
  }));
  const glints = openWater.flatMap(region => Array.from({ length: 5 }, () => ({
    region,
    glint: createGlint(region, now + between(-900, 2200)),
  })));

  function paint(context: CanvasRenderingContext2D, time: number, breeze: number) {
    for (const patch of water) patch.draw(context, patch.amount(time));
    for (const patch of plants) patch.draw(context, patch.amount(time) * .64 + breeze * .55);

    context.save();
    context.strokeStyle = '#bcf8e7';
    context.lineWidth = 2;
    for (const entry of glints) {
      let { glint } = entry;
      if (time >= glint.start + glint.length) {
        glint = createGlint(entry.region, time + between(250, 3100));
        entry.glint = glint;
      }
      if (time < glint.start) continue;
      const progress = (time - glint.start) / glint.length;
      const x = Math.round(glint.x + progress * 10);
      const y = Math.round(glint.y + progress * 4);
      context.globalAlpha = Math.sin(progress * Math.PI) * glint.strength;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + glint.width * .55, y - 1);
      context.moveTo(x + glint.width * .73, y - 1);
      context.lineTo(x + glint.width, y - 1);
      context.stroke();
    }
    context.restore();
  }

  return { paint, wind };
}
