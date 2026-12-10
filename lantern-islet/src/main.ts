import { separate, surface, type Point } from './assets';
import { createAmbience } from './ambience';
import { createCourier, facingLabel, walkContactFrames, walkFrameCount, type Facing } from './courier';
import { approach, courierCut, dock, height, interactionPoints, land, landmarks, spawn, stones, width, type InteractionPoint } from './island';
import { createNavigation, distance } from './navigation';
import { paintInteraction, paintLight, paintMap, paintPin, paintSprite } from './paint';
import { createIslandSound } from './sound';

type Mode = 'play' | 'source' | 'map' | 'assets';

function element<T extends HTMLElement>(selector: string) {
  const result = document.querySelector<T>(selector);
  if (!result) throw new Error(`找不到 ${selector}`);
  return result;
}

const canvas = element<HTMLCanvasElement>('#scene');
const loadState = element('#load-state');
const action = element<HTMLButtonElement>('#interact');
const soundToggle = element<HTMLButtonElement>('#sound');
const sceneResponse = element('#scene-response');
const assetView = element('#asset-view');
const instructions = element('#instructions');
const playInstructions = instructions.innerHTML;
const feedback = element('#feedback');
const point = element('#point');
const orderLabel = element('#order');
const facingReadout = element('#facing');
const frameLabel = element('#frame');
const blockedLabel = element('#blocked');
const goalBeacon = element('#goal-beacon');
const goalDock = element('#goal-dock');
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')];

const directions: Record<string, Point> = {
  KeyW: { x: 0, y: -1 }, ArrowUp: { x: 0, y: -1 },
  KeyA: { x: -1, y: 0 }, ArrowLeft: { x: -1, y: 0 },
  KeyS: { x: 0, y: 1 }, ArrowDown: { x: 0, y: 1 },
  KeyD: { x: 1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

const interactionResponses: Record<InteractionPoint['id'], string> = {
  beacon: '航标已点亮。沿小径返回码头。',
  pine: '松枝一颤，几枚松针飘落下来。',
  reef: '一只小螃蟹从礁石缝里钻了出来。',
  dock: '海浪拍过木桩，荡开一圈圈涟漪。',
};

function showAsset(parent: HTMLElement, name: string, file: string, image: HTMLCanvasElement) {
  const figure = document.createElement('figure');
  figure.className = 'asset-item';
  const swatch = document.createElement('div');
  swatch.className = 'swatch';
  const preview = surface(image.width, image.height);
  preview.context.drawImage(image, 0, 0);
  preview.canvas.setAttribute('aria-label', name);
  swatch.append(preview.canvas);
  const caption = document.createElement('figcaption');
  const label = document.createElement('span');
  label.textContent = name;
  const download = document.createElement('a');
  download.download = file;
  download.href = image.toDataURL('image/png');
  download.textContent = 'PNG ↓';
  caption.append(label, download);
  figure.append(swatch, caption);
  parent.append(figure);
}

async function start() {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前浏览器无法创建 Canvas 2D。');
  const original = new Image();
  original.src = new URL('../lantern-islet.png', document.baseURI).href;
  await original.decode();
  if (original.naturalWidth !== width || original.naturalHeight !== height) throw new Error('概念图尺寸与标注不匹配。');

  const { ground, sprites: [tower, tree, courier] } = separate(original, [...landmarks.map(landmark => landmark.cut), courierCut]);

  const walk = createCourier();
  const ambience = createAmbience(ground, performance.now());
  const sound = createIslandSound(ground);
  const props = [{ name: '灯塔', depth: landmarks[0].y, sprite: tower }, { name: '海松', depth: landmarks[1].y, sprite: tree }];
  const nav = createNavigation(width, height, land, [...stones, ...landmarks.map(landmark => landmark.foot)]);
  const map = surface(width, height);
  map.context.drawImage(original, 0, 0);
  paintMap(map.context);

  let mode: Mode = 'play';
  let player = { ...spawn };
  let route: Point[] = [];
  let lit = false;
  let returned = false;
  let facing: Facing = 'south';
  let stride = 0;
  let frame = -1;
  let blocks = 0;
  let feedbackText = '';
  let lastShown = '';
  let responseUntil = 0;
  let soundEnabled = false;
  const keys = new Set<string>();
  const occupied = new Set<InteractionPoint>();
  const reactions = new Map<InteractionPoint, number>();
  const speed = 262;
  const frameDistance = 18;
  const actorScale = 2;
  const triggerExitMargin = 8;
  const reactionDuration = 2400;
  const responseDuration = 4800;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function message(value: string) {
    if (feedbackText === value) return;
    feedbackText = value;
    feedback.textContent = value;
  }

  function goTo(target: Point) {
    route = nav.route(player, target);
    if (route.length) {
      if (!returned) message(lit ? interactionResponses.beacon : '沿岛上的小径寻找灯塔。');
      return true;
    }
    blocks++;
    message('这里走不过去。试试岛上的草地、小径或码头。');
    return false;
  }

  function updateTriggers(time: number) {
    for (const spot of interactionPoints) {
      if (spot.id === 'beacon' && lit) continue;
      const gap = distance(player, spot.position);
      if (occupied.has(spot)) {
        if (gap > spot.radius + triggerExitMargin) occupied.delete(spot);
        continue;
      }
      if (gap > spot.radius) continue;
      occupied.add(spot);
      activate(spot, time);
    }
  }

  function activate(spot: InteractionPoint, time: number) {
    if (spot.id === 'beacon') lit = true;
    else reactions.set(spot, time);
    const response = interactionResponses[spot.id];
    const finished = spot.id === 'dock' && lit && !returned;
    if (finished) returned = true;
    sceneResponse.textContent = finished ? `${response}巡岛完成。` : response;
    responseUntil = time + responseDuration;
    message(finished ? '你已返回码头，巡岛完成。' : response);
  }

  function guideMission() {
    if (mode !== 'play' || returned) return;
    if (goTo(lit ? dock : approach)) message(lit ? '正在返回码头。' : '正在前往灯塔入口。');
  }

  function updateInteractionOverlay(time: number) {
    sceneResponse.hidden = mode !== 'play' || time >= responseUntil;
  }

  function reset() {
    player = { ...spawn };
    route = [];
    keys.clear();
    lit = false;
    returned = false;
    facing = 'south';
    stride = 0;
    frame = -1;
    blocks = 0;
    responseUntil = 0;
    occupied.clear();
    reactions.clear();
    message('沿岛上的小径寻找灯塔。');
  }

  function move(dt: number) {
    let dx = 0;
    let dy = 0;
    for (const key of keys) {
      dx += directions[key].x;
      dy += directions[key].y;
    }
    const direct = keys.size > 0;
    if (direct) route = [];
    const target = route[0];
    if (target) {
      dx = target.x - player.x;
      dy = target.y - player.y;
    }
    const magnitude = Math.hypot(dx, dy);
    const step = target ? Math.min(speed * dt, magnitude) : speed * dt;
    if (target && magnitude < .01) route.shift();
    if (magnitude < .01 || step < .01) {
      frame = -1;
      stride = 0;
      return;
    }

    const previous = player;
    const next = { x: player.x + dx / magnitude * step, y: player.y + dy / magnitude * step };
    if (nav.canTraverse(player, next)) {
      player = next;
    } else if (direct) {
      const slideX = { x: next.x, y: player.y };
      const slideY = { x: player.x, y: next.y };
      if (Math.abs(dx) > .01 && nav.canTraverse(player, slideX)) player = slideX;
      else if (Math.abs(dy) > .01 && nav.canTraverse(player, slideY)) player = slideY;
    } else {
      route = [];
    }
    const movedX = player.x - previous.x;
    const movedY = player.y - previous.y;
    const moved = Math.hypot(movedX, movedY);
    if (moved + .01 < step) blocks++;
    if (moved > .01) {
      const horizontal = Math.abs(movedX);
      const vertical = Math.abs(movedY);
      const wasHorizontal = facing === 'east' || facing === 'west';
      // Prefer the current axis near a diagonal to avoid rapid turns between poses.
      const turnSideways = wasHorizontal ? horizontal * 1.12 >= vertical : horizontal > vertical * 1.12;
      facing = turnSideways ? (movedX > 0 ? 'east' : 'west') : (movedY > 0 ? 'south' : 'north');
      stride = (stride + moved) % (frameDistance * walkFrameCount);
      const nextFrame = Math.floor(stride / frameDistance);
      if (nextFrame !== frame && walkContactFrames.has(nextFrame)) sound.footstep(player);
      frame = nextFrame;
    } else {
      stride = 0;
      frame = -1;
    }
    if (target && distance(player, target) < .01) route.shift();
  }

  function draw(time: number, breeze: number) {
    if (mode === 'source') { context!.drawImage(original, 0, 0); return; }
    if (mode === 'map') { context!.drawImage(map.canvas, 0, 0); return; }
    if (mode === 'assets') return;
    const ctx = context!;
    const reduce = reducedMotion.matches;
    const activeReactions: { spot: InteractionPoint; progress: number }[] = [];
    let pineBend = breeze * 18;
    for (const [spot, start] of reactions) {
      const progress = (time - start) / reactionDuration;
      if (progress >= 1) {
        reactions.delete(spot);
        continue;
      }
      activeReactions.push({ spot, progress });
      if (spot.id === 'pine') pineBend += 14 * Math.sin(progress * 8 * Math.PI) * (1 - progress) ** 2;
    }
    ctx.drawImage(ground, 0, 0);
    if (reduce) pineBend = 0;
    else ambience.paint(ctx, time, breeze);
    for (const prop of props) {
      if (player.y >= prop.depth) paintSprite(ctx, prop.sprite, prop.sprite === tree ? pineBend : 0);
    }
    for (const spot of interactionPoints) {
      if (spot.id === 'beacon' && lit) continue;
      const objective = spot.id === 'beacon' || (spot.id === 'dock' && lit && !returned);
      const highlighted = objective || occupied.has(spot);
      paintPin(ctx, spot.position, highlighted ? '#ffecb8' : '#e9fff0aa', spot.radius);
    }
    if (route.length) paintPin(ctx, route[route.length - 1], '#e9fff0aa');
    ctx.save();
    ctx.translate(Math.round(player.x), Math.round(player.y));
    ctx.fillStyle = '#25261770';
    ctx.beginPath();
    ctx.ellipse(0, -5, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    const poses = walk.sprites.get(facing)!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(frame < 0 ? poses.idle : poses.frames[frame],
      -walk.anchor.x * actorScale, -walk.anchor.y * actorScale,
      walk.width * actorScale, walk.height * actorScale);
    ctx.restore();
    for (const prop of props) {
      if (player.y < prop.depth) paintSprite(ctx, prop.sprite, prop.sprite === tree ? pineBend : 0);
    }
    if (lit) paintLight(ctx, reduce ? 170 : time);
    for (const { spot, progress } of activeReactions) paintInteraction(ctx, spot, reduce ? .36 : progress);
  }

  function updateHud() {
    const coverage = props.find(({ sprite }) => player.x > sprite.x && player.x < sprite.x + sprite.image.width &&
      player.y > sprite.y + 20 && player.y - courier.image.height < sprite.y + sprite.image.height);
    const value = coverage ? `${coverage.name}${player.y < coverage.depth ? '后方' : '前方'}` : '无遮挡';
    const coordinates = `${Math.round(player.x)}, ${Math.round(player.y)}`;
    const state = `${coordinates}|${value}|${facing}|${frame}|${blocks}|${lit}|${returned}|${mode}`;
    if (state === lastShown) return;
    lastShown = state;
    point.textContent = coordinates;
    orderLabel.textContent = value;
    facingReadout.textContent = facingLabel[facing];
    frameLabel.textContent = frame < 0 ? '待机' : `${frame + 1} / ${walkFrameCount}`;
    blockedLabel.textContent = String(blocks);
    goalBeacon.dataset.done = String(lit);
    goalDock.dataset.done = String(returned);
    action.disabled = mode !== 'play' || returned;
    action.textContent = returned ? '任务完成' : lit ? '返回码头' : '走向灯塔';
  }

  let assetReady = false;
  function updateSoundMode() {
    sound.setPlaying(mode === 'play' && !document.hidden);
  }

  function setMode(next: Mode) {
    if (next === 'assets' && !assetReady) {
      const grid = document.createElement('div');
      grid.className = 'asset-grid';
      showAsset(grid, '四向步态（下、左、右、上）', 'courier-walk.png', walk.atlas);
      showAsset(grid, '原始角色抠图', 'courier.png', courier.image);
      showAsset(grid, '灯塔', 'lighthouse.png', tower.image);
      showAsset(grid, '海松', 'coastal-pine.png', tree.image);
      showAsset(grid, '补绘底图', 'islet-ground.png', ground);
      assetView.append(grid);
      assetReady = true;
    }
    mode = next;
    updateSoundMode();
    keys.clear();
    canvas.dataset.mode = next;
    canvas.hidden = next === 'assets';
    assetView.hidden = next !== 'assets';
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.mode === next));
    if (next === 'play') instructions.innerHTML = playInstructions;
    else instructions.textContent = {
      source: '用来拆分资产的单张概念图。',
      map: '绿色是可走地面，珊瑚色是阻挡，蓝色虚线是裁切轮廓。',
      assets: '棋盘格显示透明区域。可下载图层与动画 PNG。',
    }[next];
    updateInteractionOverlay(performance.now());
  }

  canvas.addEventListener('pointerdown', event => {
    if (mode !== 'play') return;
    canvas.focus({ preventScroll: true });
    const rect = canvas.getBoundingClientRect();
    const target = { x: (event.clientX - rect.left) / rect.width * width, y: (event.clientY - rect.top) / rect.height * height };
    const spot = interactionPoints.find(({ position, radius }) => distance(target, position) <= radius);
    goTo(spot?.position ?? target);
  });
  window.addEventListener('keydown', event => {
    if (mode !== 'play' || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!directions[event.code]) return;
    if (document.activeElement instanceof HTMLAnchorElement || document.activeElement instanceof HTMLButtonElement) return;
    event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', updateSoundMode);
  soundToggle.addEventListener('click', async () => {
    soundToggle.disabled = true;
    try {
      await sound.setEnabled(!soundEnabled);
      soundEnabled = !soundEnabled;
      soundToggle.setAttribute('aria-pressed', String(soundEnabled));
      soundToggle.textContent = soundEnabled ? '关闭声音' : '开启声音';
    } catch {
      message('声音暂时无法播放，可以再试一次。');
    } finally {
      soundToggle.disabled = false;
      if (mode === 'play') canvas.focus({ preventScroll: true });
    }
  });
  for (const tab of tabs) tab.addEventListener('click', () => {
    const next = tab.dataset.mode as Mode;
    setMode(next);
    if (next === 'play') canvas.focus({ preventScroll: true });
  });
  action.addEventListener('click', () => { guideMission(); canvas.focus({ preventScroll: true }); });
  element('#reset').addEventListener('click', () => {
    reset();
    setMode('play');
    canvas.focus({ preventScroll: true });
  });

  let previousTime = performance.now();
  function tick(time: number) {
    const dt = Math.min((time - previousTime) / 1000, .035);
    previousTime = time;
    let breeze = 0;
    if (mode === 'play') {
      breeze = ambience.wind(time);
      move(dt);
      updateTriggers(time);
      sound.mix(player, breeze, time);
    }
    draw(time, breeze);
    updateHud();
    updateInteractionOverlay(time);
    requestAnimationFrame(tick);
  }

  reset();
  setMode('play');
  loadState.hidden = true;
  soundToggle.disabled = typeof AudioContext !== 'function';
  if (soundToggle.disabled) soundToggle.textContent = '声音不可用';
  canvas.dataset.ready = 'true';
  requestAnimationFrame(tick);
}

start().catch(error => {
  loadState.textContent = '场景加载失败，请刷新重试。';
  console.error(error);
});
