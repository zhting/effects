import type { Tool } from './projectiles'
import { photoAspect, scenes, type SceneKey } from './scenes'
import { sceneButtons, showScene, stage, status } from './scene-ui'
import { createPhotoEffects, type Point } from './photo-effects'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function startPhoto(initialScene: SceneKey, signal: AbortSignal) {
  const frame = document.createElement('div')
  frame.className = 'photo-frame'
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 540
  canvas.setAttribute('aria-hidden', 'true')
  frame.append(canvas)
  stage.prepend(frame)
  let context: CanvasRenderingContext2D | null = null
  try {
    context = canvas.getContext('2d')
  } catch (error) {
    console.warn('Canvas 2D unavailable', error)
  }
  const effects = context && createPhotoEffects(context, matchMedia('(prefers-reduced-motion: reduce)').matches)
  const coarsePointer = matchMedia('(pointer: coarse)').matches
  const hint = document.querySelector<HTMLElement>('#hint')!
  const reticle = document.querySelector<HTMLElement>('#reticle')!
  const power = document.querySelector<HTMLInputElement>('#power')!
  const angle = document.querySelector<HTMLInputElement>('#angle')!
  const flash = document.querySelector<HTMLButtonElement>('#flash')!
  const maps = [...document.querySelectorAll<HTMLButtonElement>('[data-map]')]
  const tools = [...document.querySelectorAll<HTMLButtonElement>('[data-tool]')]
  const center = { x: canvas.width / 2, y: canvas.height / 2 }
  let scene = initialScene
  let image: HTMLImageElement | undefined
  let split = false
  let tool: Tool = 'glow'
  let flashlight = false
  let zoom = 1
  let offset = { x: 0, y: 0 }
  let aim = center
  let insidePhoto = false
  let ready = false
  let raf = 0
  let drag: { id: number; start: Point; origin: Point; moved: boolean } | undefined

  function render(now: number) {
    raf = 0
    if (!effects || split || !ready) return
    if (effects.render(now, Number(power.value) / 100, Number(angle.value), flashlight ? aim : undefined)) refresh()
  }

  function refresh() {
    if (effects && !raf) raf = requestAnimationFrame(render)
  }

  function layout() {
    const { clientWidth, clientHeight } = stage
    const width = Math.min(clientWidth, clientHeight * photoAspect) * zoom
    const height = width / photoAspect
    const maxX = Math.max(0, (width - clientWidth) / 2)
    const maxY = Math.max(0, (height - clientHeight) / 2)
    offset.x = clamp(offset.x, -maxX, maxX)
    offset.y = clamp(offset.y, -maxY, maxY)
    frame.style.width = width + 'px'
    frame.style.height = height + 'px'
    frame.style.left = ((clientWidth - width) / 2 + offset.x) + 'px'
    frame.style.top = ((clientHeight - height) / 2 + offset.y) + 'px'
  }

  function reset() {
    zoom = 1
    offset = { x: 0, y: 0 }
    aim = center
    layout()
    refresh()
  }

  function loadImage() {
    const source = scenes[scene]
    const next = new Image()
    next.alt = source.title + (split ? '分割图' : '照片')
    image?.remove()
    image = next
    ready = false
    canvas.hidden = true
    status.hidden = false
    status.textContent = '正在载入' + next.alt + '…'
    next.onload = () => {
      if (signal.aborted || image !== next) return
      frame.prepend(next)
      ready = true
      canvas.hidden = split || !effects
      status.hidden = true
      refresh()
    }
    next.onerror = () => {
      if (signal.aborted || image !== next) return
      status.textContent = '图片载入失败，点击场景名称重试。'
    }
    next.src = split ? source.segments : source.photo
  }

  function setLayer(segmentation: boolean) {
    for (const button of maps) button.setAttribute('aria-pressed', String(button.dataset.map === (segmentation ? '3' : '0')))
    const action = effects && !segmentation ? '点击照片投掷' : '观看照片'
    hint.textContent = coarsePointer ? action : action + ' · 滚动缩放'
    stage.removeAttribute('data-aiming')
    if (!image || split !== segmentation) {
      split = segmentation
      loadImage()
    }
  }

  function setTool(kind: Tool) {
    tool = kind
    setLayer(false)
    for (const button of tools) button.setAttribute('aria-pressed', String(button.dataset.tool === tool))
  }

  function changeScene(key: SceneKey) {
    if (key === scene && ready) return
    scene = key
    effects?.clear()
    showScene(scene, '照片')
    reset()
    loadImage()
  }

  function locate(event: PointerEvent) {
    const photo = frame.getBoundingClientRect()
    if (!photo.width || !photo.height) return
    const x = (event.clientX - photo.left) / photo.width
    const y = (event.clientY - photo.top) / photo.height
    insidePhoto = x >= 0 && x <= 1 && y >= 0 && y <= 1
    aim = insidePhoto ? { x: x * canvas.width, y: y * canvas.height } : center
    const stageRect = stage.getBoundingClientRect()
    reticle.style.left = (event.clientX - stageRect.left) + 'px'
    reticle.style.top = (event.clientY - stageRect.top) + 'px'
    stage.toggleAttribute('data-aiming', Boolean(effects && ready && !split && insidePhoto && event.pointerType === 'mouse'))
    if (flashlight) refresh()
  }

  function launch(point: Point) {
    if (!effects || !ready || split) return
    effects.launch(tool, point)
    refresh()
  }

  function toggleFlashlight() {
    if (!effects) return
    flashlight = !flashlight
    flash.setAttribute('aria-pressed', String(flashlight))
    if (flashlight) setLayer(false)
    refresh()
  }

  stage.addEventListener('pointerdown', (event) => {
    if (!ready || drag || event.button !== 0) return
    locate(event)
    if (!insidePhoto) return
    stage.setPointerCapture(event.pointerId)
    drag = { id: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin: { ...offset }, moved: false }
  }, { signal })
  stage.addEventListener('pointermove', (event) => {
    if (drag && drag.id !== event.pointerId) return
    if (drag) {
      const x = event.clientX - drag.start.x
      const y = event.clientY - drag.start.y
      drag.moved ||= Math.hypot(x, y) > 5
      if (zoom > 1 && drag.moved) {
        stage.setAttribute('data-dragging', '')
        offset = { x: drag.origin.x + x, y: drag.origin.y + y }
        layout()
      }
    }
    locate(event)
  }, { signal })
  stage.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.id) return
    locate(event)
    if (!drag.moved && insidePhoto) launch(aim)
    drag = undefined
    stage.removeAttribute('data-dragging')
  }, { signal })
  stage.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId !== drag?.id) return
    drag = undefined
    stage.removeAttribute('data-dragging')
  }, { signal })
  stage.addEventListener('pointerleave', () => {
    stage.removeAttribute('data-aiming')
    aim = center
    if (flashlight) refresh()
  }, { signal })
  stage.addEventListener('wheel', (event) => {
    event.preventDefault()
    zoom = clamp(zoom * Math.exp(-event.deltaY * .0011), 1, 2.5)
    layout()
  }, { signal, passive: false })
  window.addEventListener('resize', layout, { signal })
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(layout)
  observer?.observe(stage)
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(raf)
    observer?.disconnect()
    frame.remove()
  }, { once: true })

  for (const button of sceneButtons) button.addEventListener('click', () => changeScene(button.dataset.scene as SceneKey), { signal })
  for (const button of maps) button.addEventListener('click', () => setLayer(button.dataset.map === '3'), { signal })
  for (const button of tools) button.addEventListener('click', () => setTool(button.dataset.tool as Tool), { signal })
  for (const input of [power, angle]) input.addEventListener('input', refresh, { signal })
  document.querySelector('#reset')!.addEventListener('click', reset, { signal })
  document.querySelector('#clear')!.addEventListener('click', () => {
    effects?.clear()
    refresh()
  }, { signal })
  flash.addEventListener('click', toggleFlashlight, { signal })
  document.addEventListener('keydown', (event) => {
    if (!effects || event.repeat || event.metaKey || event.ctrlKey || event.altKey || (event.target instanceof Element && event.target.closest('input, dialog'))) return
    const key = event.key.toLowerCase()
    if (key === 'f') toggleFlashlight()
    if (key === 'g' || key === 'p') {
      setTool(key === 'g' ? 'glow' : 'paint')
      launch(aim)
    }
    if ((key === 'enter' || key === ' ') && event.target === stage && !split) {
      event.preventDefault()
      launch(center)
    }
  }, { signal })

  flash.setAttribute('aria-pressed', 'false')
  setTool('glow')
  showScene(scene, '照片')
  layout()
  return Boolean(effects)
}
