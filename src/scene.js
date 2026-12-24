import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { climber } from './climber.js'
import { createWildlife } from './wildlife.js'
import { presents } from './presents.js'
import { decorate } from './decorations.js'
import { dressFir } from './fir.js'
import { ground, snowman as createSnowman } from './winter.js'
import { createFerry } from './ferry.js'
import { createBund, palettes, river, skyline } from './bund.js'
import { randomSequence } from './shapes.js'

function snowfall(scene) {
  const rand = randomSequence(2424)
  const points = new T.BufferGeometry()
  const particles = 2450
  const position=[], data=[]
  for (let i=0;i<particles;i++) {
    position.push((rand()-.5)*29,rand()*12,rand()*22-13)
    data.push(rand(),rand(),rand())
  }
  points.setAttribute('position', new T.Float32BufferAttribute(position,3))
  points.setAttribute('info', new T.Float32BufferAttribute(data,3))
  const uniforms = { time:{value:0}, scale:{value:0}, strength:{value:1} }
  const snow = new T.Points(points,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 info;
      uniform float time, scale, strength;
      varying float opacity;
      void main() {
        vec3 p=position;
        p.y = mod(p.y - time * (.43 + info.y * .62), 12.);
        p.x += sin(.57 * time + info.z * 12.)*.45 + .51 * cos(p.y * .8 + time*.61);
        vec4 pos = modelViewMatrix * vec4(p,1.);
        gl_Position=projectionMatrix*pos;
        gl_PointSize = max(1.3, (.016+pow(info.x, 2.)*.064)*scale / -pos.z);
        opacity = (.71 + .26 * info.z) * smoothstep(0., .27, p.y) *
          smoothstep(info.z - .08, info.z + .04, strength) * smoothstep(4.,10.,-pos.z);
      }`,
    fragmentShader:`
      varying float opacity;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(.95, .98, 1., (1. - smoothstep(.12,.5,r)) * opacity);
      }`,
  }))
  snow.frustumCulled=false
  snow.renderOrder=5
  scene.add(snow)
  return (t,height) => {
    uniforms.time.value = t
    uniforms.scale.value = height
    uniforms.strength.value = T.MathUtils.smoothstep(Math.cos(t*.162-.72),-.46,.72)
  }
}

export async function createScene(canvas, initialPeriod, onError) {
  const renderer = new T.WebGLRenderer({ canvas, antialias:true,alpha:false,powerPreference:'high-performance' })
  const scene = new T.Scene()
  let period, environment, dirty = true
  const refresh = () => {dirty = true}
  const bund = createBund(scene,refresh,onError)
  const backdrop = bund.load(initialPeriod)
  const camera = new T.PerspectiveCamera(33,1,.2,68)
  const { scene:tree } = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/fir.glb')
  await backdrop
  dressFir(tree)
  scene.add(tree)
  const glow = decorate(tree)
  presents(scene)
  ground(scene)
  const snowman = createSnowman(scene)
  const wildlife = createWildlife(scene)
  const squirrel = climber(scene,tree,camera,wildlife,refresh)
  const flakes = snowfall(scene)
  const glints = river(scene)
  const city = skyline(scene)
  const ferry = createFerry(scene)
  const skyLight = new T.HemisphereLight()
  const sun = new T.DirectionalLight()
  sun.position.set(-6,9,4)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  sun.castShadow = true
  Object.assign(sun.shadow.camera,{left:-5,right:5,bottom:-5,top:6.45,near:.5,far:30})
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias = .025
  sun.shadow.bias = -.00024
  sun.shadow.radius = 3
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  scene.traverse(o => {
    if (o.material?.isShaderMaterial || o.userData.wildlife || !o.isMesh || o.material.transparent || o.material.isMeshBasicMaterial) return
    o.castShadow = o.geometry.type !== 'PlaneGeometry'
    o.receiveShadow = !o.material.isMeshMatcapMaterial
  })
  const edge = new T.DirectionalLight(0xacc8ff)
  edge.position.set(3,5,-5)
  const lantern = new T.PointLight(0xffa03e,4,5)
  lantern.position.set(3.944,2.31,-.18)
  const westernLamp = new T.PointLight(0xff8d2c,4,4.2)
  westernLamp.position.set(-4.58,1.92,1.28)
  scene.add(westernLamp)
  const reflected = new T.PointLight(0xffb65a,5,6)
  reflected.position.set(-.7,1.67,2.78)
  const treeLight = new T.PointLight(0xffae48,3.4,5)
  treeLight.position.set(.27,3.75,2.64)
  scene.add(skyLight,sun,edge,lantern,reflected,treeLight)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  function setPeriod(value) {
    if (period === value) return
    period = value
    environment = palettes[value]
    bund.load(value)
    const { hemi,base,key,intensity,lamps } = environment
    skyLight.color.set(hemi)
    skyLight.groundColor.set(base)
    sun.color.set(key)
    skyLight.intensity = intensity[0]
    sun.intensity = intensity[1]
    edge.intensity = intensity[2]
    westernLamp.intensity = lantern.intensity = lamps*2.65
    edge.color.set(value === 'night' ? 0xff96ea : 0xacc8ff)
    reflected.intensity = lamps*1.96
    dirty = true
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.position.set(0,3.94,14)
    const span = Math.max(innerHeight < 600 ? 9.67 : 8.73,5.53/camera.aspect)
    const narrow = camera.aspect < .84
    snowman.position.set(...(narrow ? [-1.77,0,2.35] : [-3.12,0,.95]))
    snowman.scale.setScalar(narrow ? .63 : 1)
    sun.shadow.needsUpdate = true
    camera.fov = 2*Math.atan(span/28) * 180/Math.PI
    camera.lookAt(0,innerHeight<600 ? 2.56 : narrow ? 2.93 : 2.73,0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(3100000/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
    if (period) bund.load(period)
    dirty = true
  }
  resize()
  setPeriod(initialPeriod)
  window.addEventListener('resize',resize)

  let angle = 0, drag, restart = 0, shadowAngle = 0
  let paused = motion.matches
  canvas.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button !== 0) return
    drag = {x:e.clientX, y:e.clientY, base:angle}
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove',e => {
    if (drag && e.isPrimary) angle = drag.base+(e.clientX-drag.x)/innerHeight*5.6
  })
  canvas.addEventListener('pointerup',e => {
    if (drag && e.isPrimary && Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<7) {
      squirrel.call(e.clientX,e.clientY)
    }
  })
  canvas.addEventListener('lostpointercapture',() => {
    drag=null
    restart=elapsed+6
  })
  const toggle = document.querySelector('#motion')
  const syncMotion = () => {
    toggle.hidden = !motion.matches
    toggle.setAttribute('aria-pressed',String(!paused))
    toggle.title = paused ? '开启动画' : '暂停动画'
    toggle.setAttribute('aria-label', toggle.title)
    refresh()
  }
  syncMotion()
  toggle.addEventListener('click',() => {
    paused = !paused
    syncMotion()
  })
  motion.addEventListener('change',() => {
    paused=motion.matches
    syncMotion()
  })
  document.addEventListener('visibilitychange',() => {last = 0; refresh()})
  canvas.addEventListener('webglcontextrestored',refresh)
  let last, elapsed = 0
  function frame(now) {
    const rotating = Math.abs(angle-tree.rotation.y)>.0001
    if (document.hidden || (paused && !dirty && !rotating && !squirrel.reacting)) return
    const dt = last ? Math.min((now-last)/1000,.35) : 0
    if (!dirty && dt < .022) return
    last = now
    if (!paused) {
      elapsed += dt
      if (!drag && !squirrel.reacting && elapsed > restart) angle += dt*.116
    }
    dirty=false
    tree.rotation.y = T.MathUtils.damp(tree.rotation.y,angle,14,dt)
    if (Math.abs(tree.rotation.y-shadowAngle) > .035 || (drag && rotating)) {
      shadowAngle=tree.rotation.y
      sun.shadow.needsUpdate = true
    }
    squirrel.update(dt,paused)
    glow(elapsed,environment.glow,canvas.height,wildlife.squirrel.position,squirrel.flash)
    const portrait = camera.aspect < .945
    city(elapsed,period,portrait)
    ferry(elapsed,period,portrait)
    glints(elapsed)
    flakes(elapsed,canvas.height)
    renderer.render(scene,camera)
  }
  renderer.setAnimationLoop(frame)
  return {
    setPeriod,
    stop() {
      renderer.setAnimationLoop(null)
      window.removeEventListener('resize',resize)
      renderer.dispose()
    },
  }
}
