import { listWorks, readVideo, saveWork, deleteWork, renameWork } from './archive.js'

const byId = id => document.getElementById(id)
const pad = n => String(n).padStart(2, '0')

export function formatTime(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(pad).join(':')
}

function duration(work) {
  return work.seconds < 1 ? '不足 1 秒' : formatTime(work.seconds)
}

function size(bytes) {
  return bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB'
}

function filename(work) {
  const base = work.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[ .]+$/, '')
  return (base || '月渡') + '.' + work.ext
}

function thumbnail(canvas) {
  const small = document.createElement('canvas')
  small.width = 256
  small.height = Math.round(256 * canvas.height / canvas.width)
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height)
  return small.toDataURL('image/jpeg', .82)
}

export function setupLibrary({ takeOverStage, endDrag, message }) {
  const library = byId('library')
  const open = byId('open-library')
  const takes = byId('takes')
  const list = byId('works')
  const notice = byId('library-notice')
  const editor = byId('edit-work')
  const input = byId('work-name')
  const confirm = byId('confirm-edit')
  const cancel = byId('cancel-edit')
  const error = byId('edit-error')
  const screening = byId('screening')
  const video = byId('replay-video')
  const temporary = new Map()
  let works = []
  let editing
  let busy = false
  let available = true
  let replayUrl

  function notify(text) {
    notice.textContent = text
    notice.hidden = !text
    if (!library.open) message(text)
  }

  function updateControls(recording) {
    busy = recording
    open.disabled = busy
    takes.parentElement.hidden = busy || !works.length
    byId('record-hint').hidden = busy || works.length > 0 || !available
    byId('library-count').textContent = works.length || ''
  }

  function render(selected = takes.value) {
    works.sort((a, b) => b.created - a.created)
    takes.replaceChildren(...works.map(work =>
      new Option((temporary.has(work.id) ? '未保存 · ' : '') + work.name + ' · ' + duration(work), work.id)
    ))
    if (works.some(work => work.id === selected)) takes.value = selected
    updateControls(busy)
    if (!library.open) return

    const total = works.reduce((sum, work) => sum + work.size, 0)
    byId('library-info').textContent = works.length + ' 部 · ' + size(total)
    byId('library-empty').hidden = !!works.length || !available
    list.replaceChildren()
    for (const work of works) {
      const row = byId('work-row').content.firstElementChild.cloneNode(true)
      const find = selector => row.querySelector(selector)
      const title = find('h3')
      title.title = title.textContent = work.name
      find('time').textContent = new Date(work.created).toLocaleString('zh-CN', { hour12: false })
      find('.work-meta').textContent = [work.ext.toUpperCase(), size(work.size),
        work.rods ? '含操纵杆' : '纯舞台'].join(' · ')
      if (temporary.has(work.id)) {
        row.classList.add('temporary')
        find('.work-meta').textContent += ' · 未保存'
      }
      if (work.cover) find('img').src = work.cover
      find('.cover span').textContent = duration(work)
      find('.cover').onclick = find('.watch').onclick = () => showVideo(work, true)
      find('.download').onclick = () => showVideo(work, false)
      find('.rename').onclick = () => edit(work, false)
      find('.remove').onclick = () => edit(work, true)
      list.append(row)
    }
  }

  async function refresh() {
    try {
      const saved = await listWorks()
      works = [...works.filter(work => temporary.has(work.id)), ...saved]
      available = true
      notice.hidden = !temporary.size
      if (temporary.size) notify('未保存的作品仅在本页可用，请在刷新或关闭前导出。')
    } catch {
      available = false
      notify('无法读取本地作品库。请允许网站存储，录制后请先导出视频。')
    }
    render()
  }

  async function addClip(session) {
    const type = session.chunks[0].type || session.encoder.mimeType
    const blob = new Blob(session.chunks, { type })
    const date = new Date()
    const day = [date.getMonth() + 1, date.getDate()].map(pad).join('.')
    const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join('-')
    const work = {
      id: crypto.getRandomValues(new Uint32Array(4)).join('-'),
      name: '月渡 ' + day + ' ' + time,
      created: date.getTime(), seconds: session.seconds, rods: session.rods,
      size: blob.size, ext: type.includes('mp4') ? 'mp4' : 'webm',
    }
    try {
      work.cover = thumbnail(session.canvas)
    } catch {
      // A missing thumbnail must never prevent saving the performance.
    }
    const prefix = session.interrupted ? '已切到后台，录制自动停止。' : ''
    try {
      await saveWork(work, blob)
      message(prefix + '已自动保存到本地作品库 · ' + work.ext.toUpperCase() + ' · ' + size(blob.size))
    } catch (err) {
      temporary.set(work.id, blob)
      const reason = err.name === 'QuotaExceededError' ? '本地空间不足' : '本地保存失败'
      message(prefix + reason + '，此作品仅在本页可用，请在刷新或关闭前导出。')
    }
    works.unshift(work)
    render(work.id)
  }

  async function showVideo(work, play) {
    if (!work) return
    takes.value = work.id
    const fromLibrary = library.open
    if (play) {
      endDrag()
      takeOverStage()
    }
    try {
      const blob = temporary.get(work.id) || await readVideo(work.id)
      if (!blob) throw new Error('Missing video')
      if (play && (screening.open || busy || fromLibrary !== library.open)) return
      const link = play ? byId('save-replay') : document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = filename(work)
      if (!play) {
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        return
      }
      replayUrl = link.href
      byId('screening-title').textContent = work.name
      byId('close-replay').textContent = fromLibrary ? '返回作品库' : '返回舞台'
      video.src = replayUrl
      screening.showModal()
      video.play().catch(() => {
        if (screening.open && video.paused) byId('screening-title').textContent = '请点播放键回放'
      })
    } catch {
      notify('读取视频失败，请重新打开作品库，检查作品是否仍在。')
    }
  }

  function edit(work, remove) {
    editing = { work, remove }
    byId('edit-title').textContent = remove ? '删除作品？' : '重命名作品'
    input.disabled = input.hidden = remove
    input.value = work.name
    const warning = byId('remove-warning')
    warning.hidden = !remove
    warning.textContent = '将删除「' + work.name + '」及其本地视频。删除后无法恢复。'
    confirm.textContent = remove ? '确认删除' : '保存名称'
    confirm.classList.toggle('danger', remove)
    error.hidden = true
    editor.showModal()
    if (remove) cancel.focus()
    else input.select()
  }

  cancel.onclick = () => editor.close()
  editor.oncancel = event => { if (confirm.disabled) event.preventDefault() }
  byId('edit-form').onsubmit = async event => {
    event.preventDefault()
    const { work, remove } = editing
    const name = input.value.trim()
    if (!remove && !name) {
      error.textContent = '请输入作品名称。'
      error.hidden = false
      input.focus()
      return
    }
    confirm.disabled = cancel.disabled = true
    try {
      if (remove) {
        if (!temporary.delete(work.id)) await deleteWork(work.id)
        works = works.filter(item => item.id !== work.id)
      } else {
        if (!temporary.has(work.id)) await renameWork(work.id, name)
        work.name = name
      }
      editor.close()
      render(remove ? takes.value : work.id)
      notify(temporary.size ? '未保存的作品仅在本页可用，请在刷新或关闭前导出。' : '')
      message(temporary.size ? '仍有作品未保存，请在刷新或关闭前导出。' : '')
    } catch {
      error.textContent = '操作失败，请重新打开作品库后再试。'
      error.hidden = false
    } finally {
      confirm.disabled = cancel.disabled = false
    }
  }

  open.onclick = () => {
    endDrag()
    takeOverStage()
    list.replaceChildren()
    byId('library-info').textContent = '读取中…'
    byId('library-empty').hidden = true
    library.showModal()
    refresh()
  }
  byId('close-library').onclick = () => library.close()
  byId('replay').onclick = () => showVideo(works[takes.selectedIndex], true)
  byId('export-video').onclick = () => showVideo(works[takes.selectedIndex], false)
  video.addEventListener('error', () => {
    if (!screening.open) return
    screening.close()
    notify('浏览器无法回放这段视频，可导出后用本地播放器打开。')
  })
  byId('close-replay').onclick = () => screening.close()
  screening.addEventListener('close', () => {
    video.pause()
    video.removeAttribute('src')
    video.load()
    byId('save-replay').removeAttribute('href')
    URL.revokeObjectURL(replayUrl)
  })

  refresh()
  return { addClip, updateControls }
}
