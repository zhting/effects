import { createAtmosphere, createSoundscape } from './atmosphere.js'
import { setupRecorder } from './recorder.js'

const byId = (id) => document.getElementById(id)
const stage = byId('stage')
const subtitle = byId('subtitle')
const playButton = byId('play')
const rodToggle = byId('rods')
const rig = byId('rig')
const atmosphere = createAtmosphere(byId('atmosphere'))
const soundscape = createSoundscape()

const initial = {
  ferrier: { x: 39, y: 84, tilt: 0, joint: 0, height: 0, arm: 10, elbow: 58, wrist: 5, pose: 'still' },
  crane: { x: 65, y: 85, tilt: 0, joint: 0, height: 0, wing: 24, pose: 'still' },
}
const actors = structuredClone(initial)
const actorNodes = Object.fromEntries(
  [...document.querySelectorAll('.puppet')].map((node) => [node.dataset.actor, node]),
)
const choices = [...document.querySelectorAll('[data-actor-choice]')]
const poseButtons = [...document.querySelectorAll('[data-pose]')]
const lightButtons = [...document.querySelectorAll('[data-light-choice]')]

const channels = {
  ferrier: ['tilt', 'joint', 'height', 'arm', 'elbow', 'wrist'],
  crane: ['tilt', 'joint', 'height', 'wing'],
}
const poses = {
  ferrier: { still: [0, 0, 0, 10, 58, 5], greet: [9, 18, 1, 48, 67, -18], turn: [-11, -22, 0, -8, 100, 32] },
  crane: { still: [0, 0, 0, 24], greet: [-6, -21, 0, 4], turn: [12, 21, 5, 93] },
}

// Each actor track starts with x, y, followed by its controls in channel order.
const keyframes = [
  [0,    [30, 85, -3, 0, 0, 0, 51, 9],     [77, 81, -6, 8, 19, 80]],
  [3.6,  [37, 85, 3, 5, 0, 12, 62, 3],     [70, 85, 0, 4, 0, 6]],
  [7,    [40, 85, 9, 18, 0, 39, 77, -15],  [64, 85, -6, -16, 0, 2]],
  [10.5, [40, 85, 4, 7, 0, 24, 60, -21],   [63, 85, -4, -22, 0, 12]],
  [13,   [44, 85, -4, -8, 0, 4, 73, 16],   [65, 85, 8, 13, 0, 31]],
  [17,   [51, 85, 4, 9, 0, 57, 62, -20],   [72, 80, 9, 20, 11, 82]],
  [20,   [56, 85, 0, 0, 0, 26, 63, 3],     [80, 73, 5, 9, 16, 76]],
]
const scenes = [
  { start: 0, number: '第一幕', name: '河上初见', line: '白鹤落在渡口，水面荡开一圈月光。' },
  { start: 6, number: '第二幕', name: '隔水问渡', line: '阿遥俯身问道：「你也要渡河吗？」' },
  { start: 13, number: '第三幕', name: '逐月而去', line: '白鹤向月飞去，阿遥循着水纹启程。' },
]
const duration = keyframes.at(-1)[0]
const sliders = {
  tilt: { control: byId('tilt'), unit: '°' },
  joint: { control: byId('joint'), unit: '°' },
  height: { control: byId('height'), unit: '' },
  arm: { control: byId('arm'), unit: '°' },
  elbow: { control: byId('elbow'), unit: '°' },
  wrist: { control: byId('wrist'), unit: '°' },
  wing: { control: byId('wing'), unit: '%' },
  light: { control: byId('light'), unit: '%' },
}

let selected = 'ferrier'
let playing = false
let elapsed = 0
let startedAt = 0
let frame = 0
let drag = null
let stageSize = { width: 0, height: 0 }

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const mix = (from, to, t) => from + (to - from) * t

function applyActor(id) {
  const { x, y, tilt, joint, height } = actors[id]
  const node = actorNodes[id]
  node.style.setProperty('--x', x + '%')
  node.style.setProperty('--y', (y - height * .68) + '%')
  node.style.setProperty('--tilt', tilt + 'deg')
  node.style.setProperty('--joint', joint + 'deg')
  if (id === 'ferrier') {
    for (const key of ['arm', 'elbow', 'wrist']) node.style.setProperty('--' + key, actors[id][key] + 'deg')
  } else {
    const spread = actors[id].wing / 100
    node.style.setProperty('--spread', mix(33, -54, spread) + 'deg')
    node.style.setProperty('--span', mix(.48, 1, spread))
    node.style.setProperty('--fan', mix(.45, 1, spread))
  }
  node.classList.toggle('is-posing', Math.abs(joint) >= .75)
}

function createRod(id, key, label, hint, position) {
  const node = document.createElement('div')
  node.className = 'rod'
  node.title = (id === 'crane' ? '白鹤' : '阿遥') + ' · ' + hint
  const shaft = document.createElement('div')
  shaft.className = 'rod-shaft'
  const grip = document.createElement('button')
  grip.className = 'rod-grip'
  grip.type = 'button'
  grip.setAttribute('aria-label', node.title + '，可用方向键')
  grip.append(document.createElement('span'))
  grip.firstChild.textContent = label
  node.append(shaft, grip)
  rig.append(node)
  const pin = actorNodes[id].querySelector('[data-pin="' + key + '"]')
  return { id, key, node, shaft, grip, pin, position }
}

const rods = [
  createRod('ferrier', 'joint', '头', '左右转头', .12),
  createRod('ferrier', 'body', '身', '拖动走位', .27),
  createRod('ferrier', 'arm', '臂', '拖动手臂，肩肘联动', .45),
  createRod('ferrier', 'wrist', '腕', '上下翻转手掌', .53),
  createRod('crane', 'joint', '颈', '左右摆动鹤颈', .61),
  createRod('crane', 'body', '身', '拖动走位', .775),
  createRod('crane', 'wing', '翼', '上提展翅，下压收拢', .91),
]

function drawRods() {
  rig.hidden = !rodToggle.checked
  if (rig.hidden) return
  const bounds = stage.getBoundingClientRect()
  const pins = rods.map(rod => rod.pin.getBoundingClientRect())
  const floor = bounds.height - (bounds.width < 540 ? 24 : 34)
  rods.forEach((rod, index) => {
    const x = pins[index].left - bounds.left
    const y = pins[index].top - bounds.top
    const active = drag?.node === rod.node
    const position = bounds.width < 550 ? (index + .5) / rods.length : rod.position
    const gripX = clamp(bounds.width * position + (active ? drag.dx : 0), 18, bounds.width - 18)
    const gripY = clamp(floor + (active ? drag.dy : 0), 18, bounds.height - 16)
    const dx = gripX - x
    const dy = gripY - y
    rod.node.classList.toggle('selected', rod.id === selected)
    rod.grip.style.left = gripX + 'px'
    rod.grip.style.top = gripY + 'px'
    rod.shaft.style.left = x + 'px'
    rod.shaft.style.top = y + 'px'
    rod.shaft.style.height = Math.hypot(dx, dy) + 'px'
    rod.shaft.style.transform = 'translateX(-50%) rotate(' + Math.atan2(-dx, dy) + 'rad)'
  })
}

function resize() {
  const { width, height } = stage.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  stageSize = { width, height }
  atmosphere.resize(width, height, dpr)
  drawRods()
}

function showSlider(key, value) {
  const { control, unit } = sliders[key]
  control.value = Math.round(value)
  control.style.setProperty('--fill', ((Number(control.value) - Number(control.min)) / (Number(control.max) - Number(control.min))) * 100 + '%')
  byId(key + '-value').value = control.value + unit
}

function showPose() {
  const actor = actors[selected]
  for (const key of channels[selected]) showSlider(key, actor[key])
  for (const button of poseButtons) button.setAttribute('aria-pressed', String(button.dataset.pose === actor.pose))
}

function selectActor(id) {
  selected = id
  for (const button of choices) button.setAttribute('aria-pressed', String(button.dataset.actorChoice === id))
  for (const [key, node] of Object.entries(actorNodes)) node.setAttribute('aria-pressed', String(id === key))
  byId('joint-label').textContent = id === 'crane' ? '鹤颈' : '转头'
  for (const key of ['arm', 'elbow', 'wrist', 'wing']) {
    sliders[key].control.closest('.range').hidden = !channels[id].includes(key)
  }
  showPose()
  drawRods()
}

function setLight(mode) {
  stage.dataset.light = mode
  atmosphere.setLight(mode)
  for (const button of lightButtons) button.setAttribute('aria-pressed', String(button.dataset.lightChoice === mode))
}

function setBrightness(value) {
  stage.style.setProperty('--light', (value / 100) * 1.09 + .13)
  showSlider('light', value)
}

function showScene(time, showLine) {
  const scene = scenes.findLast(({ start }) => time >= start)
  byId('cue-number').textContent = scene.number
  byId('cue-title').textContent = scene.name
  if (subtitle.textContent !== scene.line) subtitle.textContent = scene.line
  subtitle.hidden = !showLine
}

function showTransport() {
  const seconds = Math.floor(elapsed)
  byId('elapsed').textContent = '00:' + String(seconds).padStart(2, '0')
  byId('progress').style.width = (elapsed / duration) * 100 + '%'
  playButton.dataset.state = playing ? 'playing' : 'ready'
  byId('play-label').textContent = playing ? '暂停' : elapsed >= duration ? '重演短剧' : elapsed > 0 ? '继续演出' : '播放短剧'
}

function animateActors(time) {
  const index = keyframes.findIndex(([at], i) => i > 0 && time <= at)
  const [a, b] = [keyframes[index - 1], keyframes[index]]
  const linear = (time - a[0]) / (b[0] - a[0])
  const eased = linear * linear * (3 - 2 * linear)
  for (const [actorIndex, [id, actor]] of Object.entries(actors).entries()) {
    const from = a[actorIndex + 1]
    const to = b[actorIndex + 1]
    const track = ['x', 'y', ...channels[id]]
    track.forEach((key, i) => { actor[key] = mix(from[i], to[i], eased) })
    if (id === 'crane') actor.wing *= 1 + .21 * Math.sin(time * 6)
    actor.pose = ''
    applyActor(id)
  }
  showPose()
  drawRods()
}

function pause() {
  playing = false
  cancelAnimationFrame(frame)
  showTransport()
  showPose()
}

function tick(now) {
  if (!playing) return
  elapsed = clamp((now - startedAt) / 1000, 0, duration)
  animateActors(elapsed)
  showScene(elapsed, true)
  if (elapsed === duration) {
    pause()
    stage.classList.remove('is-performing')
    return
  }
  showTransport()
  frame = requestAnimationFrame(tick)
}

function togglePlay() {
  if (playButton.disabled) return
  endDrag()
  if (playing) {
    pause()
    return
  }
  if (elapsed >= duration) elapsed = 0
  playing = true
  startedAt = performance.now() - elapsed * 1000
  stage.classList.add('is-performing')
  tick(performance.now())
}

function takeOverStage() {
  if (!playing && !elapsed) return
  elapsed = 0
  pause()
  stage.classList.remove('is-performing')
  showScene(0, false)
}

function reset() {
  endDrag()
  for (const [id, actor] of Object.entries(actors)) {
    Object.assign(actor, initial[id])
    applyActor(id)
  }
  elapsed = 0
  pause()
  stage.classList.remove('is-performing')
  rodToggle.checked = true
  rodToggle.dispatchEvent(new Event('change'))
  selectActor('ferrier')
  setLight('moon')
  setBrightness(80)
  showScene(0, false)
}

function move(id, x, y) {
  const actor = actors[id]
  actor.x = clamp(x, 13, 87)
  const limits = id === 'crane' ? [53, 91] : [62, 91]
  actor.y = clamp(y, limits[0] + actor.height * .68, limits[1] + actor.height * .68)
  applyActor(id)
  drawRods()
}

function endDrag() {
  if (!drag) return
  const { node, pointer } = drag
  drag = null
  node.classList.remove('dragging')
  if (node.hasPointerCapture(pointer)) node.releasePointerCapture(pointer)
  drawRods()
}

function armGeometry() {
  const point = key => actorNodes.ferrier.querySelector('[data-pin="' + key + '"]').getBoundingClientRect()
  const shoulder = point('shoulder')
  const elbow = point('elbow')
  const wrist = point('arm')
  return {
    x: wrist.x - shoulder.x, y: wrist.y - shoulder.y,
    upper: Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y),
    lower: Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y),
  }
}

function bendArm(start, geometry, dx, dy) {
  // Solve the two rigid links in the shoulder's frame, keeping the elbow below the wrist.
  const { upper, lower } = geometry
  const x = geometry.x + dx
  const y = geometry.y + dy
  const rad = Math.PI / 180
  const cosine = (x * x + y * y - upper * upper - lower * lower) / (2 * upper * lower)
  const elbow = Math.min(135 * rad, Math.acos(clamp(cosine, -1, 1)))
  const offset = Math.atan2(lower * Math.sin(elbow), upper + lower * Math.cos(elbow))
  const angle = 90 + start.tilt - (Math.atan2(y, x) + offset) / rad
  const nearest = angle + 360 * Math.round((start.arm - angle) / 360)
  return { arm: clamp(nearest, -18, 120), elbow: elbow / rad }
}

function manipulate({ id, key, start, geometry, dx, dy }) {
  const { width, height } = stageSize
  if (key === 'body') {
    move(id, start.x + dx * 100 / width, start.y + dy * 100 / height)
    return
  }
  const actor = actors[id]
  if (key === 'arm') {
    Object.assign(actor, bendArm(start, geometry, dx, dy))
  } else {
    const delta = {
      joint: (dx + dy * .4) * 160 / height,
      wrist: (dy - dx * .5) * 450 / height,
      wing: (dx * .4 - dy) * 400 / height,
    }[key]
    const { min, max } = sliders[key].control
    actor[key] = clamp(start[key] + delta, Number(min), Number(max))
  }
  actor.pose = ''
  applyActor(id)
  showPose()
  drawRods()
}

function bindControl({ id, key, node }) {
  function begin() {
    takeOverStage()
    selectActor(id)
    return { id, key, node, start: { ...actors[id] }, geometry: key === 'arm' ? armGeometry() : null }
  }

  node.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return
    drag = { ...begin(), pointer: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 }
    node.setPointerCapture(event.pointerId)
    node.classList.add('dragging')
  })
  node.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId || drag.node !== node) return
    drag.dx = event.clientX - drag.x
    drag.dy = event.clientY - drag.y
    manipulate(drag)
  })
  node.addEventListener('lostpointercapture', (event) => {
    if (drag?.pointer === event.pointerId && drag.node === node) endDrag()
  })
  node.addEventListener('click', () => selectActor(id))
  node.addEventListener('keydown', (event) => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!direction || drag) return
    event.preventDefault()
    const [dx, dy] = direction
    const step = event.shiftKey ? .05 : .016
    manipulate({ ...begin(), dx: dx * step * stageSize.width, dy: dy * step * stageSize.height })
  })
}

for (const [id, node] of Object.entries(actorNodes)) bindControl({ node, id, key: 'body' })
for (const rod of rods) bindControl(rod)

for (const button of choices) button.addEventListener('click', () => selectActor(button.dataset.actorChoice))
for (const button of lightButtons) button.addEventListener('click', () => setLight(button.dataset.lightChoice))
for (const button of poseButtons) button.addEventListener('click', () => {
  takeOverStage()
  const pose = button.dataset.pose
  channels[selected].forEach((key, i) => { actors[selected][key] = poses[selected][pose][i] })
  actors[selected].pose = pose
  showPose()
  applyActor(selected)
  drawRods()
})

const jointKeys = new Set(Object.values(channels).flat())
for (const key of jointKeys) sliders[key].control.addEventListener('input', (event) => {
  const value = Number(event.currentTarget.value)
  takeOverStage()
  Object.assign(actors[selected], { [key]: value, pose: '' })
  showPose()
  applyActor(selected)
  drawRods()
})
sliders.light.control.addEventListener('input', (event) => setBrightness(Number(event.currentTarget.value)))
rodToggle.addEventListener('change', () => {
  endDrag()
  drawRods()
})
playButton.addEventListener('click', togglePlay)
byId('reset').addEventListener('click', reset)

const fullscreen = byId('fullscreen')
if (!document.fullscreenEnabled || !stage.requestFullscreen) fullscreen.hidden = true
fullscreen.addEventListener('click', async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await stage.requestFullscreen().catch(() => {})
})
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? '退出全屏' : '舞台全屏'
  fullscreen.setAttribute('aria-label', label)
  fullscreen.title = label
})

const soundButton = byId('sound')
soundButton.addEventListener('click', async () => {
  soundButton.disabled = true
  let on = false
  try {
    on = await soundscape.toggle()
  } catch {
    byId('sound-text').textContent = '环境音不可用'
    return
  }
  soundButton.disabled = false
  soundButton.setAttribute('aria-pressed', String(on))
  byId('sound-text').textContent = on ? '环境音开' : '环境音关'
})

document.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]')) return
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, textarea, select, [contenteditable]')) return
  if (event.key === '1' || event.key === '2') {
    const id = event.key === '1' ? 'ferrier' : 'crane'
    selectActor(id)
    actorNodes[id].focus({ preventScroll: true })
  }
  if (event.code === 'Space' && !event.repeat && !event.target.closest('a, button:not(.puppet)')) {
    event.preventDefault()
    togglePlay()
  }
})

new ResizeObserver(resize).observe(stage)
setupRecorder({ stage, rods, takeOverStage, endDrag })
reset()
