import * as T from 'three'
import type { ReconstructedStation } from './reconstruct'
import { glowLimit, paintLimit } from './shaders'

export type Tool = 'glow' | 'paint'

type Ball = {
  kind: Tool
  body: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>
  halo?: T.Sprite
  color: T.Color
  motion: T.Vector3
  radius: number
  age: number
}
type Mark = { position: T.Vector3; normal: T.Vector3; color: T.Color; size: number; time: number }
type Droplet = { mesh: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>; motion: T.Vector3; life: number }

export function makeProjectiles({ display, hit, uniforms }: ReconstructedStation) {
  const balls: Ball[] = [], marks: Mark[] = [], droplets: Droplet[] = []
  const objects = new T.Group()
  display.add(objects)
  const sphere = new T.SphereGeometry(1, 18, 12)
  const palette = [0x5dfbe6, 0xfc768e, 0xffb944, 0x82a4ff, 0xd982fa]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 31)
  gradient.addColorStop(0, '#ffffffdd')
  gradient.addColorStop(.17, '#ffffff5e')
  gradient.addColorStop(.52, '#ffffff20')
  gradient.addColorStop(1, '#fff0')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  const haloMap = new T.CanvasTexture(canvas)
  const probe = new T.Ray(), step = new T.Vector3()
  const gravity = 11.5
  let throws = 0

  function removeBall(ball: Ball) {
    objects.remove(ball.body)
    ball.body.material.dispose()
    if (ball.halo) {
      objects.remove(ball.halo)
      ball.halo.material.dispose()
    }
  }

  function removeDroplet({ mesh }: Droplet) {
    objects.remove(mesh)
    mesh.material.dispose()
  }

  function launch(kind: Tool, aim: T.Ray) {
    const sameKind = balls.filter((ball) => ball.kind === kind)
    if (sameKind.length >= (kind === 'glow' ? glowLimit : 8)) {
      const oldest = sameKind[0]
      removeBall(oldest)
      balls.splice(balls.indexOf(oldest), 1)
    }
    const right = new T.Vector3().crossVectors(aim.direction, T.Object3D.DEFAULT_UP).normalize()
    const origin = aim.origin.clone().addScaledVector(right, .29).addScaledVector(aim.direction, .75)
    origin.y -= .26
    const destination = hit(aim, 24)?.point ?? aim.at(15, new T.Vector3())
    const motion = destination.clone().sub(origin)
    const duration = T.MathUtils.clamp(motion.length() / (kind === 'glow' ? 20 : 28), .17, .85)
    motion.divideScalar(duration)
    motion.y += .5 * gravity * duration
    const color = new T.Color(palette[(throws++ + (kind === 'paint' ? 1 : 0)) % palette.length])
    const radius = kind === 'glow' ? .105 : .088
    const body = new T.Mesh(sphere, new T.MeshBasicMaterial({
      color: kind === 'glow' ? color.clone().lerp(new T.Color(0xffffff), .6).multiplyScalar(3) : color,
    }))
    body.position.copy(origin)
    body.scale.setScalar(radius)
    objects.add(body)
    const ball: Ball = { kind, body, color, motion, radius, age: 0 }
    if (kind === 'glow') {
      ball.halo = new T.Sprite(new T.SpriteMaterial({
        map: haloMap, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: .85,
      }))
      ball.halo.position.copy(origin)
      ball.halo.scale.setScalar(1.42)
      objects.add(ball.halo)
    }
    balls.push(ball)
  }

  function splat(ball: Ball, point: T.Vector3, normal: T.Vector3, time: number) {
    const size = .3 + Math.random() * .18
    marks.push({ position: point, normal: normal.clone(), color: ball.color, time, size })
    if (marks.length > paintLimit) marks.shift()
    for (let i = 0; i < 11; i++) {
      const mesh = new T.Mesh(sphere, new T.MeshBasicMaterial({ color: ball.color }))
      mesh.position.copy(point).addScaledVector(normal, .04)
      mesh.scale.setScalar(.018 + Math.random() * .015)
      objects.add(mesh)
      const motion = new T.Vector3(Math.random() - .5, Math.random() - .38, Math.random() - .5)
        .multiplyScalar(6).addScaledVector(normal, 1.2 + Math.random())
      droplets.push({ mesh, motion, life: .36 + Math.random() * .34 })
    }
    while (droplets.length > 80) removeDroplet(droplets.shift()!)
  }

  function advance(delta: number, time: number) {
    for (let i = balls.length - 1; i >= 0; i--) {
      const ball = balls[i]
      const { body, motion, radius } = ball
      ball.age += delta
      motion.y -= gravity * delta
      step.copy(motion).multiplyScalar(delta)
      const distance = step.length()
      probe.set(body.position, step.normalize())
      const contact = distance > .00001 ? hit(probe, distance + radius) : null
      const normal = contact?.normal ?? contact?.face?.normal
      if (contact && normal && ball.kind === 'paint') {
        splat(ball, contact.point, normal, time)
        removeBall(ball)
        balls.splice(i, 1)
        continue
      }
      if (contact && normal) {
        body.position.copy(contact.point).addScaledVector(normal, radius + .006)
        const inward = Math.min(0, motion.dot(normal))
        motion.addScaledVector(normal, -1.51 * inward).multiplyScalar(normal.y > .65 ? .77 : .85)
      } else {
        body.position.addScaledVector(step, distance)
      }
      ball.halo?.position.copy(body.position)
      if (body.position.y < -2 || ball.age > (ball.kind === 'glow' ? 15 : 2.8)) {
        removeBall(ball)
        balls.splice(i, 1)
      }
    }
    for (let i = droplets.length - 1; i >= 0; i--) {
      const drop = droplets[i]
      drop.life -= delta
      if (drop.life <= 0 || drop.mesh.position.y < 0) {
        removeDroplet(drop)
        droplets.splice(i, 1)
      } else {
        drop.motion.y -= gravity * delta
        drop.mesh.position.addScaledVector(drop.motion, delta)
        drop.mesh.scale.multiplyScalar(Math.exp(-delta * 1.7))
      }
    }
  }

  function update(delta: number, time: number, colorView: boolean) {
    objects.visible = colorView
    const steps = Math.max(1, Math.ceil(delta / (1 / 90)))
    for (let i = 0; i < steps; i++) advance(delta / steps, time)
    let index = 0
    for (const ball of balls) {
      if (ball.kind !== 'glow') continue
      const { x, y, z } = ball.body.position
      const fade = Math.min(1, (15 - ball.age) * .75)
      uniforms.glowPosition.value[index].set(x, y, z, 3.8 * fade)
      uniforms.glowColor.value[index].copy(ball.color)
      if (ball.halo) ball.halo.material.opacity = fade * .85
      index++
    }
    uniforms.glowCount.value = index
    uniforms.paintCount.value = marks.length
    for (let i = 0; i < marks.length; i++) {
      const { position, normal, color, size, time } = marks[i]
      uniforms.paintPosition.value[i].set(position.x, position.y, position.z, size)
      uniforms.paintNormal.value[i].copy(normal)
      uniforms.paintColor.value[i].set(color.r, color.g, color.b, time)
    }
  }

  function clear() {
    for (const ball of balls) removeBall(ball)
    for (const drop of droplets) removeDroplet(drop)
    balls.length = marks.length = droplets.length = 0
    throws = 0
  }

  function isMoving(time: number) {
    const lastMark = marks.at(-1)
    return balls.length > 0 || droplets.length > 0 || (lastMark && time - lastMark.time < 1.4)
  }

  function dispose() {
    clear()
    display.remove(objects)
    sphere.dispose()
    haloMap.dispose()
  }

  return { launch, update, clear, isMoving, dispose }
}
