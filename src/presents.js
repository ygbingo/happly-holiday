import * as T from 'three'
import { batch, box, group, mesh, paint, randomSequence, tau } from './shapes.js'

// Four paper swatches share one atlas. Plain paper is tinted per box or lid.
const ruby = 0xde122b, emerald = 0x086c53, ivory = 0xffefd7, ochre = 0xf6b145
const stock = paint(512, ctx => {
  const random = randomSequence(1895)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 512, 512)
  for (const [tile, tint] of [[1, ruby], [2, emerald], [3, ivory]]) {
    ctx.save()
    ctx.translate(tile % 2 * 256, Math.floor(tile / 2) * 256)
    ctx.fillStyle = '#' + tint.toString(16).padStart(6, '0')
    ctx.fillRect(0, 0, 256, 256)
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
      ctx.save()
      ctx.translate(23 + i * 52, 24 + j * 52)
      if ((i + j) % 2) {
        ctx.fillStyle = '#f8bb57'
        ctx.beginPath()
        ctx.arc(0, 0, 3.2, 0, tau)
        ctx.fill()
      } else if (tile === 3) {
        // Printed holly on the ivory paper.
        ctx.rotate(i % 2 ? -.48 : .26)
        ctx.fillStyle = '#17644a'
        for (const side of [-1, 1]) {
          ctx.beginPath()
          ctx.ellipse(8 * side, -4, 10, 5, -.64 * side, 0, tau)
          ctx.fill()
        }
        ctx.fillStyle = '#d91629'
        for (const x of [-4, 5]) {
          ctx.beginPath()
          ctx.arc(x, 6, 5, 0, tau)
          ctx.fill()
        }
      } else {
        ctx.fillStyle = tile === 1 ? '#ffda82' : '#71aa70'
        ctx.beginPath()
        for (let k = 0; k < 16; k++) {
          const radius = k % 2 ? 3.6 : k % 4 ? 8.2 : 16
          ctx.lineTo(Math.sin(k * tau / 16) * radius, Math.cos(k * tau / 16) * radius)
        }
        ctx.fill()
      }
      ctx.restore()
    }
    ctx.restore()
  }
  ctx.fillStyle = '#3a160c22'
  for (let i = 0; i < 16000; i++) ctx.fillRect(random() * 512, random() * 512, 1, 1)
})
const paper = new T.MeshPhongMaterial({
  map: stock, vertexColors: true, shininess: 26, specular: 0x36302c,
})

// Long, soft reflections move across the satin as the cloth twists.
const satin = new T.MeshMatcapMaterial({
  side: T.DoubleSide, vertexColors: true,
  matcap: paint(256, ctx => {
    const light = ctx.createLinearGradient(31, 0, 202, 256)
    for (const [stop, tint] of [
      [0,'#a9a1a4'], [.15,'#fffcf7'], [.3,'#baabb1'], [.41,'#eee5de'],
      [.46,'#ffffff'], [.54,'#e3d7d2'], [.66,'#816e74'], [.83,'#fff6ed'], [1,'#8d7783'],
    ]) light.addColorStop(stop, tint)
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 256, 256)
  }),
})
const contact = new T.MeshBasicMaterial({
  transparent: true, color: 0x211932, depthWrite: false, opacity: .76,
  map: paint(128, ctx => {
    ctx.shadowBlur = 17
    ctx.shadowColor = ctx.fillStyle = '#fff'
    ctx.fillRect(30, 30, 68, 68)
  }),
})

function wrappedBox(parent, y, w, h, depth, color, tile = 0) {
  const g = box(parent, paper, 0, y, 0, w, h, depth, .014).geometry
  const { uv, position } = g.attributes
  const tint = new T.Color(tile ? 0xffffff : color)
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (tile % 2 + .035 + uv.getX(i) * .93) / 2,
      1 - (Math.floor(tile / 2) + .965 - uv.getY(i) * .93) / 2)
    tint.clone().multiplyScalar(position.getY(i) > 0 ? 1.14 : .8).toArray(colors, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
}

// Sweep a shallow, crowned strip. Its narrow lighter borders suggest a woven edge.
function ribbon(root, tint, rows, notched = false) {
  const edges = [-1, -.86, -.58, 0, .58, .86, 1]
  const thread = new T.Color(0xfff5c7)
  const edgeTints = edges.map(u => new T.Color(tint).lerp(thread, Math.abs(u) === .86 ? .31 : 0))
  const g = new T.PlaneGeometry(1, 1, edges.length - 1, rows.length - 1)
  const colors = new Float32Array(g.attributes.position.count * 3)
  rows.forEach(({ center, tangent, cross, width, shade = 1 }, i) => {
    const up = new T.Vector3().crossVectors(cross, tangent).normalize()
    const notch = notched ? Math.max(0, i - rows.length + 4) / 3 : 0
    edges.forEach((u, j) => {
      const index = i * edges.length + j
      const p = center.clone().addScaledVector(cross, width * u / 2)
      p.addScaledVector(up, .007 * (1 - u * u))
      if (notch) p.addScaledVector(tangent, -.05 * notch * (1 - Math.abs(u)))
      g.attributes.position.setXYZ(index, p.x, p.y, p.z)
      edgeTints[j].clone().multiplyScalar(shade).toArray(colors, index * 3)
    })
  })
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  mesh(root, g, satin)
}

function band(root, tint, h, depth, lift) {
  // Conform to the lip of the lid, then turn over the top in a small radius.
  const profile = [
    [depth, 0], [depth, .67 * h], [depth + .003, .78 * h, .6],
    [depth + .023, .817 * h, .68], [depth + .027, h - .019],
    [depth + .019, h + lift], [depth, h + lift + .006], [.11, h + lift + .006],
  ]
  const points = [...profile, ...profile.slice().reverse().map(([z,y,s]) => [-z,y,s])]
  const centers = points.map(([z,y]) => new T.Vector3(0, y, z))
  ribbon(root, tint, centers.map((center, i) => ({
    center, cross: new T.Vector3(1, 0, 0), width: .149, shade: points[i][2],
    tangent: (centers[i + 1] ?? center).clone().sub(centers[i - 1] ?? center).normalize(),
  })))
}

function bow(root, tint) {
  for (const side of [-1, 1]) {
    function fold(points, isTail) {
      const curve = new T.CatmullRomCurve3(points.map(([x,y,z]) => new T.Vector3(side * x, y, z)))
      const steps = isTail ? 14 : 26
      const rows = []
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const tangent = curve.getTangent(t)
        const cross = isTail ? new T.Vector3(1,0,0) : new T.Vector3(0,0,1)
        const turn = isTail ? .16 * Math.sin(t * tau) : .29 + .29 * Math.sin(t * tau)
        cross.projectOnPlane(tangent).normalize().applyAxisAngle(tangent, side * turn)
        rows.push({
          center: curve.getPoint(t), tangent, cross,
          width: isTail ? .13 : .056 + .105 * Math.sin(Math.PI * t),
          shade: isTail ? 1 : .68 + .42 * Math.sin(Math.PI * t),
        })
      }
      ribbon(root, tint, rows, isTail)
    }
    fold([[.02,.06,0], [.145,.163,-.025], [.26,.194,-.01], [.327,.134,.021],
      [.279,.061,.044], [.142,.039,.052], [.02,.049,.029]], false)
    fold([[.02,.043,.04], [.126,.041,.178], [.236,.072,.327], [.26,.021,.422],
      [.256,-.021,.475], [.227,-.153 + side * .035,.483]], true)
  }
  const knot = group(root, 0, .077, .02)
  knot.rotation.z = -.14
  const rows = []
  for (let i = 0; i <= 20; i++) {
    const a = i / 20 * tau
    rows.push({
      center: new T.Vector3(0, Math.sin(a) * .061, Math.cos(a) * .077),
      tangent: new T.Vector3(0, Math.cos(a), -Math.sin(a)),
      cross: new T.Vector3(1, 0, 0), width: .115,
    })
  }
  ribbon(knot, tint, rows)
}

export function presents(parent) {
  const pile = group(parent)
  const gold = 0xffc64e, cream = 0xffe5a6, red = 0xec1028
  function parcel(x, z, width, height, angle, color, bowColor, tile = 0) {
    const b = group(pile, x, 0, z)
    b.rotation.y = angle
    b.scale.setScalar(width)
    const h = height / width
    mesh(b, new T.PlaneGeometry(1.88, 1.57), contact, 0, .009, 0).rotation.x = -Math.PI / 2
    wrappedBox(b, .41 * h, 1, .84 * h, .82, color, tile)
    wrappedBox(b, .91 * h, 1.046, .18 * h, .866, color)
    band(b, bowColor, h, .414, .008)
    const transverse = group(b)
    transverse.rotation.y = Math.PI / 2
    band(transverse, bowColor, h, .504, 0)
    bow(group(b, 0, h, 0), bowColor)
  }
  parcel(-1.66, 1.25, .74, .65, -.35, ruby, gold, 1)
  parcel(-1.12, 1.63, .5, .45, .17, ivory, red)
  parcel(-1.92, 1.79, .38, .29, .29, emerald, cream)
  parcel(-.48, 1.35, .67, .55, -.23, emerald, gold, 2)
  parcel(.18, 1.58, .61, .44, .29, ruby, cream)
  parcel(1.19, 1.36, .66, .75, .28, ruby, gold)
  parcel(.7, 1.77, .52, .35, -.26, ivory, red, 3)
  parcel(1.61, 1.58, .43, .35, -.34, ochre, red)
  return batch(pile)
}
