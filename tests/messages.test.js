import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createMessages } from '../src/messages.js'

const row = i => ({ id: String(i), name: '小鹿', text: '祝福' + i, time: Date.now() })

function local(t, rows = []) {
  const key = 'holiday:wishes:/happy-holiday/'
  const storage = new Map([[key, JSON.stringify(rows)]])
  globalThis.window = Object.assign(new EventTarget(), {
    location: { href: 'https://example.github.io/happy-holiday/' },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, value) => storage.set(k, value),
      removeItem: k => storage.delete(k),
    },
  })
  const incoming = []
  const feed = createMessages(message => incoming.push(message))
  t.after(() => {
    feed.destroy()
    delete globalThis.window
  })
  const emit = value => window.dispatchEvent(Object.assign(new Event('storage'), {
    key, newValue: JSON.stringify(value),
  }))
  return { feed, incoming, emit, history: () => JSON.parse(storage.get(key)) }
}

test('local history, validation, cross-tab delivery, de-duplication and disposal', async t => {
  const { feed, incoming, emit, history } = local(t, [
    { ...row(0), time: Date.now() - 86_400_001 }, row(1), row(2), { ...row(3), text: {} },
  ])
  await setImmediate()
  assert.equal(feed.shared, false)
  assert.deepEqual(incoming.map(item => item.id), ['1', '2'])
  await assert.rejects(feed.send(' ', '你好'), /昵称/)
  await assert.rejects(feed.send('🎄'.repeat(13), '你好'), /12/)
  await assert.rejects(feed.send('小鹿', '\u200b'), /祝福/)
  await assert.rejects(feed.send('小鹿', '🎄'.repeat(61)), /60/)
  const own = await feed.send(' 🎄 ', '🎄'.repeat(60))
  assert.equal(own.name, '🎄')
  assert.equal(history().at(-1).id, own.id)
  await assert.rejects(feed.send('小鹿', '你好'), /间隔/)
  emit([...history(), row(4)])
  feed.destroy()
  emit([row(5)])
  assert.deepEqual(incoming.map(item => item.id), ['1', '2', '4'])
})

function shared(t, request) {
  globalThis.document = { hidden: false }
  let poll
  t.mock.method(globalThis, 'setTimeout', callback => { poll = callback })
  t.mock.method(globalThis, 'fetch', request)
  const env = { VITE_SUPABASE_URL: 'https://example.supabase.co/', VITE_SUPABASE_ANON_KEY: 'sb_publishable_test' }
  const incoming = []
  const errors = []
  const feed = createMessages(message => incoming.push(message), {
    env, onError: error => errors.push(error),
  })
  t.after(() => {
    feed.destroy()
    delete globalThis.document
  })
  return { feed, incoming, errors, refresh: () => poll() }
}

test('shared startup, polling and a POST racing with a GET', async t => {
  const rows = [7, 6, 5, 4, 3, 2, 1].map(row)
  let finishPost
  const { feed, incoming, refresh } = shared(t, async (url, options) => {
    if (options.method === 'POST') {
      rows.unshift(JSON.parse(options.body))
      return new Promise(resolve => { finishPost = () => resolve(new Response(null, { status: 201 })) })
    }
    return Response.json(rows)
  })
  await setImmediate()
  assert.equal(feed.shared, true)
  assert.deepEqual(incoming.map(item => item.id), ['3', '4', '5', '6', '7'])
  const sent = feed.send('小兔', '圣诞快乐')
  rows.unshift(row(8))
  await refresh()
  finishPost()
  assert.equal((await sent).id, rows[1].id)
  await refresh()
  assert.deepEqual(incoming.map(item => item.id), ['3', '4', '5', '6', '7', '8'])
})

test('network errors surface to the caller, then polling recovers', async t => {
  let offline = true
  const { feed, incoming, refresh, errors } = shared(t, async () => {
    if (offline) throw new Error('offline')
    return Response.json([row(1)])
  })
  await assert.rejects(feed.send('小兔', '圣诞快乐'), /网络/)
  await setImmediate()
  assert.match(errors[0], /重连/)
  offline = false
  await refresh()
  assert.equal(incoming[0].id, '1')
})
