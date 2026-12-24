import * as T from 'three'
import { randomSequence, tau } from './shapes.js'

const { sin, cos, PI } = Math
const { clamp, lerp, smoothstep } = T.MathUtils

// A short cloud of snow shakes loose when a branch is touched.
function snowPuff(scene) {
  const random = randomSequence(1629)
  const g = new T.BufferGeometry()
  const p = new Float32Array(48*3)
  g.setAttribute('position',new T.BufferAttribute(p,3))
  const specs = Array.from({length:48}, () => [
    (random()-.5)*2.15, random()*1.66, .33+random()*.88, random()*.21,
  ])
  const mat = new T.PointsMaterial({
    size:.026, color:0xfff4cd, depthWrite:false, transparent:true, blending:T.AdditiveBlending,
  })
  const cloud = new T.Points(g,mat)
  cloud.frustumCulled = false
  scene.add(cloud)
  return (origin,age) => {
    cloud.visible = age < 1.07
    if (!cloud.visible) return
    cloud.position.copy(origin)
    mat.opacity = 1-smoothstep(age,.32,1.07)
    specs.forEach(([x,y,z,delay],i) => {
      const t = Math.max(0,age-delay)
      g.attributes.position.setXYZ(i,t*x,t*(y-2.77*t),t*z)
    })
    g.attributes.position.needsUpdate = true
  }
}

// The feet travel on a tapered surface in tree space. Each scramble has
// a short grip phase, a spring from the hind legs and a forepaw catch.
function scramble(t, start, span, steps) {
  const progress = clamp((t-start)/span,0,1)
  const beat = progress * steps
  const step = beat - Math.floor(beat)
  const power = smoothstep(progress,0,.103)*(1-smoothstep(progress,.875,1))
  return {
    travel:(Math.floor(beat)+smoothstep(step,.08,.945))/steps,
    power, lift:power*sin(step*PI), stride:beat*tau,
  }
}

export function climber(scene, tree, camera, wildlife, refresh) {
  const squirrel = wildlife.squirrel
  const puff = snowPuff(scene)
  const anchor = new T.Vector3()
  const projected = new T.Vector3()
  const cursor = new T.Vector3()
  const button = document.getElementById('squirrel')
  const pose = { climb:0, stride:0, look:0, nibble:0, react:0, tilt:0, flick:0 }
  let phase = .56, side = 1, turn = 0, round = 0
  let response = 10, clock = 0, baseHeight = .91
  const startle = () => {
    response = 0
    anchor.copy(squirrel.position)
    anchor.z += .12
    refresh()
  }
  button.addEventListener('click',startle)

  // Clicking a bough also calls the squirrel when it is hiding.
  function call(x,y) {
    const px = 2*x/innerWidth-1, py = 1-2*y/innerHeight
    cursor.set(px,py,.5).unproject(camera).sub(camera.position).normalize()
    cursor.multiplyScalar((1-camera.position.z)/cursor.z).add(camera.position)
    const h = cursor.y
    if (h<.42 || h>5.84 || Math.abs(cursor.x)>2.72-.382*h) return
    if (phase>9.68 || phase<.38 || squirrel.position.z < .04) {
      side = cursor.x<0 ? -1 : 1
      turn = tree.rotation.y
      phase = .63
      baseHeight=clamp(h-.36,.9,1.67)
    }
    startle()
    anchor.set(cursor.x,h,Math.max(.4,2.6-.392*h))
  }

  function update(dt,paused) {
    // Keep a clicked animal on its perch, even for an interaction initiated
    // during a climb or when the system requests reduced motion.
    if (response < 3.1) response+=dt
    if (!paused || response<3) clock+=dt
    if (!paused) phase+=dt*(1-smoothstep(response,.01,.22)+smoothstep(response,2.3,2.97))
    if (phase > 16.75+(round%3)*1.37) {
      phase = 0
      round++
      side = round%2 ? -1 : 1
      turn=tree.rotation.y
      baseHeight = [.91,1.15,1.4][round%3]
    }
    const attention=smoothstep(response,0,.28)*(1-smoothstep(response,2.23,2.94))
    const greet=sin(PI*clamp(response/.53,0,1))
    const t = phase
    const appear=smoothstep(t,0,.76)*(1-smoothstep(t,9.71,10.55))
    squirrel.visible = appear>.04
    button.hidden = appear<.52
    puff(anchor, response)
    if (!squirrel.visible) {
      wildlife.update(clock,paused,pose)
      return
    }
    const low=scramble(t,1.49,1.59,4)
    const high=scramble(t,5.34,1.82,5)
    const climb=(low.power+high.power)*(1-attention)
    const stretch=(low.lift+high.lift)*(1-attention)
    const stride=low.stride+high.stride
    const rest = (1-climb)*appear
    const nibble = rest*(.55+.45*cos(clock*4.6))*(.81+.19*sin(clock*22))
    const h=baseHeight+low.travel*(2.24-baseHeight)+high.travel*1.22
    const y=h+.068*stretch+.089*greet+(appear-1)*.32+.012*sin(clock*3.55)
    // Resting paws stay anchored to the turning branches. Reposition
    // around the crown only while scrambling to the next perch.
    const theta = side*(.81-.58*low.travel-1.03*high.travel)
      + tree.rotation.y-turn - .32*low.travel - .53*high.travel
    const radius = 2.354-.392*y + .11 + .036*stretch - (1-appear)*1.116
    squirrel.position.set(radius*sin(theta),y,radius*cos(theta))
    const scale = 1.01-.084*high.travel
    squirrel.scale.set(side*scale,scale,scale)
    const yaw = lerp(-side*(.63+climb*1.48)+.14*sin(clock*1.7),0,attention)
    squirrel.rotation.order='ZXY'
    squirrel.rotation.set(0,yaw,side*(climb*.585+.045*sin(clock*2.6)))
    Object.assign(pose,{
      climb,stride,nibble,react:attention,
      look:(.21*sin(clock*2.53)+.41*climb+.37*high.travel)*(1-attention),
      tilt:.068*sin(clock*2.15)+attention*.26*cos(5.7*response),
      flick:attention*sin(13*response)+.22*sin(clock*5.12),
    })
    wildlife.update(clock,paused,pose)

    // The keyboard and touch target follows the projected head and shoulders.
    squirrel.updateWorldMatrix(true,false)
    projected.set(.038,.46,.112).applyMatrix4(squirrel.matrixWorld).project(camera)
    const diameter=innerHeight*camera.projectionMatrix.elements[5]/(2*(14-squirrel.position.z))
    const size=Math.max(50,diameter*.98)
    button.hidden ||= squirrel.position.z < .04
    button.style.width = button.style.height = size+'px'
    button.style.transform = 'translate3d('+((projected.x+1)*innerWidth*.5-size/2)+'px,'+
      ((1-projected.y)*innerHeight*.5-size/2)+'px,0)'
  }
  return { update, call, get reacting(){return response<3}, get flash(){
    return Math.exp(-response*1.8)*(.84-.36*cos(response*15))
  }}
}
