import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'

const { sin, cos, PI } = Math
const { smoothstep, lerp } = THREE.MathUtils

// Bake the differently coloured shapes of each articulated part into one draw.
function oval(color, [x, y, z], [width, height, depth], tilt = 0, taper = 0, pitch = 0) {
  const geometry = new THREE.SphereGeometry(1, 14, 10)
  const vertices = geometry.getAttribute('position')
  if (taper) {
    for (let i = 0; i < vertices.count; i++) {
      const r = 1 - taper * vertices.getY(i)
      vertices.setX(i, vertices.getX(i) * r)
      vertices.setZ(i, vertices.getZ(i) * r)
    }
    geometry.computeVertexNormals()
  }
  geometry.scale(width, height, depth).rotateZ(tilt).rotateX(pitch).translate(x, y, z)
  geometry.deleteAttribute('uv')
  const tint = new THREE.Color(color)
  const colors = new Float32Array(vertices.count * 3)
  for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function part(parent, material, shapes, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(mergeGeometries(shapes), material)
  mesh.userData.wildlife = true
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

// The tapered tufts are part of the same mesh as the skin. Each follows the
// coat's grain, using the skin normal for shading even along the silhouette.
function coat(geometry, count, length, grain) {
  let seed = count
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const sampler = new MeshSurfaceSampler({ geometry }).setRandomGenerator(random).build()
  const p = new THREE.Vector3(), n = new THREE.Vector3(), tint = new THREE.Color()
  const direction = new THREE.Vector3(), side = new THREE.Vector3(), v = new THREE.Vector3()
  const positions = new Float32Array(count * 9)
  const colors = new Float32Array(count * 9)
  const normals = new Float32Array(count * 9)
  const indices = new Uint16Array(count * 3)
  for (let i = 0; i < count; i++) {
    const k = 9 * i
    sampler.sample(p, n, tint)
    grain(direction, p)
    side.crossVectors(direction, n).normalize().multiplyScalar(0.002 + 0.0045 * random())
    direction.addScaledVector(n, -direction.dot(n)).normalize()
    direction.addScaledVector(n, 0.32 + random() * 0.26).multiplyScalar(length * (0.45 + random() * 0.62))
    p.addScaledVector(n, -0.001)
    v.copy(p).sub(side).toArray(positions, k)
    v.copy(p).add(side).toArray(positions, k + 3)
    v.copy(p).add(direction).toArray(positions, k + 6)
    tint.multiplyScalar(0.56 + 0.8 * random())
    tint.toArray(colors, k)
    tint.toArray(colors, k + 3)
    tint.multiplyScalar(1.55).toArray(colors, k + 6)
    for (let j = 0; j < 3; j++) {
      indices[3 * i + j] = 3 * i + j
      n.toArray(normals, k + j * 3)
    }
  }
  const tufts = new THREE.BufferGeometry()
  tufts.setIndex(new THREE.BufferAttribute(indices, 1))
  tufts.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  tufts.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  tufts.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return mergeGeometries([geometry, tufts])
}

function curledTail() {
  // The third component of each profile point is the radius of the brush.
  const spine = new THREE.CatmullRomCurve3([
    [0, 0, 0.05], [0.166, 0.038, 0.094], [0.286, 0.14, 0.126],
    [0.475, 0.34, 0.159], [0.573, 0.53, 0.158], [0.542, 0.665, 0.126],
    [0.457, 0.75, 0.078], [0.36, 0.758, 0.034], [0.3, 0.721, 0],
  ].map(point => new THREE.Vector3(...point)))
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 24, 48, true)
  const vertices = geometry.getAttribute('position')
  const colors = new Float32Array(vertices.count * 3)
  const base = new THREE.Color(0x862f0e)
  const middle = new THREE.Color(0xf78536)
  const tip = new THREE.Color(0x9e421c)
  for (let i = 0; i < vertices.count; i++) {
    const t = vertices.getY(i) + 0.5
    const p = spine.getPoint(t)
    const tangent = spine.getTangent(t)
    const r = vertices.getX(i) * p.z / Math.hypot(tangent.x, tangent.y)
    vertices.setXYZ(i, p.x + r * tangent.y, p.y - r * tangent.x, vertices.getZ(i) * p.z)
    base.clone().lerp(middle, t).lerp(tip, smoothstep(t, 0.68, 0.86)).toArray(colors, i * 3)
  }
  // Weld the seam of the cylinder so light follows the curl continuously.
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const tail = mergeVertices(geometry)
  tail.computeVertexNormals()
  return coat(tail, 4800, 0.116, (d, p) => d.set(0.85 - 1.8 * p.y, 1 - 1.2 * p.y, 0))
}

function whisker(side, index) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.068, 0.011, 0.22),
    new THREE.Vector3(side * 0.164, 0.016 + index * 0.022, 0.239),
    new THREE.Vector3(side * (0.279 - index * index * 0.016), index * 0.052, 0.226),
  ])
  const geometry = new THREE.TubeGeometry(curve, 7, 0.00184, 4)
  const colors = new Float32Array(geometry.getAttribute('position').count * 3)
  colors.fill(0.74)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.deleteAttribute('uv')
  return geometry
}

// Solve two rigid links from the paw's grip point. The pole sets the elbow
// or knee bend independently of body yaw, including during a turn on a branch.
function limb(parent, material, side, hind) {
  const root = hind ? new THREE.Vector3(side * 0.13, 0.204, -0.043)
    : new THREE.Vector3(side * 0.121, 0.46, 0.058)
  const pole = hind ? new THREE.Vector3(side * 0.54, 0.54, 1)
    : new THREE.Vector3(side * 0.71, -0.77, -0.28)
  const a = hind ? 0.17 : 0.154, b = hind ? 0.158 : 0.14
  const upper = part(parent, material, [
    coat(oval(hind ? 0xc0521b : 0xef7826, [0, a * 0.46, 0],
      hind ? [0.099, 0.145, 0.113] : [0.055, 0.106, 0.059], 0, 0.15),
    hind ? 470 : 180, 0.023, d => d.set(0, 1, 0)),
  ], root.x, root.y, root.z)
  const lower = part(parent, material, [
    oval(0xc3551c, [0, b * 0.5, 0], hind ? [0.064, 0.112, 0.063] : [0.039, 0.094, 0.043], 0, 0.19),
  ])
  const paw = part(parent, material, [
    oval(0xab4919, [0, 0.025, 0], [0.039, 0.055, 0.034]),
    ...[-1, 0, 1].flatMap(i => [
      oval(0xae501e, [i * 0.021, 0.066, 0.005], [0.012, 0.033, 0.014], -i * 0.14, 0.13, 0.38),
      oval(0x563325, [i * 0.025, 0.089, 0.021], [0.006, 0.013, 0.007], 0, 0.56, 0.94),
    ]),
  ])
  if (hind) paw.scale.set(1.51, 1.95, 1.24)
  const axis = new THREE.Vector3(0, 1, 0)
  const dir = new THREE.Vector3(), bend = new THREE.Vector3()
  function reach(x, y, z) {
    paw.position.set(side * x, y, z)
    dir.subVectors(paw.position, root)
    const distance = dir.length()
    dir.normalize()
    const along = (a * a - b * b + distance * distance) / (2 * distance)
    const height = Math.sqrt(Math.max(0, a * a - along * along))
    bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
    lower.position.copy(root).addScaledVector(dir, along).addScaledVector(bend, height)
    upper.quaternion.setFromUnitVectors(axis, dir.subVectors(lower.position, root).normalize())
    lower.quaternion.setFromUnitVectors(axis, dir.subVectors(paw.position, lower.position).normalize())
  }

  return (climb, stride, nut) => {
    // Opposite fore and hind paws extend together. Lift off the bark on the
    // upstroke and press in on the downstroke as the body passes the grip.
    const phase = side * (hind ? -1 : 1)
    const step = sin(stride) * phase
    const lift = Math.max(0, cos(stride) * phase)
    if (hind) {
      reach(lerp(0.131, 0.175, climb), lerp(0.047, 0.092 + 0.072 * step, climb),
        lerp(-0.026, 0.169 - 0.081 * lift, climb))
      paw.rotation.set(lerp(PI / 2, 0.52 + 0.34 * lift, climb), side * 0.18, -side * 0.1 * climb)
    } else {
      reach(lerp(0.104 + side * nut.x, 0.196 + 0.031 * lift, climb),
        lerp(nut.y - 0.024, 0.512 + 0.118 * step, climb), lerp(nut.z - 0.024, 0.282 - 0.077 * lift, climb))
      paw.rotation.set(lerp(1.13, 0.47 + 0.6 * lift, climb), 0, side * lerp(0.89, 0.21, climb))
    }
  }
}

function createSquirrel(parent, material) {
  const squirrel = new THREE.Group()
  parent.add(squirrel)
  const fur = 0xf08130, cream = 0xffefcf
  const sides = [-1, 1]
  const down = d => d.set(0, -1, -0.4)
  const body = part(squirrel, material, [
    coat(oval(fur, [0, 0.335, 0], [0.178, 0.317, 0.164], 0, 0.25, 0.12), 1100, 0.034, down),
    coat(oval(cream, [0, 0.334, 0.103], [0.122, 0.259, 0.104], 0, 0.27, 0.16), 650, 0.037, down),
  ])
  const limbs = sides.flatMap(side => [limb(body, material, side, false), limb(body, material, side, true)])
  const tail = part(body, material, [curledTail()], 0.022, 0.145, -0.12)
  const head = part(body, material, [
    coat(oval(fur, [0, 0.072, 0], [0.192, 0.165, 0.167], 0, 0.11), 1500, 0.027, d => d.set(0, -0.2, -1)),
    oval(fur, [0, 0.042, 0.123], [0.097, 0.081, 0.108], 0, 0, -0.25),
    ...sides.flatMap(s => [
      coat(oval(0xae3d0f, [s * 0.112, 0.231, -0.034], [0.049, 0.109, 0.035], -s * 0.19, 0.33),
        370, 0.079, d => d.set(s * 0.27, 1, -0.4)),
      oval(0xee9461, [s * 0.112, 0.234, -0.011], [0.034, 0.085, 0.023], -s * 0.19, 0.3),
      coat(oval(0xffb365, [s * 0.119, 0.014, 0.095], [0.076, 0.066, 0.064]), 280, 0.029, down),
      coat(oval(cream, [s * 0.051, 0.004, 0.156], [0.078, 0.056, 0.082]), 270, 0.02, down),
      oval(0xffbe71, [s * 0.11, 0.093, 0.13], [0.052, 0.052, 0.029]),
      ...[-1, 0, 1].map(i => whisker(s, i)),
    ]),
    oval(0x382021, [0, 0.039, 0.234], [0.033, 0.023, 0.023], 0, -0.38),
    oval(0xf2b4a0, [-0.009, 0.047, 0.255], [0.008, 0.004, 0.002]),
  ], 0, 0.552, 0.084)
  const jaw = part(head, material, [
    oval(0x542216, [0, 0.007, 0.015], [0.042, 0.017, 0.019]),
    oval(cream, [0, -0.009, -0.016], [0.068, 0.022, 0.047]),
    ...sides.map(s => oval(0xffffdd, [s * 0.01, 0.007, 0.032], [0.009, 0.012, 0.004])),
  ], 0, -0.035, 0.176)
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.19 })
  const eyes = part(head, glass, sides.flatMap(s => [
    oval(0x562710, [s * 0.114, 0, 0.136], [0.045, 0.046, 0.034]),
    oval(0x100c13, [s * 0.111, 0.002, 0.146], [0.041, 0.042, 0.036]),
  ]), 0, 0.093)
  const gleam = new THREE.MeshBasicMaterial({ vertexColors: true })
  part(eyes, gleam, sides.flatMap(s => [
    oval(0xfffaff, [s * 0.111 - 0.011, 0.017, 0.177], [0.012, 0.012, 0.006]),
    oval(0xaccaff, [s * 0.111 + 0.015, -0.012, 0.176], [0.005, 0.005, 0.004]),
  ]))
  const nut = part(body, material, [
    oval(0xd77d2c, [0, -0.009, 0], [0.06, 0.082, 0.058], -0.2, -0.26),
    oval(0x713918, [-0.009, 0.037, 0], [0.072, 0.039, 0.071], 0.2),
    oval(0x633012, [-0.024, 0.072, 0], [0.009, 0.025, 0.009], 0.35),
  ])

  function update(t, { climb = 0, stride = 0, look = 0, nibble = 0, react = 0, tilt = 0, flick = 0 } = {}) {
    const bite = nibble * (1 - climb)
    const chew = bite * sin(t * 24)
    const breath = 0.005 * sin(t * 3.7)
    const grip = smoothstep(climb, 0.08, 0.96)
    nut.visible = climb < 0.27
    nut.scale.setScalar(1 - smoothstep(climb, 0, 0.27))
    nut.position.set(0.021 * look * bite, 0.374 + breath + 0.047 * bite + 0.01 * chew, 0.268 + 0.009 * bite)
    nut.rotation.y = 0.3 * sin(t * 3.1) * bite
    for (const move of limbs) move(grip, stride, nut.position)
    const sway = 0.058 * sin(2 * t) + 0.033 * sin(4.1 * t) + 0.22 * flick
    tail.rotation.set(-1.71 * climb + 0.14 * flick, 0.56 * climb + 0.11 * sin(t * 2.6),
      sway + 0.09 * climb + 0.12 * react, 'YXZ')
    head.rotation.set(-0.079 - 0.19 * climb - 0.16 * react + 0.302 * bite + 0.045 * chew,
      look * (1 - 0.77 * bite), tilt + 0.036 * cos(t * 1.7))
    head.position.y = 0.552 + breath + 0.02 * react + 0.014 * climb * cos(2 * stride)
    jaw.position.y = -0.035 - 0.008 * bite - 0.008 * chew
    eyes.scale.y = (1 + 0.11 * react) * (0.055 + 0.945 * smoothstep(Math.abs(t % 3.7 - 2.1), 0, 0.087))
  }
  return { squirrel, update }
}

function createCardinal(parent, material) {
  const red = 0xea2c1c
  const wine = 0x861722
  const bird = part(parent, material, [
    oval(red, [0, 0, 0], [0.088, 0.183, 0.083], PI / 2 + 0.17, 0.39),
    oval(red, [0.125, 0.065, 0], [0.086, 0.082, 0.072]),
    oval(red, [0.083, 0.127, 0], [0.036, 0.079, 0.044], 0.91, 0.66),
    ...[-1, 0, 1].map(i => oval(i ? wine : 0xb81b21, [-0.234, -0.031, i * 0.032],
      [0.141, 0.013, 0.032], 0.11).rotateY(0.1 * i)),
    oval(0x30151a, [0.165, 0.055, 0], [0.058, 0.071, 0.061], 0.28, -0.26),
    oval(0xff842a, [0.222, 0.055, 0], [0.037, 0.059, 0.031], -PI / 2, 0.69),
    ...[-1, 1].flatMap(s => [
      oval(0x150e12, [0.166, 0.08, s * 0.06], [0.016, 0.016, 0.011]),
      oval(0xfff2d9, [0.17, 0.085, s * 0.069], [0.005, 0.005, 0.004]),
    ]),
  ])
  const wing = part(bird, material, [
    ...[0.167, 0.199, 0.178, 0.152, 0.124, 0.1].map((length, i) =>
      oval(i % 2 ? wine : 0xa42024, [0.086 - 0.028 * i, 0, length + 0.01],
        [0.04, length, 0.012], 0, 0.46, PI / 2).rotateY(-0.197 - 0.113 * i)),
    oval(0xcb1b1f, [-0.024, 0.008, 0.124], [0.096, 0.025, 0.162]).rotateY(-0.17),
    oval(red, [0.014, 0.009, 0.095], [0.069, 0.036, 0.142]),
  ], 0, 0.035, 0.05)
  const farWing = wing.clone()
  farWing.position.z *= -1
  farWing.scale.z = -1
  bird.add(farWing)

  return (time, index, reducedMotion) => {
    const t = (time % 25) - index * 0.83
    const direction = Math.floor(time / 25) % 2 ? -1 : 1
    const x = (t - 6.1) * 2.8
    bird.visible = !reducedMotion && Math.abs(x) < 16
    if (!bird.visible) return
    const beat = t * 29 + index
    const glide = smoothstep(cos(t * 3), 0.45, 0.9)
    const sweep = 0.15 + 0.94 * sin(beat) * (1 - glide)
    bird.scale.x = direction
    bird.position.set(
      direction * x,
      5.13 + 0.38 * sin(t * 1.39) - index * 0.55 + 0.035 * cos(beat) * (1 - glide),
      -2.05 + 0.52 * cos(t) - index * 0.7,
    )
    bird.rotation.set(0.45 + 0.32 * sin(1.6 * t), 0.19 * direction * sin(t), 0.17 * direction * cos(1.39 * t))
    wing.rotation.x = -sweep
    farWing.rotation.x = sweep
    wing.rotation.y = 0.15 * cos(beat) * (1 - glide)
    farWing.rotation.y = -wing.rotation.y
  }
}

export function createWildlife(scene) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.77 })
  const { squirrel, update: poseSquirrel } = createSquirrel(scene, material)
  const birds = [createCardinal(scene, material), createCardinal(scene, material)]
  function update(elapsedSeconds, reducedMotion = false, pose) {
    poseSquirrel(reducedMotion ? 0 : elapsedSeconds, pose)
    birds.forEach((pose, index) => pose(elapsedSeconds, index, reducedMotion))
  }
  update(0)
  return { squirrel, update }
}
