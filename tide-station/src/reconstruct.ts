import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { depthFar, depthHeight, depthWidth, eyeHeight, photoAspect, photoFov, type SceneSource } from './scenes'
import { surfaceFragment, surfaceVertex, glowLimit, paintLimit } from './shaders'

export type ReconstructedStation = Awaited<ReturnType<typeof reconstructStation>>

function makeSurfaces(pixels: Uint8Array, camera: T.PerspectiveCamera, compact: boolean) {
  const width = compact ? 352 : depthWidth
  const height = compact ? 198 : depthHeight
  const count = width * height
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const uvs = new Float32Array(count * 2)
  const depths = new Float32Array(count)
  const solid: number[] = [], seams: number[] = []
  const vertical = Math.tan(T.MathUtils.degToRad(camera.fov * .5))
  const point = new T.Vector3()

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const u = (x + .5) / width, v = (y + .5) / height
      const index = (Math.floor(v * depthHeight) * depthWidth + Math.floor(u * depthWidth)) * 4
      const depth = ((pixels[index] << 8) | pixels[index + 1]) * depthFar / 65535
      depths[i] = depth
      point.set((2 * u - 1) * vertical * photoAspect * depth, (2 * v - 1) * vertical * depth, -depth)
        .applyMatrix4(camera.matrixWorld)
        .toArray(positions, i * 3)
      point.set(pixels[index + 2] / 127.5 - 1, pixels[index + 3] / 127.5 - 1, 0)
      point.z = 1 - Math.abs(point.x) - Math.abs(point.y)
      const fold = Math.max(0, -point.z)
      point.x -= Math.sign(point.x) * fold
      point.y -= Math.sign(point.y) * fold
      point.normalize().toArray(normals, i * 3)
      uvs[i * 2] = u
      uvs[i * 2 + 1] = v
    }
  }

  function triangle(a: number, b: number, c: number) {
    const near = Math.min(depths[a], depths[b], depths[c])
    const far = Math.max(depths[a], depths[b], depths[c])
    const target = far - near <= .12 + near * .05 ? solid : seams
    target.push(a, b, c)
  }
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const a = y * width + x, b = a + 1, c = a + width, d = c + 1
      if (Math.abs(depths[a] - depths[d]) < Math.abs(depths[b] - depths[c])) {
        triangle(a, b, d)
        triangle(a, d, c)
      } else {
        triangle(a, b, c)
        triangle(b, d, c)
      }
    }
  }

  const position = new T.BufferAttribute(positions, 3)
  const normal = new T.BufferAttribute(normals, 3)
  const uv = new T.BufferAttribute(uvs, 2)
  function surface(faces: number[]) {
    return new T.BufferGeometry()
      .setAttribute('position', position)
      .setAttribute('normal', normal)
      .setAttribute('uv', uv)
      .setIndex(faces)
  }
  return { solid: surface(solid), seams: surface(seams) }
}

export async function reconstructStation(source: SceneSource, compact: boolean, signal: AbortSignal) {
  const loader = new T.ImageLoader()
  const [image, segments, buffer] = await Promise.all([
    loader.loadAsync(source.photo),
    loader.loadAsync(source.segments),
    fetch(source.depth, { signal }).then(async response => {
      if (!response.ok) throw new Error('Depth file failed to load.')
      return response.arrayBuffer()
    }),
  ])
  signal.throwIfAborted()
  if (buffer.byteLength !== depthWidth * depthHeight * 4) throw new Error('Unexpected depth map dimensions.')

  const camera = new T.PerspectiveCamera(photoFov, photoAspect, .045, depthFar + 2)
  const pitch = T.MathUtils.degToRad(source.pitch)
  const focus = new T.Vector3(0, eyeHeight + source.focusDistance * Math.sin(pitch), -source.focusDistance * Math.cos(pitch))
  camera.position.set(0, eyeHeight, 0)
  camera.lookAt(focus)
  camera.updateMatrixWorld()

  const pixels = new Uint8Array(buffer)
  const geometryMap = new T.DataTexture(pixels, depthWidth, depthHeight)
  geometryMap.needsUpdate = true
  const photo = new T.Texture(image)
  photo.colorSpace = T.SRGBColorSpace
  photo.anisotropy = 4
  photo.needsUpdate = true
  const segmentation = new T.Texture(segments)
  segmentation.colorSpace = T.SRGBColorSpace
  segmentation.minFilter = segmentation.magFilter = T.NearestFilter
  segmentation.generateMipmaps = false
  segmentation.needsUpdate = true

  const uniforms = {
    photo: { value: photo },
    geometryMap: { value: geometryMap },
    segmentation: { value: segmentation },
    sourceView: { value: camera.matrixWorldInverse },
    sourceProjection: { value: camera.projectionMatrix },
    farDepth: { value: depthFar },
    brightness: { value: .55 },
    keyDirection: { value: new T.Vector3() },
    torch: { value: 0 },
    torchOrigin: { value: new T.Vector3() },
    torchDirection: { value: new T.Vector3() },
    mode: { value: 0 },
    elapsed: { value: 0 },
    glowCount: { value: 0 },
    paintCount: { value: 0 },
    glowPosition: { value: Array.from({ length: glowLimit }, () => new T.Vector4()) },
    glowColor: { value: Array.from({ length: glowLimit }, () => new T.Color()) },
    paintPosition: { value: Array.from({ length: paintLimit }, () => new T.Vector4()) },
    paintNormal: { value: Array.from({ length: paintLimit }, () => new T.Vector3()) },
    paintColor: { value: Array.from({ length: paintLimit }, () => new T.Vector4()) },
  }

  const material = new T.ShaderMaterial({
    vertexShader: surfaceVertex, fragmentShader: surfaceFragment, side: T.DoubleSide, uniforms,
  })
  const shapes = makeSurfaces(pixels, camera, compact)
  const display = new T.Scene()
  display.background = new T.Color(0x101a20)
  // Seam triangles fill the small disocclusions from orbiting but never count as solid to projectiles.
  display.add(new T.Mesh(shapes.solid, material), new T.Mesh(shapes.seams, material))
  const collision = new MeshBVH(shapes.solid)
  function hit(ray: T.Ray, limit = Infinity) {
    return collision.raycastFirst(ray, T.FrontSide, 0, limit)
  }
  function dispose() {
    shapes.solid.dispose()
    shapes.seams.dispose()
    material.dispose()
    photo.dispose()
    geometryMap.dispose()
    segmentation.dispose()
  }
  return { display, uniforms, camera, focus, hit, dispose }
}
