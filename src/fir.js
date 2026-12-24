import * as T from 'three'
import { paint, randomSequence } from './shapes.js'

// The three textures match the UV islands of Blender's forked sprays.
// Small offshoots and overlapping tapered needles stay legible at the silhouette.
function sprig(seed, snow) {
  const random = randomSequence(seed)
  const map = paint(512, ctx => {
    ctx.lineCap = 'round'
    function twig(x, y, length, angle, w, light) {
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(angle)
      ctx.strokeStyle = '#49371f'
      ctx.lineWidth = w*1.8
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(length,0)
      ctx.stroke()
      const frosty = snow && random() < .69
      for (let i=0;i<length/1.55;i++) {
        const a = random()
        const tip = Math.min(1,(1-a)*4)
        const start = a*length
        const dx = start + 9+random()*29
        const dy = (random()-.5)*(tip*.7+.3)*80
        const c = (random()*.84+.16) * (a*.74+.45) * light
        ctx.fillStyle = frosty && random() < .66
          ? 'rgb('+(127+c*113)+','+(165+c*89)+','+(192+c*69)+')'
          : 'rgb('+(9+c*91)+','+(40+c*115)+','+(26+c*72)+')'
        ctx.beginPath()
        ctx.moveTo(start-w,0)
        ctx.quadraticCurveTo((start+dx)*.5-6,dy*.53,dx,dy)
        ctx.quadraticCurveTo((start+dx)*.5+w,dy*.41,start+w,0)
        ctx.fill()
      }
      ctx.restore()
    }
    for (const side of [-1,1]) {
      for(let i=0;i<10;i++) {
        const x = i*38+random()*17
        const span = Math.min(222+random()*56,436-x)
        const angle = side*(.82 - i*.025 + random()*.185)
        twig(x,256,span,angle,4,1)
        for (let j=1;j<=3;j++) {
          const t=j*.21
          twig(x+Math.cos(angle)*span*t,256+Math.sin(angle)*span*t,span*.37,angle+(j%2 ? -.52 : .63),3.4,1.04)
        }
      }
    }
    twig(0,256,469,0,6.5,1.22)
  })
  map.flipY = false
  map.anisotropy = 4
  return map
}

export function dressFir(tree) {
  for (const [i, name] of ['Fir','Spruce','Frost'].entries()) {
    const branch = tree.getObjectByName(name)
    const positions = branch.geometry.attributes.position
    const colors = new Float32Array(positions.count*3)
    // Soft occlusion deep inside the tree, with fresher growth on the ends.
    for(let j=0;j<positions.count;j++) {
      const v = new T.Vector3().fromBufferAttribute(positions,j)
      const ratio = Math.hypot(v.x,v.z)/Math.max(.1,2.354-.392*v.y)
      const brightness = .31 + T.MathUtils.smoothstep(ratio,.28,.96)*.9
      colors.set([brightness,brightness,brightness],j*3)
    }
    branch.geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    branch.material = new T.MeshLambertMaterial({
      map:sprig(19+i,i===2), alphaTest:.32, side:T.DoubleSide, vertexColors:true,
      alphaToCoverage:true,
    })
  }
}
