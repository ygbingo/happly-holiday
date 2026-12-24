import * as T from 'three'
import { ball, batch, cylinder, group, mesh, paint, path, randomSequence, tau } from './shapes.js'
import { illumination } from './illumination.js'

const { cos, sin, PI } = Math

// Studio reflections painted in view space, deliberately like blown-glass baubles.
function glass(colors) {
  const map = paint(128, ctx => {
    const g = ctx.createRadialGradient(46, 32, 2, 64, 60, 70)
    colors.forEach((c, i) => g.addColorStop([0, .28, .69, .91, 1][i], c))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
    // Dark treeline and window pinpoints reflected along the equator.
    const rand = randomSequence(880)
    ctx.fillStyle = '#230f194c'
    ctx.beginPath()
    ctx.moveTo(0,52)
    for (let x=0;x<=128;x+=2) ctx.lineTo(x,64-rand()*14-.004*(x-64)**2)
    ctx.lineTo(128,71)
    ctx.quadraticCurveTo(64,106,0,71)
    ctx.fill()
    for(let i=0;i<32;i++) {
      const x = rand()*126
      ctx.fillStyle = i%4 ? '#ffeba160' : '#fffeccce'
      ctx.beginPath()
      ctx.arc(x,51+rand()*29-(x-64)**2*.004,rand()*2.8+.5,0,tau)
      ctx.fill()
    }
    ctx.fillStyle = '#fffcebdc'
    ctx.beginPath()
    ctx.ellipse(34, 31, 11, 5, -.68, 0, tau)
    ctx.fill()
    ctx.fillStyle = '#fff8'
    ctx.beginPath()
    ctx.arc(54, 19, 3.5, 0, tau)
    ctx.fill()
    ctx.strokeStyle = '#fff9'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.ellipse(64, 64, 55, 52, 0, .4, 1.7)
    ctx.stroke()
  })
  return new T.MeshMatcapMaterial({ matcap: map })
}
const gold = glass(['#ffffbe', '#ffdf63', '#aa4504', '#ffb328', '#fff5bf'])
const red = glass(['#ff8b56', '#ff3129', '#810415', '#ff2831', '#ff916c'])
const pearl = glass(['#ffffff', '#fffee9', '#c6bfbc', '#fff6ee', '#ffffff'])

function candy(parent, x, y, z, tilt, rot, scale) {
  const stick = group(parent, x, y, z)
  stick.rotation.order = 'YXZ'
  stick.rotation.y = rot
  stick.rotation.z = tilt
  stick.scale.setScalar(scale)
  const curve = new T.CatmullRomCurve3([
    [-.077,-.245,0],[-.077,.14,0],[0,.22,0],[.072,.19,0],[.084,.126,0],
  ].map(p => new T.Vector3(...p)))
  const tube = new T.TubeGeometry(curve, 48, .031, 8)
  const vertices = tube.getAttribute('position')
  const tint = new Float32Array(vertices.count * 3)
  for (let i = 0; i < vertices.count; i++) {
    const u = tube.attributes.uv.getX(i), v = tube.attributes.uv.getY(i)
    const c = new T.Color((u*7 + v) % 1 < .46 ? 0xde1023 : 0xfffbec)
    c.toArray(tint, i*3)
  }
  tube.setAttribute('color', new T.BufferAttribute(tint, 3))
  mesh(stick, tube, peppermint)
}
const peppermint = new T.MeshBasicMaterial({ vertexColors: true })

export function decorate(tree) {
  const random = randomSequence(432)
  const lights = illumination(tree)
  const ornaments = group(tree)
  const bulbs = new T.MeshBasicMaterial({ color: 0xfff7b7 })
  const cable = new T.MeshBasicMaterial({ color: 0x8b6a27 })
  const profile = h => Math.max(.145, 2.336 - h*.386)
  // Swags hang at slightly different angles on every tier.
  for (let tier = 0; tier < 7; tier++) {
    const height = 1.01 + tier*.671
    const r = profile(height)
    const loops = 5 - Math.floor(tier*.6)
    const count = Math.round(tau*r/.141)
    const phase = tier * 2.14 + .4
    const curve = []
    function placement(a, extra = 0) {
      const y = height + (.106 + r*.025) * cos(loops*a + phase) + .124*sin(2*a+tier)
      const d = profile(y) + extra
      return [sin(a)*d, y, cos(a)*d]
    }
    for (let i = 0; i <= 96; i++) curve.push(placement(i/96*tau))
    path(ornaments, cable, .006, curve, 144, 5)
    for (let i = 0; i < count; i++) {
      const a = tau*i/count
      const [x, y, z] = placement(a, .038)
      ball(ornaments, bulbs, x, y, z, .023 + random()*.011)
      lights.light(x, y, z+.045, .36+random()*.31, '#ff961d', .96, i%7 === 2 ? 1.8 : 0, 1)
      if (tier < 4) {
        const [bx, by, bz] = placement(a+PI/count)
        ball(ornaments, gold, bx, by, bz, .021)
      }
    }
  }

  for (let row = 0; row < 7; row++) {
    const h = row === 0 ? .695 : .67 + row*.766
    const count = Math.max(3, Math.round(tau*profile(h)/.54))
    for (let j = 0; j < count; j++) {
      const a = (j + (row%2 ? .3 : .78) + random()*.25)/count*tau
      const y = h + sin(a*4+row)*.109 + (random()-.5)*.213
      const radius = (.065+random()*.079)*(row === 0 || row > 5 ? .79 : 1)
      const d = profile(y) + radius*.62 - (row === 0 ? .224 : 0)
      const x = d*sin(a), z = d*cos(a)
      if (row > 0 && row < 6 && (j+row*3)%7 === 2) {
        candy(ornaments, x, y, z, (j%2 ? -1 : 1)*.37, a, .93)
        continue
      }
      const mat = [red, gold, red, pearl, gold, red][(j + row*2) % 6]
      cylinder(ornaments, gold, x, y+radius, z, radius*.27, radius*.29, radius*.42, 8)
      path(ornaments, cable, .004, [[x,y+radius,z],[x*.818,y+radius+.094,z*.818]],2,4)
      ball(ornaments, mat, x, y, z, radius)
      if (mat === gold) lights.light(x, y, z+.09, .53, '#ff8e20', .43)
    }
  }
  // Fill in the canopy with scattered, smaller pin lights.
  for (let i=0; i<252; i++) {
    const y = .88+random()*4.62
    const a = random()*tau
    const r = profile(y) - random()*.082
    const x = r*sin(a), z = r*cos(a)
    ball(ornaments, bulbs, x, y, z, .025)
    lights.light(x, y, z+.025, .32, '#ffbf5a', 1.2, 0, 1)
  }
  batch(ornaments)
  const topper = tree.getObjectByName('Starlight')
  topper.material.emissive.set(0xcc6406)
  // Raised brass seams along the ridges create a folded metal star.
  const edgeMat = new T.MeshBasicMaterial({color:0xffeb8c})
  const seam = group(topper)
  for(let i=0;i<10;i++) {
    const a = i*PI/5, b = (i+1)*PI/5
    const r = i%2===0 ? .455 : .224, r2= i%2===0 ? .224 : .455
    path(seam,edgeMat,.006,[[0,5.965,.166],[r*sin(a),5.965+r*cos(a),.018]],2,5)
    path(seam,edgeMat,.009,[[r*sin(a),5.965+r*cos(a),.018],[r2*sin(b),5.965+r2*cos(b),.018]],2,5)
  }
  batch(seam)
  const crownLights = group(tree)
  const star = illumination(crownLights)
  star.light(0, 5.965, .21, 2.92, '#ff9a29', .74)
  star.light(0, 5.965, .22, 1.35, '#ffe268', .48, .74, .45)
  for (let i=0; i<5; i++) {
    const a = i*tau/5
    star.light(.434*sin(a), 5.965+.434*cos(a), .064, .395, '#ffd041', .73, 1, .55)
  }
  lights.build()
  star.build()
  // Let the star keep facing the viewer when the tree is spun.
  return (time, amount, size, touch, flash) => {
    crownLights.rotation.y = topper.rotation.y = -tree.rotation.y
    star.update(time, amount, size)
    lights.update(time, amount, size, touch, flash)
  }
}
