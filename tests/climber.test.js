import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { climber } from '../src/climber.js'
import { createWildlife } from '../src/wildlife.js'

test('squirrel climbs, reacts, hides, and returns when a visitor taps the tree', t => {
  const previous = ['document','innerWidth','innerHeight'].map(key=>[key,globalThis[key]])
  t.after(() => {
    for (const [key,val] of previous) {
      if (val === undefined) delete globalThis[key]
      else globalThis[key]=val
    }
  })
  const button = Object.assign(new EventTarget(),{style:{}})
  globalThis.document = { getElementById:()=>button }
  globalThis.innerWidth = 1200
  globalThis.innerHeight = 800
  const scene = new T.Scene()
  const tree = new T.Group()
  scene.add(tree)
  const camera = new T.PerspectiveCamera(33,1.5,.2,68)
  camera.position.set(0,3.94,14)
  camera.lookAt(0,2.73,0)
  camera.updateMatrixWorld()
  const wildlife = createWildlife(scene)
  const { squirrel } = wildlife
  const animal = climber(scene,tree,camera,wildlife,()=>{})
  const step = count => {
    for(let i=0;i<count;i++) {
      if (!animal.reacting) tree.rotation.y += .116/30
      animal.update(1/30,false)
      assert.ok(squirrel.position.toArray().every(Number.isFinite))
    }
  }
  step(1)
  assert.equal(button.hidden,false)
  const start = squirrel.position.y
  step(90)
  assert.ok(squirrel.position.y > start+1)
  button.dispatchEvent(new Event('click'))
  assert.ok(animal.flash>.25)
  step(18)
  assert.ok(animal.reacting)
  assert.ok(Math.abs(squirrel.rotation.y)<.05)
  step(160)
  assert.ok(!animal.reacting)
  assert.ok(squirrel.position.y>3)
  step(135)
  assert.ok(!squirrel.visible && button.hidden)
  animal.call(20,20)
  assert.ok(!animal.reacting)
  animal.call(590,444)
  step(10)
  assert.ok(squirrel.visible && !button.hidden)
  assert.ok(animal.reacting)
  assert.ok(squirrel.position.x<0)
})
