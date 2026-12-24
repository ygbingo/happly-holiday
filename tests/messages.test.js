import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createMessages } from '../src/messages.js'

const old = '2022-12-24T18:00:00.123456+00:00'
const next = '2022-12-24T18:00:00.123457+00:00'
const row = (i, at = old) => ({
  id: String(i).padStart(4, '0'), name: '小鹿', text: '祝福' + i, time: Date.parse(at), created_at: at,
})
const series = (length, start = 0, at) => Array.from({ length }, (_, i) => row(start + i, at))
const ids = rows => rows.map(r => r.id)

function clock(t) {
  globalThis.document = { hidden: false }
  t.after(() => { delete globalThis.document })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  return async (ms = 0) => {
    t.mock.timers.tick(ms)
    await setImmediate()
  }
}

function local(t, rows, options = {}) {
  const key = 'holiday:wishes:/happly-holiday/'
  const storage = new Map([[key, JSON.stringify(rows)]])
  globalThis.window = Object.assign(new EventTarget(), {
    location: { href: 'https://example.github.io/happly-holiday/' },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, value) => storage.set(k, value),
    },
  })
  const history = [], live = []
  const tab = window
  const feed = createMessages((message, meta) => (meta?.history ? history : live).push(message), options)
  t.after(() => {
    feed.destroy()
    if (tab === globalThis.window) delete globalThis.window
  })
  function emit(value) {
    const oldValue = storage.get(key), newValue = JSON.stringify(value)
    storage.set(key, newValue)
    window.dispatchEvent(Object.assign(new Event('storage'), { key, oldValue, newValue }))
  }
  return { feed, history, live, emit, saved: () => JSON.parse(storage.get(key)) }
}

test('local replay keeps old messages, validates input and de-duplicates across tabs', async t => {
  const original = [...series(7), { ...row(7), text: {} }]
  const { feed, history, live, emit, saved } = local(t, original)
  await setImmediate()
  assert.equal(feed.shared, false)
  assert.deepEqual(ids(history), ids(series(7).reverse()))
  await assert.rejects(feed.send(' ', '你好'), /昵称/)
  await assert.rejects(feed.send('🎄'.repeat(13), '你好'), /12/)
  await assert.rejects(feed.send('小鹿', '\u200b'), /祝福/)
  await assert.rejects(feed.send('小鹿', '🎄'.repeat(61)), /60/)
  const own = await feed.send(' 🎄 ', '🎄'.repeat(60))
  assert.equal(own.name, '🎄')
  assert.deepEqual(saved().slice(0, -1), original)
  assert.equal(saved().at(-1).id, own.id)
  await assert.rejects(feed.send('小鹿', '你好'), /间隔/)
  emit([...saved(), row(8), row(8), own])
  feed.destroy()
  emit([...saved(), row(9)])
  assert.deepEqual(ids(live), ids([row(8)]))
})

test('local history can pause while another tab appends, then replay everything on reopening', async t => {
  const advance = clock(t)
  let ready = false
  const first = local(t, series(110), { canLoadHistory: () => ready })
  await advance()
  assert.equal(first.history.length, 10)
  first.emit([...first.saved(), row(110)])
  assert.deepEqual(ids(first.live), ids([row(110)]))
  await advance(500)
  assert.equal(first.history.length, 10)
  ready = true
  for (let i = 0; i < 6; i++) await advance(500)
  assert.deepEqual(ids(first.history), ids(series(110).reverse()))
  const saved = first.saved()
  first.feed.destroy()
  const reopened = local(t, saved)
  await advance()
  for (let i = 0; i < 6; i++) await advance(500)
  assert.deepEqual(ids(reopened.history), ids(saved.reverse()))
})

test('destroying the feed while its last page is pending suppresses completion', async t => {
  const onHistoryEnd = t.mock.fn()
  const { feed } = local(t, series(2), { onHistoryEnd })
  await Promise.resolve()
  feed.destroy()
  await setImmediate()
  assert.equal(onHistoryEnd.mock.callCount(), 0)
})

// Model PostgREST keyset queries, including microsecond timestamps and UUID ties.
function shared(t, rows, canLoadHistory) {
  const advance = clock(t)
  const history = [], live = [], errors = [], requests = [], finished = []
  const server = { post: () => new Response(null, { status: 201 }) }
  const compare = (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'POST') return server.post(JSON.parse(options.body))
    const query = new URL(url).searchParams
    requests.push(query)
    const backwards = query.get('order') === 'created_at.desc,id.desc'
    if (backwards ? server.failHistory : server.failLive) throw new Error('offline')
    const direction = backwards ? -1 : 1
    let page = rows.slice().sort((a, b) => direction * compare(a, b))
    if (query.has('or')) {
      const [,op,at,id] = query.get('or').match(/^\(created_at\.(gt|lt)\.([^,]+),and\(created_at\.eq\.\2,id\.\1\.([^)]+)\)\)$/)
      const cursor = { id, created_at: at }
      page = page.filter(r => (op === 'lt' ? -1 : 1) * compare(r, cursor) > 0)
    }
    return Response.json(page.slice(0, Number(query.get('limit'))))
  })
  const env = { VITE_SUPABASE_URL: 'https://example.supabase.co/', VITE_SUPABASE_ANON_KEY: 'sb_publishable_test' }
  const feed = createMessages((r, meta) => (meta?.history ? history : live).push(r), {
    env, canLoadHistory, onError: error => errors.push(error),
    onHistoryEnd: () => finished.push(history.length),
  })
  t.after(() => feed.destroy())
  return { feed, server, history, live, errors, advance, requests, finished }
}

test('paused history, 125 older messages with tied timestamps and multiple live pages', async t => {
  const original = [...series(48), ...series(77, 48, next)]
  const rows = original.slice()
  let ready = false
  const { history, live, advance, requests } = shared(t, rows, () => ready)
  await advance()
  assert.deepEqual(ids(history), ids(original.slice(-10).reverse()))
  assert.equal(requests[0].get('select'), 'id,name,text,created_at')
  const newRows = series(51, 125, next)
  rows.push(...newRows)
  await advance(4000)
  assert.equal(history.length, 10)
  assert.equal(requests.length, 4)
  assert.deepEqual(ids(live), ids(newRows))
  ready = true
  document.hidden = true
  await advance(4000)
  assert.equal(requests.length, 4)
  document.hidden = false
  for (let i = 0; i < 6; i++) await advance(500)
  assert.deepEqual(ids(history), ids(original.reverse()))
  rows.push({ ...row(1), created_at: '2023-01-01T00:00:00+00:00' })
  await advance(4000)
  assert.deepEqual(ids(live), ids(newRows))
})

test('POST observed by GET renders only for sender, even when the response is lost', async t => {
  const rows = []
  const { feed, server, history, live, advance, finished } = shared(t, rows)
  await advance()
  assert.deepEqual(finished, [0])
  assert.equal(feed.shared, true)
  let rejectPost
  server.post = item => {
    rows.push({ ...item, created_at: old })
    return new Promise((_, reject) => { rejectPost = reject })
  }
  const sent = feed.send('小兔', '圣诞快乐')
  rows.push(row(1, next))
  await advance(4000)
  rejectPost(new Error('lost response'))
  assert.equal((await sent).id, rows[0].id)
  await advance(4000)
  assert.deepEqual(history, [])
  assert.deepEqual(finished, [0])
  assert.deepEqual(ids(live), ids([row(1)]))
})

test('history and live retries keep independent cursors and stop after disposal', async t => {
  const rows = series(39)
  const { feed, server, history, live, advance, errors, requests, finished } = shared(t, rows)
  await advance()
  server.failHistory = true
  server.post = () => { throw new Error('offline') }
  await assert.rejects(feed.send('小兔', '圣诞快乐'), /网络/)
  await advance(500)
  assert.match(errors[0], /历史/)
  assert.deepEqual(finished, [])
  rows.push(row(39))
  await advance(3500)
  assert.deepEqual(ids(live), ids([row(39)]))
  server.failHistory = false
  await advance(500)
  assert.deepEqual(finished, [])
  await advance(500)
  assert.deepEqual(finished, [39])
  assert.deepEqual(ids(history), ids(series(39).reverse()))
  server.failLive = true
  rows.push(row(40))
  await advance(3000)
  assert.match(errors[1], /重连/)
  server.failLive = false
  await advance(4000)
  assert.deepEqual(ids(live), ids([row(39), row(40)]))
  feed.destroy()
  const count = requests.length
  await advance(10_000)
  assert.equal(requests.length, count)
  assert.deepEqual(finished, [39])
})
