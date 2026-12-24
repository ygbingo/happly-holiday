import * as T from 'three'
import { ball, batch, cylinder, group, mesh, paint, path, randomSequence, shadow, tau } from './shapes.js'

const { sin, cos } = Math
const random = randomSequence(241225)
const grains = paint(512, (ctx,size) => {
  const pixels = ctx.createImageData(size,size)
  for (let i=0; i<pixels.data.length; i+=4) {
    const v = 205+random()*49
    pixels.data.set([v,v,Math.min(255,v+3),255],i)
  }
  ctx.putImageData(pixels,0,0)
})
grains.wrapS = grains.wrapT = T.RepeatWrapping
grains.anisotropy = 4

// An invisible shadow catcher sets the real-time scene on the riverfront.
export function ground(scene) {
  const catcher = mesh(scene,new T.PlaneGeometry(16,7),
    new T.ShadowMaterial({color:0x081230,opacity:.24,depthWrite:false}),0,-.003,.8)
  catcher.rotation.x = -Math.PI/2
  catcher.receiveShadow=true
  shadow(scene,0,.05,6,4.7,.72)
  shadow(scene,-.2,.6,4.7,3,.58)
}

// A knitted surface for the scarf and stocking cap.
const wool = paint(256,ctx=>{
  ctx.fillStyle = '#9e081d'
  ctx.fillRect(0,0,256,256)
  for(let i=0;i<32;i++) for(let j=-1;j<32;j++) {
    for(const side of [-1,1]) {
      ctx.strokeStyle = side===1 ? '#c51a23' : '#e82d2d'
      ctx.lineWidth=3.7
      ctx.beginPath()
      ctx.moveTo(i*8+4,j*8+8)
      ctx.lineTo(i*8+4+side*3,j*8+1)
      ctx.stroke()
    }
  }
})
wool.wrapS = wool.wrapT = T.RepeatWrapping
wool.repeat.set(2.4,1)
const fabric = new T.MeshPhongMaterial({map:wool,bumpMap:wool,bumpScale:.017,shininess:4,specular:0x25191a})
const pack = new T.MeshPhongMaterial({map:grains,bumpMap:grains,bumpScale:.01,specular:0x383842,shininess:9})
const stone = new T.MeshPhongMaterial({color:0x1d161b,specular:0x888888,shininess:15})
const wood=0x40281b

function lump(parent,x,y,z,w,h,d) {
  const shape = new T.SphereGeometry(1,52,35)
  const v = shape.attributes.position
  for (let i=0;i<v.count;i++) {
    const a=v.getX(i),b=v.getY(i),c=v.getZ(i)
    const r = 1+.013*sin(7*a-7*b+3*c) + .006*sin(22*c+12*a+17*b)+.007*cos(6*c-13*b)
    v.setXYZ(i,a*r,b*r,c*r)
  }
  shape.computeVertexNormals()
  mesh(parent,shape,pack,x,y,z).scale.set(w,h,d)
}

export function snowman(scene) {
  const person = group(scene,-3.12,0,.95)
  const body = group(person)
  body.rotation.y = .454
  lump(body,0,.443,0,.571,.565,.547)
  lump(body,0,1.203,0,.403,.391,.391)
  const cap = group(body,0,1.438,0)
  cap.rotation.z = .18
  const profile = [[.362,0],[.379,.052],[.348,.146],[.307,.231],[.247,.327],[.16,.383],[.037,.428]]
  mesh(cap,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),42),fabric)
  cylinder(cap,fabric,0,.049,0,.394,.401,.129,48)
  for(const y of [-.013,.113,.209,.251]) {
    const band = y>.15 ? .421-y*.451 : .397
    cylinder(cap,pack,0,y,0,band,band+.005,y>.15?.022:.012,48)
  }
  ball(cap,pack,0,.465,0,.118)
  for(let i=0;i<86;i++) {
    const a=random()*tau, b=random()*tau
    ball(cap,pack,.103*cos(a)*cos(b),.465+.103*sin(b),.103*sin(a)*cos(b),.017+random()*.013)
  }
  for(const s of [-1,1]) {
    ball(body,stone,s*.143,1.25,.359,.036,.041,.029)
    const end = s===-1 ? 1.09 : .914
    path(body,wood,.023,[[s*.394,.62,0],[s*.58,.764,.004],[s*.718,.849,0],[s*.91,end,.03]])
    path(body,wood,.014,[[s*.693,.84,.01],[s*.759,.949,.02],[s*.765,1.04,.06]])
    path(body,wood,.011,[[s*.816,end-.05,.032],[s*.919,end-.084,0],[s*.992,end-.049,.035]])
  }
  for(let i=-3; i<=3; i++) ball(body,stone,i*.042,1.059+.009*i*i,.361,.012+random()*.006)
  cylinder(body,0xff710b,.039,1.168,.492,.009,.063,.298).rotation.set(Math.PI/2+.092,0,-.245)
  for(let i=0;i<3;i++) ball(body,stone,.012*sin(i*2),.719-.191*i,[.475,.542,.552][i],.046,.043,.029)
  const scarf=group(body,0,.922,0)
  scarf.rotation.z=-.107
  for (let i=0;i<2;i++) {
    ball(scarf,fabric,0,i*.103-.051,0,.426,.099,.419).rotation.z=i*.119
  }
  for (let side=0;side<2;side++) {
    const tail=group(scarf,-.18-side*.122,-.246+side*.126,.483-side*.144)
    tail.rotation.z=-.18-side*.43
    tail.rotation.x=-.224
    const edge = new T.PlaneGeometry(.148,.551,12,12)
    const p = edge.attributes.position
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i)
      p.setZ(i,.008*sin(x*119+y*4)-y*y*.91)
    }
    edge.computeVertexNormals()
    mesh(tail,edge,fabric)
    for(let j=0;j<14;j++) cylinder(tail,fabric,.01*j-.069,-.293,-.07,.005,.004,.065+random()*.028,5)
  }
  shadow(person,0,0,1.86,1.25,.72)
  shadow(person,0,0,1.39,.86,.79)
  batch(body)
  return person
}
