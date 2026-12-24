import test from 'node:test'
import assert from 'node:assert/strict'
import { createWishPlayback } from '../src/wish-playback.js'

function playlist(...ids) {
  const player = createWishPlayback()
  for (const id of ids) player.add({ id }, { history:true })
  player.finishHistory()
  return player
}

test('replays the full history in order, waiting for both pagination and the last bubble', () => {
  const player = createWishPlayback()
  for (let id=6; id>0; id--) player.add({ id }, { history:true })
  assert.equal(player.needsHistory(), false)
  for (let i=0; i<6; i++) assert.equal(player.take(i*4000, false).id, 6-i)
  assert.equal(player.needsHistory(), true)
  assert.equal(player.take(24000, false), undefined)
  player.add({ id:0 }, { history:true })
  player.finishHistory()
  assert.equal(player.take(25000, false).id, 0)
  assert.equal(player.take(30000, true), undefined)
  for (let i=0; i<14; i++) {
    const wish = player.take(31000 + i*4000, false)
    assert.equal(wish.id, 6-i%7)
    assert.equal(wish.repeating, true)
  }
  assert.equal(player.needsHistory(), false)
})

test('new and own wishes take priority, resume the old cursor and join the next round once', () => {
  const player = playlist(2,1)
  assert.equal(player.take(0, false).id, 2)
  player.add({ id:3 })
  player.add({ id:4 }, { own:true })
  const own = player.take(1, true)
  assert.equal(own.id, 4)
  assert.equal(own.immediate, true)
  assert.equal(player.take(2, true).id, 3)
  assert.equal(player.take(300, true), undefined)
  assert.equal(player.take(4000, true).id, 1)
  assert.deepEqual([8,12,16,20].map(t=>player.take(t*1000, false).id), [4,3,2,1])
})

test('empty history starts looping on first arrival without overlapping a single wish', () => {
  const player = playlist()
  assert.equal(player.take(0, false), undefined)
  player.add({ id:1 })
  assert.equal(player.take(1, false).id, 1)
  assert.equal(player.take(9000, true), undefined)
  assert.equal(player.take(14000, false).id, 1)
  assert.equal(player.take(19000, true), undefined)
  assert.equal(player.take(28000, false).id, 1)
})

test('live arrivals at a loop boundary never play twice in succession when others are available', () => {
  const player = playlist(2,1)
  assert.equal(player.take(0, false).id, 2)
  assert.equal(player.take(4000, false).id, 1)
  player.add({ id:3 })
  assert.equal(player.take(4100, true).id, 3)
  assert.deepEqual([9,13,17].map(t=>player.take(t*1000, false).id), [2,1,3])
})
