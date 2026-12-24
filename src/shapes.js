import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const tau = Math.PI * 2
export function randomSequence(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
}
export function group(parent, x = 0, y = 0, z = 0) {
  const item = new T.Group()
  item.position.set(x, y, z)
  parent.add(item)
  return item
}
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}

const materials = new Map()
function matte(color) {
  if (color.isMaterial) return color
  if (!materials.has(color)) materials.set(color, new T.MeshLambertMaterial({ color }))
  return materials.get(color)
}
const sphere = new T.SphereGeometry(1, 18, 12)
const bead = new T.SphereGeometry(1, 7, 5)
export function ball(parent, color, x, y, z, rx, ry = rx, rz = rx) {
  const object = mesh(parent, rx < .059 ? bead : sphere, matte(color), x, y, z)
  object.scale.set(rx, ry, rz)
  return object
}
export function box(parent, color, x, y, z, w, h, d, bevel = 0) {
  const geo = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new T.BoxGeometry(w, h, d)
  return mesh(parent, geo, matte(color), x, y, z)
}
export function cylinder(parent, color, x, y, z, top, bottom, h, n = 18) {
  return mesh(parent, new T.CylinderGeometry(top, bottom, h, n), matte(color), x, y, z)
}
export function path(parent, color, radius, points, steps = 18, sides = 7) {
  const spline = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  return mesh(parent, new T.TubeGeometry(spline, steps, radius, sides), matte(color))
}

// Merge static toy parts once, keeping the colours as vertex attributes.
export function batch(root) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const buckets = new Map()
  root.traverse(o => {
    if (!o.isMesh) return
    const m = o.material
    const key = m.isMeshLambertMaterial ? 'matte' : m
    if (!buckets.has(key)) buckets.set(key, [])
    const geo = o.geometry.index ? o.geometry.clone() : o.geometry.clone().setIndex(
      Array.from({ length: o.geometry.attributes.position.count }, (_, i) => i)
    )
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
    if (key === 'matte') {
      const colors = new Float32Array(geo.attributes.position.count * 3)
      for (let k = 0; k < colors.length; k += 3) m.color.toArray(colors, k)
      geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    }
    buckets.get(key).push(geo)
  })
  root.clear()
  for (const [key, geometries] of buckets) {
    const material = key === 'matte' ? new T.MeshLambertMaterial({ vertexColors: true }) : key
    mesh(root, mergeGeometries(geometries), material)
  }
  return root
}

export function paint(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
let shadowTexture
const plane = new T.PlaneGeometry(1, 1)
export function shadow(parent, x, z, w, d, opacity = .56, y = .008, color = 0x19335a) {
  shadowTexture ??= paint(128, ctx => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, '#fff')
    gradient.addColorStop(.55, '#ffffff66')
    gradient.addColorStop(1, '#ffffff00')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
  const material = new T.MeshBasicMaterial({
    map: shadowTexture, color, transparent: true, opacity, depthWrite: false,
  })
  const item = mesh(parent, plane, material, x, y, z)
  item.scale.set(w, d, 1)
  item.rotation.x = -Math.PI / 2
  return item
}
