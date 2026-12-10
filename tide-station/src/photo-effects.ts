import type { Tool } from './projectiles'

export type Point = { x: number; y: number }

const glowColors = ['112, 250, 226', '148, 193, 255', '255, 203, 131']
const paintColors = ['#f65983', '#65d0c3', '#ffbc56', '#a58af2']

type Shot = {
  tool: Tool
  target: Point
  start: number
  color: string
  size: number
  drift: number
  specks: { angle: number; distance: number; size: number }[]
}

export function createPhotoEffects(ctx: CanvasRenderingContext2D, reducedMotion: boolean) {
  const { width, height } = ctx.canvas
  const shots: Shot[] = []
  let colorIndex = 0

  function launch(tool: Tool, target: Point) {
    const colors = tool === 'glow' ? glowColors : paintColors
    if (shots.length >= 24) shots.shift()
    shots.push({
      tool, target, start: performance.now(), color: colors[colorIndex++ % colors.length],
      size: Math.random() * 10 + 15,
      drift: target.x < width / 2 ? 55 : -55,
      specks: Array.from({ length: 14 }, () => ({
        angle: Math.random() * Math.PI * 2,
        distance: .8 + Math.random() * 1.4,
        size: .7 + Math.random() * 3.7,
      })),
    })
  }

  function spot(x: number, y: number, radius: number, color: string, intensity: number) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, `rgba(${color}, ${intensity})`)
    light.addColorStop(.32, `rgba(${color}, ${intensity * .48})`)
    light.addColorStop(1, `rgba(${color}, 0)`)
    ctx.fillStyle = light
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  function dot(x: number, y: number, radius: number) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  function paint(shot: Shot, age: number) {
    const { target: { x, y }, size, specks } = shot
    ctx.fillStyle = shot.color
    ctx.beginPath()
    for (let i = 0; i < 64; i++) {
      const phase = i / 64 * Math.PI * 2
      const distance = size * (.76 + .14 * Math.sin(phase * 7) + .12 * Math.cos(phase * 11 + size))
      ctx.lineTo(x + Math.cos(phase) * distance, y + Math.sin(phase) * distance * .8)
    }
    ctx.closePath()
    ctx.globalAlpha = .88
    ctx.fill()
    for (const speck of specks) {
      dot(x + Math.cos(speck.angle) * size * speck.distance, y + Math.sin(speck.angle) * size * speck.distance, speck.size)
    }
    const drip = Math.min(age / 1000, 1) * size * 1.5
    ctx.beginPath()
    ctx.moveTo(x - size * .2, y + size * .35)
    ctx.quadraticCurveTo(x - size * .27, y + size, x - size * .25, y + size * .62 + drip)
    ctx.strokeStyle = shot.color
    ctx.lineCap = 'round'
    ctx.lineWidth = size * .16
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  function render(now: number, strength: number, angle: number, flashlight: Point | undefined) {
    ctx.clearRect(0, 0, width, height)
    if (strength < .55) {
      ctx.fillStyle = `rgba(1, 10, 15, ${(.55 - strength) * .6})`
      ctx.fillRect(0, 0, width, height)
    }
    const lightX = width * (.5 + angle / 180)
    spot(lightX, height * .16, width * .68, '219, 237, 220', strength * .21)
    if (flashlight) spot(flashlight.x, flashlight.y, height * .42, '245, 246, 216', .54)

    let animating = false
    for (let i = shots.length - 1; i >= 0; i--) {
      if (shots[i].tool === 'glow' && now - shots[i].start > 4200) shots.splice(i, 1)
    }
    for (const shot of shots) {
      const age = Math.max(now - shot.start, 0)
      const flight = reducedMotion ? 0 : shot.tool === 'glow' ? 450 : 300
      const { x, y } = shot.target
      if (age < flight) {
        const t = age / flight
        const ballX = width * .52 + (x - width * .52) * t
        const ballY = height + (y - height) * t - Math.sin(t * Math.PI) * height * .18
        if (shot.tool === 'glow') spot(ballX, ballY, 92, shot.color, .66)
        ctx.fillStyle = shot.tool === 'glow' ? '#e1fff6' : shot.color
        dot(ballX, ballY, 10 - t * 5)
        animating = true
      } else if (shot.tool === 'paint') {
        const paintAge = reducedMotion ? 1000 : age - flight
        paint(shot, paintAge)
        animating ||= paintAge < 1000
      } else {
        const bounce = reducedMotion ? 0 : Math.min((age - flight) / 420, 1)
        const ballX = x + shot.drift * bounce
        const ballY = y - Math.sin(bounce * Math.PI) * 48
        const fade = Math.min(1, (4200 - age) / 850)
        spot(ballX, ballY, 115, shot.color, fade * .62)
        ctx.fillStyle = `rgba(${shot.color}, ${fade})`
        dot(ballX, ballY, 5.5)
        animating = true
      }
    }
    return animating
  }

  return { launch, render, clear: () => { shots.length = 0 } }
}
