import * as T from 'three'
import { reconstructStation, type ReconstructedStation } from './reconstruct'
import { makeProjectiles, type Tool } from './projectiles'
import { photoAspect, scenes, type SceneKey } from './scenes'
import './style.css'

const stage = document.querySelector<HTMLElement>('#stage')!
const status = document.querySelector<HTMLElement>('#status')!
const stationPage = document.querySelector<HTMLElement>('.station')!

function showNotice(message: string) {
  stationPage.setAttribute('data-notice-only', '')
  stage.removeAttribute('tabindex')
  stage.removeAttribute('aria-label')
  status.textContent = message
  status.hidden = false
}

function start() {
  const compact = matchMedia('(max-width: 680px)').matches
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const coarsePointer = matchMedia('(pointer: coarse)').matches
  const renderer = new T.WebGLRenderer({ antialias: !compact, alpha: false, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.25 : 1.5))
  renderer.domElement.setAttribute('aria-hidden', 'true')
  stage.prepend(renderer.domElement)
  const camera = new T.PerspectiveCamera()

  const sceneButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-scene]')]
  const title = document.querySelector<HTMLElement>('#scene-title')!
  const english = document.querySelector<HTMLElement>('#scene-english')!
  const place = document.querySelector<HTMLElement>('#scene-place')!
  const mapButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-map]')]
  const toolButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-tool]')]
  const power = document.querySelector<HTMLInputElement>('#power')!
  const angle = document.querySelector<HTMLInputElement>('#angle')!
  const flash = document.querySelector<HTMLButtonElement>('#flash')!
  const reset = document.querySelector<HTMLButtonElement>('#reset')!
  const clear = document.querySelector<HTMLButtonElement>('#clear')!
  const reticle = document.querySelector<HTMLElement>('#reticle')!
  const hint = document.querySelector<HTMLElement>('#hint')!
  const pointer = new T.Vector2()
  const raycaster = new T.Raycaster()
  const home = new T.Spherical()
  const view = home.clone()
  const aim = home.clone()
  const cameraOffset = new T.Vector3()
  let zoom = reducedMotion ? 1.02 : 1.13
  let wantedZoom = 1.02
  let tool: Tool = 'glow'
  let mode = 0
  let flashlight = false
  let lastFrame = performance.now()
  let elapsed = 0
  let invalidated = true
  let active: { key: SceneKey; station: ReconstructedStation; projectiles: ReturnType<typeof makeProjectiles> } | undefined
  let loading: AbortController | undefined
  let drag: { id: number; startX: number; startY: number; theta: number; phi: number; moved: boolean } | undefined

  function resize() {
    const { clientWidth: w, clientHeight: h } = stage
    camera.aspect = w / Math.max(1, h)
    renderer.setSize(w, h, false)
    invalidated = true
  }
  new ResizeObserver(resize).observe(stage)
  resize()

  function setMap(nextMode: number) {
    mode = nextMode
    invalidated = true
    const move = coarsePointer ? '拖动转动视角' : '拖动转动视角 · 滚动缩放'
    mapButtons.forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.map) === mode)))
    hint.textContent = mode === 0 ? move + ' · 点击投掷' : move
    stage.toggleAttribute('data-aiming', false)
  }

  function setTool(kind: Tool) {
    tool = kind
    setMap(0)
    toolButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tool === tool)))
  }

  function toggleFlashlight() {
    invalidated = true
    flashlight = !flashlight
    if (flashlight) setMap(0)
    flash.setAttribute('aria-pressed', String(flashlight))
  }

  function throwAtPointer(kind: Tool) {
    raycaster.setFromCamera(pointer, camera)
    active?.projectiles.launch(kind, raycaster.ray)
  }

  function locate(event: PointerEvent) {
    const rect = stage.getBoundingClientRect()
    const x = T.MathUtils.clamp(event.clientX - rect.left, 0, rect.width)
    const y = T.MathUtils.clamp(event.clientY - rect.top, 0, rect.height)
    pointer.set(x / rect.width * 2 - 1, 1 - y / rect.height * 2)
    if (flashlight) invalidated = true
    reticle.style.left = x + 'px'
    reticle.style.top = y + 'px'
    stage.toggleAttribute('data-aiming', event.pointerType === 'mouse' && mode === 0)
  }

  stage.addEventListener('pointerdown', (event) => {
    if (!active || drag || event.button !== 0) return
    locate(event)
    stage.setPointerCapture(event.pointerId)
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, theta: aim.theta, phi: aim.phi, moved: false }
  })
  stage.addEventListener('pointermove', (event) => {
    if (drag && event.pointerId !== drag.id) return
    locate(event)
    if (!drag) return
    const x = event.clientX - drag.startX, y = event.clientY - drag.startY
    if (Math.hypot(x, y) > 5) drag.moved = true
    if (!drag.moved) return
    stage.toggleAttribute('data-dragging', true)
    aim.theta = home.theta + T.MathUtils.clamp(drag.theta - home.theta - x * .001, -.049, .049)
    aim.phi = home.phi + T.MathUtils.clamp(drag.phi - home.phi + y * .001, -.041, .041)
  })
  stage.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.id) return
    locate(event)
    if (!drag.moved && mode === 0) throwAtPointer(tool)
    drag = undefined
    stage.removeAttribute('data-dragging')
  })
  stage.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId !== drag?.id) return
    drag = undefined
    stage.removeAttribute('data-dragging')
  })
  stage.addEventListener('pointerleave', () => {
    if (drag) return
    stage.removeAttribute('data-aiming')
    pointer.set(0, 0)
    if (flashlight) invalidated = true
  })
  stage.addEventListener('wheel', (event) => {
    event.preventDefault()
    wantedZoom = T.MathUtils.clamp(wantedZoom * Math.exp(-event.deltaY * .0011), 1, 1.65)
  }, { passive: false })
  for (const button of sceneButtons) button.addEventListener('click', () => void changeScene(button.dataset.scene as SceneKey))
  for (const button of mapButtons) button.addEventListener('click', () => setMap(Number(button.dataset.map)))
  for (const button of toolButtons) button.addEventListener('click', () => setTool(button.dataset.tool as Tool))
  flash.addEventListener('click', toggleFlashlight)
  clear.addEventListener('click', () => {
    active?.projectiles.clear()
    invalidated = true
  })
  for (const input of [angle, power]) {
    input.addEventListener('input', () => { invalidated = true })
  }
  reset.addEventListener('click', () => {
    aim.copy(home)
    wantedZoom = 1.02
  })
  document.addEventListener('keydown', (event) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement) return
    switch (event.key.toLowerCase()) {
      case 'p':
      case 'g':
        setTool(event.key.toLowerCase() === 'g' ? 'glow' : 'paint')
        throwAtPointer(tool)
        break
      case 'f':
        toggleFlashlight()
        break
      case 'enter':
      case ' ':
        if (event.target !== stage || mode !== 0) break
        event.preventDefault()
        pointer.set(0, 0)
        throwAtPointer(tool)
        break
    }
  })

  async function changeScene(key: SceneKey) {
    loading?.abort()
    if (active?.key === key) {
      status.hidden = true
      return
    }
    const source = scenes[key]
    const request = new AbortController()
    loading = request
    status.hidden = false
    status.textContent = '正在载入' + source.title + '…'
    try {
      const station = await reconstructStation(source, compact, request.signal)
      if (request.signal.aborted) {
        station.dispose()
        return
      }
      active?.projectiles.dispose()
      active?.station.dispose()
      active = { key, station, projectiles: makeProjectiles(station) }
      home.setFromVector3(station.camera.position.clone().sub(station.focus))
      view.copy(home)
      aim.copy(home)
      camera.near = station.camera.near
      camera.far = station.camera.far
      zoom = wantedZoom = 1.02
      pointer.set(0, 0)
      drag = undefined
      stage.removeAttribute('data-dragging')
      stage.removeAttribute('data-aiming')
      title.textContent = source.title
      english.textContent = source.english
      place.textContent = source.place
      stage.setAttribute('aria-label', source.title + '三维场景')
      sceneButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scene === key)))
      invalidated = true
      status.hidden = true
    } catch (error) {
      if (request.signal.aborted) return
      console.error(error)
      status.textContent = '场景载入失败，点击场景名称重试。'
    } finally {
      if (loading === request) loading = undefined
    }
  }

  function frame(now: number) {
    const delta = Math.min(.083, Math.max(0, (now - lastFrame) / 1000))
    lastFrame = now
    if (!active) return
    elapsed += delta
    const { station, projectiles } = active
    const { display, camera: photoCamera, focus, uniforms } = station
    const viewMoving = Math.abs(view.theta - aim.theta) + Math.abs(view.phi - aim.phi) + Math.abs(zoom - wantedZoom) > .0001
    const torchMoving = Math.abs(uniforms.torch.value - Number(flashlight)) > .001
    if (!invalidated && !viewMoving && !torchMoving && !projectiles.isMoving(elapsed - delta)) return
    invalidated = false
    const damping = reducedMotion ? 1 : 1 - Math.exp(-delta * 13)
    view.theta = T.MathUtils.lerp(view.theta, aim.theta, damping)
    view.phi = T.MathUtils.lerp(view.phi, aim.phi, damping)
    zoom = T.MathUtils.lerp(zoom, wantedZoom, damping)
    camera.position.copy(cameraOffset.setFromSpherical(view)).add(focus)
    camera.lookAt(focus)
    const crop = Math.min(1, photoAspect / camera.aspect)
    const orbit = Math.hypot(view.theta - home.theta, view.phi - home.phi)
    const projectedFov = Math.tan(T.MathUtils.degToRad(photoCamera.fov * .5)) * crop / (zoom * (1 + orbit * 1.15))
    camera.fov = T.MathUtils.radToDeg(Math.atan(projectedFov)) * 2
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const radians = T.MathUtils.degToRad(Number(angle.value))
    uniforms.keyDirection.value.set(Math.sin(radians), .54, Math.cos(radians)).normalize()
    uniforms.brightness.value = Number(power.value) / 100
    uniforms.mode.value = mode
    uniforms.elapsed.value = elapsed
    uniforms.torch.value = T.MathUtils.lerp(uniforms.torch.value, Number(flashlight), damping)
    raycaster.setFromCamera(pointer, camera)
    uniforms.torchOrigin.value.copy(camera.position)
    uniforms.torchDirection.value.copy(raycaster.ray.direction)
    projectiles.update(delta, elapsed, mode === 0)
    renderer.render(display, camera)
  }

  setMap(0)
  void changeScene('station')
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    loading?.abort()
    showNotice('图形连接已中断，刷新页面可重新载入场景。')
    renderer.setAnimationLoop(null)
  })
  renderer.domElement.addEventListener('webglcontextrestored', () => location.reload())
  renderer.setAnimationLoop(frame)
}

requestAnimationFrame(() => requestAnimationFrame(() => {
  try {
    start()
    stationPage.removeAttribute('data-notice-only')
  } catch (error) {
    showNotice('无法启动 3D 场景，请使用支持 WebGL 2 的浏览器。')
    console.error(error)
  }
}))
