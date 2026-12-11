import riverUrl from '../assets/river.webp'

const river = new Image()
river.src = riverUrl

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

// Follow the same nested CSS pivots as the live rig, including the sleeve mask.
function paintPart(ctx, node) {
  const style = getComputedStyle(node)
  if (style.visibility === 'hidden') return
  ctx.save()
  ctx.translate(parseFloat(style.left), parseFloat(style.top))
  if (style.transform !== 'none') {
    const [x, y] = style.transformOrigin.split(' ').map(parseFloat)
    ctx.translate(x, y)
    const m = new DOMMatrix(style.transform)
    ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f)
    ctx.translate(-x, -y)
  }
  if (node instanceof HTMLImageElement) {
    const width = parseFloat(style.width)
    const height = parseFloat(style.height)
    if (style.clipPath.startsWith('polygon(')) {
      ctx.beginPath()
      for (const point of style.clipPath.slice(8, -1).split(',')) {
        const [x, y] = point.trim().split(/\s+/).map(parseFloat)
        ctx.lineTo(x * width / 100, y * height / 100)
      }
      ctx.clip()
    }
    ctx.drawImage(node, 0, 0, width, height)
  } else {
    for (const child of node.children) {
      if (!child.hasAttribute('data-pin')) paintPart(ctx, child)
    }
    if (node.matches('.upper-arm, .forearm, .palm')) {
      ctx.beginPath()
      ctx.arc(0, 0, parseFloat(getComputedStyle(node.querySelector(':scope > i'), '::after').width) / 2, 0, 2 * Math.PI)
      ctx.fillStyle = '#f6d78e'
      ctx.strokeStyle = '#6c3512'
      ctx.fill()
      ctx.stroke()
    }
  }
  ctx.restore()
}

function paintScenery(ctx, filter, mist) {
  const { width, height } = ctx.canvas
  const scale = Math.max(width / river.width, height / river.height)
  const w = river.width * scale
  const h = river.height * scale
  ctx.filter = filter
  ctx.drawImage(river, (width - w) / 2, (height - h) * .38, w, h)
  ctx.filter = 'none'
  ctx.save()
  ctx.scale(width, height)
  const vignette = ctx.createRadialGradient(.48, .55, .17, .48, .55, .76)
  vignette.addColorStop(0, 'transparent')
  vignette.addColorStop(1, mist ? '#607f9560' : '#02091c80')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, 1, 1)
  const wash = ctx.createLinearGradient(0, 1, 0, mist ? .67 : .73)
  wash.addColorStop(0, mist ? '#09162c85' : '#050e22b5')
  wash.addColorStop(1, 'transparent')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, 1, 1)
  ctx.restore()
}

function paintRods(ctx, rods, bounds) {
  for (const rod of rods) {
    const pin = rod.pin.getBoundingClientRect()
    ctx.beginPath()
    ctx.moveTo(pin.left - bounds.left, pin.top - bounds.top)
    ctx.lineTo(parseFloat(rod.grip.style.left), parseFloat(rod.grip.style.top))
    ctx.lineWidth = 1.7
    ctx.strokeStyle = rod.node.classList.contains('selected') ? '#f3d696ca' : '#bea97cb8'
    ctx.stroke()
  }
}

function paintGrips(ctx, rods) {
  for (const { node, grip } of rods) {
    const x = parseFloat(grip.style.left)
    const y = parseFloat(grip.style.top)
    const active = node.classList.contains('dragging')
    const diameter = grip.firstChild.offsetWidth
    ctx.beginPath()
    ctx.arc(x, y, diameter / 2, 0, 2 * Math.PI)
    ctx.fillStyle = active ? '#e8c88b' : node.classList.contains('selected') ? '#542d22' : '#112334'
    ctx.fill()
    ctx.strokeStyle = '#ffe2a6'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = active ? '#261b13' : '#ffe2a6'
    ctx.font = 'bold ' + Math.round(diameter * .46) + 'px SimSun, serif'
    ctx.fillText(grip.textContent, x, y)
  }
}

export async function createFilm(stage, rods, includeRods) {
  const puppets = [...stage.querySelectorAll('.puppet')]
  await Promise.all([river, ...stage.querySelectorAll('.actor-art img')].map(image => image.decode()))
  const scenery = stage.querySelector('.scenery')
  const water = stage.querySelector('#atmosphere')
  const initial = stage.getBoundingClientRect()
  const ratio = initial.width / initial.height
  const height = Math.round(Math.min(720, 1280 / ratio) / 2) * 2
  const width = Math.abs(ratio - 1.78) < .01 ? 1280 : Math.round(height * ratio / 2) * 2
  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext('2d', { alpha: false })
  const background = makeCanvas(width, height).getContext('2d')
  const parts = makeCanvas(width, height).getContext('2d')
  const layers = puppets.map(node => ({
    node, art: node.querySelector('.actor-art'), image: makeCanvas(width, height).getContext('2d'),
  }))
  let backdropKey

  function draw() {
    const bounds = stage.getBoundingClientRect()
    const filter = getComputedStyle(scenery).filter
    const key = filter + stage.dataset.light
    if (key !== backdropKey) {
      paintScenery(background, filter, stage.dataset.light === 'mist')
      backdropKey = key
    }
    ctx.drawImage(background.canvas, 0, 0)
    ctx.drawImage(water, 0, 0, width, height)
    const scaleX = width / bounds.width
    const scaleY = height / bounds.height
    ctx.save()
    ctx.scale(scaleX, scaleY)
    if (includeRods) paintRods(ctx, rods, bounds)
    ctx.restore()
    layers.sort((a, b) => Number(getComputedStyle(a.node).zIndex) - Number(getComputedStyle(b.node).zIndex))
    for (const layer of layers) {
      const { node, art, image } = layer
      const artFilter = getComputedStyle(art).filter
      const pose = node.style.cssText + artFilter + bounds.width + '/' + bounds.height
      if (pose !== layer.pose) {
        const box = node.getBoundingClientRect()
        parts.clearRect(0, 0, width, height)
        parts.save()
        parts.scale(scaleX, scaleY)
        parts.translate(box.left - bounds.left, box.top - bounds.top)
        paintPart(parts, art)
        parts.restore()
        image.clearRect(0, 0, width, height)
        image.filter = artFilter
        image.drawImage(parts.canvas, 0, 0)
        layer.pose = pose
      }
      ctx.drawImage(image.canvas, 0, 0)
    }
    if (includeRods) {
      ctx.save()
      ctx.scale(scaleX, scaleY)
      paintGrips(ctx, rods)
      ctx.restore()
    }
  }
  return { canvas, draw }
}
