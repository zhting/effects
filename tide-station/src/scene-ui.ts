import { scenes, type SceneKey } from './scenes'

export const stage = document.querySelector<HTMLElement>('#stage')!
export const status = document.querySelector<HTMLElement>('#status')!
export const sceneButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-scene]')]

export function showScene(key: SceneKey, view: '照片' | '三维场景') {
  const { title, english, place } = scenes[key]
  document.querySelector('#scene-title')!.textContent = title
  document.querySelector('#scene-english')!.textContent = english
  document.querySelector('#scene-place')!.textContent = place
  stage.setAttribute('aria-label', title + view)
  for (const button of sceneButtons) button.setAttribute('aria-pressed', String(button.dataset.scene === key))
}
