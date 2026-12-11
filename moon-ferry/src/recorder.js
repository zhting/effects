import { createFilm } from './film.js'
import { formatTime, setupLibrary } from './library.js'

const byId = id => document.getElementById(id)

function startEncoder(stream) {
  const types = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']
  for (const mimeType of types) {
    if (!MediaRecorder.isTypeSupported(mimeType)) continue
    try {
      const encoder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 })
      encoder.start(1000)
      return encoder
    } catch {
      // Some browsers advertise a container even when its encoder cannot start.
    }
  }
  throw new Error('No supported video encoder')
}

export function setupRecorder({ stage, rods, takeOverStage, endDrag }) {
  const record = byId('record')
  const clock = byId('record-clock')
  const status = byId('record-status')
  const includeRods = byId('record-rods')
  const rodToggle = byId('rods')
  const library = setupLibrary({ takeOverStage, endDrag, message })
  let active = null

  function message(text) {
    status.textContent = text
    status.hidden = !text
  }

  function updateControls(state) {
    const busy = state !== 'idle'
    record.dataset.state = state
    record.disabled = state === 'preparing' || state === 'finishing'
    byId('record-label').textContent = {
      idle: '录制表演', preparing: '准备中…', recording: '停止录制', finishing: '正在保存…',
    }[state]
    clock.hidden = state !== 'recording'
    byId('play').disabled = busy
    byId('reset').disabled = busy
    includeRods.disabled = busy || !rodToggle.checked
    rodToggle.disabled = busy && includeRods.checked
    library.updateControls(busy)
  }

  async function finish(session) {
    if (session !== active) return
    active = null
    cancelAnimationFrame(session.frame)
    session.stream?.getTracks().forEach(track => track.stop())
    stage.style.removeProperty('aspect-ratio')
    if (session.chunks.length && !session.failed) {
      await library.addClip(session)
    } else {
      message('这段录制未能保存。请检查浏览器的视频编码支持，或换用新版 Chrome、Edge 再试。')
    }
    updateControls('idle')
  }

  function stop() {
    if (!active || active.stopping) return
    active.stopping = true
    cancelAnimationFrame(active.frame)
    updateControls('finishing')
    if (!active.encoder) return
    active.seconds = (performance.now() - active.start) / 1000
    if (active.encoder.state !== 'inactive') active.encoder.stop()
  }

  async function start() {
    endDrag()
    takeOverStage()
    const session = { chunks: [], rods: includeRods.checked }
    active = session
    message('')
    updateControls('preparing')
    try {
      const film = await createFilm(stage, rods, session.rods)
      if (session.stopping) {
        finish(session)
        return
      }
      const { canvas, draw } = film
      session.canvas = canvas
      stage.style.aspectRatio = canvas.width + ' / ' + canvas.height
      draw()
      // The render loop paces frames. A second sampler can drop frames on slow devices.
      session.stream = canvas.captureStream()
      const encoder = startEncoder(session.stream)
      session.encoder = encoder
      session.start = performance.now()
      encoder.ondataavailable = event => {
        if (event.data.size) session.chunks.push(event.data)
      }
      encoder.onerror = () => {
        session.failed = true
        stop()
      }
      encoder.onstop = () => {
        session.seconds ??= (performance.now() - session.start) / 1000
        finish(session)
      }
      updateControls('recording')
      let nextFrame = session.start
      function frame(now) {
        if (session !== active || session.stopping) return
        if (now >= nextFrame) {
          try {
            draw()
          } catch {
            session.failed = true
            stop()
            return
          }
          nextFrame = Math.max(nextFrame + 1000 / 30, now)
          const time = formatTime((now - session.start) / 1000)
          if (byId('record-time').textContent !== time) byId('record-time').textContent = time
        }
        session.frame = requestAnimationFrame(frame)
      }
      frame(session.start)
    } catch {
      finish(session)
    }
  }

  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    record.disabled = true
    includeRods.disabled = true
    message('当前浏览器不支持舞台录制，请用新版 Chrome 或 Edge 打开。')
    return
  }

  record.addEventListener('click', () => active ? stop() : start())
  clock.addEventListener('click', stop)
  rodToggle.addEventListener('change', () => {
    if (!rodToggle.checked) includeRods.checked = false
    includeRods.disabled = !!active || !rodToggle.checked
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active && !active.stopping) {
      active.interrupted = true
      stop()
    }
  })
}
