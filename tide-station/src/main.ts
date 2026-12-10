import { startPhoto } from './photo'
import { sceneButtons, stage, status } from './scene-ui'
import type { SceneKey } from './scenes'
import './style.css'

const station = document.querySelector<HTMLElement>('.station')!
const photoMode = document.querySelector<HTMLButtonElement>('#photo-mode')!
const note = document.querySelector<HTMLElement>('#render-note')!
const settings = document.querySelector<HTMLDialogElement>('#graphics-help')!
const instructions = document.querySelector<HTMLElement>('#graphics-instructions')!
const settingsAddress = document.querySelector<HTMLInputElement>('#settings-address')!
const copySettings = document.querySelector<HTMLButtonElement>('#copy-settings')!
const feedback = document.querySelector<HTMLElement>('#graphics-feedback')!
let lifecycle: AbortController | undefined

function currentScene(): SceneKey {
  return sceneButtons.find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.scene as SceneKey ?? 'station'
}

function rememberMode(photo: boolean) {
  const url = new URL(location.href)
  if (photo) url.searchParams.set('mode', 'photo')
  else url.searchParams.delete('mode')
  history.replaceState(history.state, '', url)
}

async function switchRenderer(photo: boolean, key = currentScene(), fallback = false) {
  lifecycle?.abort()
  lifecycle = new AbortController()
  const { signal } = lifecycle
  stage.removeAttribute('data-aiming')
  stage.removeAttribute('data-dragging')
  photoMode.setAttribute('aria-pressed', String(photo))
  station.dataset.renderMode = photo ? 'photo' : 'webgl'
  note.textContent = photo ? (fallback ? '3D 不可用 · 已切换到照片模式' : '照片模式') : ''
  if (photo) {
    if (!startPhoto(key, signal)) station.dataset.renderMode = 'still'
    return
  }

  status.hidden = false
  status.textContent = '正在启动 3D 场景…'
  function fallbackToPhoto(error: unknown, failedScene = key) {
    if (signal.aborted) return
    console.warn('3D 场景启动或渲染失败', error)
    void switchRenderer(true, failedScene, true)
  }

  try {
    const { startWebGL } = await import('./webgl')
    if (!signal.aborted) startWebGL(key, signal, fallbackToPhoto)
  } catch (error) {
    fallbackToPhoto(error)
  }
}

function graphicsSettings() {
  const ua = navigator.userAgent
  if (/Mobi|Android|iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return { text: '请用系统浏览器打开此链接，并更新到最新版本。更新后返回这里重试 3D。' }
  }
  const chromiumSteps = '将下方地址粘贴到浏览器地址栏，开启「使用图形加速（如果可用）」，重启浏览器后返回这里重试 3D。'
  if (/Edg\//.test(ua)) return { address: 'edge://settings/system', text: chromiumSteps }
  if (/Firefox\//.test(ua)) return {
    address: 'about:preferences#general',
    text: '将下方地址粘贴到 Firefox 地址栏，在「性能」中取消勾选「使用推荐的性能设置」，再开启「使用硬件加速（如果可用）」。重启浏览器后重试 3D。',
  }
  if (/Chrome\//.test(ua) && !/OPR\/|Vivaldi\//.test(ua)) return { address: 'chrome://settings/system', text: chromiumSteps }
  return { text: '请更新浏览器和系统。如果在应用内预览，请在系统浏览器中打开页面，再重试 3D。' }
}

photoMode.addEventListener('click', () => {
  const photo = photoMode.getAttribute('aria-pressed') !== 'true'
  rememberMode(photo)
  void switchRenderer(photo)
})

document.querySelector('#browser-settings')!.addEventListener('click', () => {
  const { address, text } = graphicsSettings()
  document.querySelector<HTMLElement>('#settings-location')!.hidden = !address
  settingsAddress.value = address ?? ''
  instructions.textContent = text
  feedback.textContent = ''
  settings.showModal()
})

copySettings.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(settingsAddress.value)
    feedback.textContent = '地址已复制，粘贴到浏览器地址栏即可。'
  } catch {
    settingsAddress.focus()
    settingsAddress.select()
    feedback.textContent = '地址已选中，请复制后粘贴到浏览器地址栏。'
  }
})

document.querySelector('#retry-3d')!.addEventListener('click', () => {
  settings.close()
  rememberMode(false)
  void switchRenderer(false)
})

void switchRenderer(new URLSearchParams(location.search).get('mode') === 'photo')
