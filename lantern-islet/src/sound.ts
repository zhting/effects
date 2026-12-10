import { surface, type Point } from './assets';
import { interactionPoints, land } from './island';

const [, pine] = interactionPoints;
const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function shorelineDistance({ x, y }: Point) {
  let nearest = Infinity;
  for (let i = 0; i < land.length; i++) {
    const start = land[i];
    const end = land[(i + 1) % land.length];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const t = clamp(((x - start.x) * dx + (y - start.y) * dy) / (dx * dx + dy * dy), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - (start.x + t * dx), y - (start.y + t * dy)));
  }
  return nearest;
}

function sampleTerrain(ground: HTMLCanvasElement) {
  const { canvas, context } = surface(96, 64);
  context.drawImage(ground, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return ({ x, y }: Point) => {
    if (x >= 1235) return 'wood';
    const column = clamp(Math.floor(x / ground.width * canvas.width), 0, canvas.width - 1);
    const row = clamp(Math.floor(y / ground.height * canvas.height), 0, canvas.height - 1);
    const i = (row * canvas.width + column) * 4;
    return data[i + 1] > data[i] + 5 ? 'grass' : 'sand';
  };
}

function noiseBuffer(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 7, context.sampleRate);
  const sample = buffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < sample.length; i++) {
    const white = Math.random() * 2 - 1;
    low = low * .93 + white * .07;
    sample[i] = .62 * white + .66 * low;
  }
  return buffer;
}

function createGraph() {
  const context = new AudioContext();
  const noise = noiseBuffer(context);
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);

  function loop(type: BiquadFilterType, frequency: number, q: number, position: number) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const pan = context.createStereoPanner();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.value = 0;
    pan.pan.value = position;
    source.connect(filter).connect(gain).connect(pan).connect(master);
    source.start(0, randomBetween(0, noise.duration));
    return { gain: gain.gain, frequency: filter.frequency, pan: pan.pan };
  }

  const water = loop('lowpass', 440, -.5, -.15);
  const foam = loop('bandpass', 900, .65, .23);
  const leaves = loop('bandpass', 2650, .8, 0);
  return { context, noise, master, water, foam, leaves };
}

const steps = {
  grass: { weight: 180, texture: 1720, decay: .112, strike: .56, rustle: .42 },
  sand: { weight: 245, texture: 1120, decay: .104, strike: .69, rustle: .44 },
  wood: { weight: 295, texture: 2150, decay: .081, strike: .88, rustle: .42 },
};

export function createIslandSound(ground: HTMLCanvasElement) {
  let graph: ReturnType<typeof createGraph> | undefined;
  let terrain: ReturnType<typeof sampleTerrain> | undefined;
  let enabled = false;
  let playing = false;
  let nextMix = 0;
  let waveStart = 0;
  let waveLength = 0;
  let waveHeight = 1;
  let lastStep = -1;

  function fade() {
    if (!graph) return;
    const now = graph.context.currentTime;
    graph.master.gain.cancelScheduledValues(now);
    graph.master.gain.setTargetAtTime(enabled && playing ? .78 : 0, now, .045);
  }

  async function setEnabled(value: boolean) {
    if (value) {
      graph ??= createGraph();
      await graph.context.resume();
      terrain ??= sampleTerrain(ground);
    }
    enabled = value;
    fade();
  }

  function setPlaying(value: boolean) {
    if (playing === value) return;
    playing = value;
    if (playing && enabled && graph?.context.state === 'suspended') {
      void graph.context.resume().catch(() => {});
    }
    fade();
  }

  function mix(player: Point, breeze: number, time: number) {
    if (!enabled || !playing || !graph || time < nextMix) return;
    nextMix = time + 85;
    if (time >= waveStart + waveLength) {
      waveStart = time;
      waveLength = randomBetween(2800, 5300);
      waveHeight = randomBetween(.72, 1.15);
    }
    const phase = (time - waveStart) / waveLength;
    const wave = Math.sin(phase * Math.PI) * waveHeight;
    const breaker = Math.sin(clamp((phase - .16) / .84, 0, 1) * Math.PI) ** 2 * waveHeight;
    const shore = .42 + .58 * Math.max(0, 1 - shorelineDistance(player) / 255);
    const treeProximity = Math.max(0, 1 - Math.hypot(player.x - pine.position.x, player.y - pine.position.y) / 570);
    const gust = Math.abs(breeze);
    const now = graph.context.currentTime;
    graph.water.gain.setTargetAtTime((.17 + wave * .38) * shore, now, .28);
    graph.water.frequency.setTargetAtTime(270 + wave * 560, now, .3);
    graph.foam.gain.setTargetAtTime((.026 + breaker * .22) * shore, now, .19);
    graph.foam.frequency.setTargetAtTime(630 + breaker * 930, now, .24);
    graph.leaves.gain.setTargetAtTime((.10 + gust * .37) * (.16 + treeProximity * .84), now, .13);
    graph.leaves.frequency.setTargetAtTime(1750 + gust * 1800, now, .18);
    graph.leaves.pan.setTargetAtTime(clamp((pine.position.x - player.x) / 480, -.75, .75), now, .18);
  }

  function footstep(position: Point) {
    if (!enabled || !playing || !graph || !terrain || graph.context.state !== 'running') return;
    const { context, noise, master } = graph;
    const now = context.currentTime;
    if (now - lastStep < .12) return;
    lastStep = now;
    const step = steps[terrain(position)];
    const pitch = randomBetween(.88, 1.12);
    const strength = randomBetween(.8, 1.08);
    const source = context.createBufferSource();
    source.buffer = noise;

    const body = context.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = step.weight * pitch;
    body.Q.value = 1;
    const heel = context.createGain();
    heel.gain.setValueAtTime(0, now);
    heel.gain.linearRampToValueAtTime(step.strike * strength, now + .006);
    heel.gain.exponentialRampToValueAtTime(.001, now + step.decay * .76);
    source.connect(body).connect(heel).connect(master);

    const tread = context.createBiquadFilter();
    tread.type = 'bandpass';
    tread.frequency.value = step.texture * pitch;
    tread.Q.value = .8;
    const scuff = context.createGain();
    scuff.gain.setValueAtTime(0, now);
    scuff.gain.linearRampToValueAtTime(step.rustle * strength, now + .017);
    scuff.gain.exponentialRampToValueAtTime(.001, now + step.decay);
    source.connect(tread).connect(scuff).connect(master);
    source.start(now, randomBetween(.1, noise.duration - .25), step.decay + .015);
    source.onended = () => {
      source.disconnect();
      heel.disconnect();
      scuff.disconnect();
    };
  }

  return { setEnabled, setPlaying, mix, footstep };
}
