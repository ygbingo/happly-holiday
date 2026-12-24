const INITIAL = 10
const PAGE = 20
const COOLDOWN = 2_000
const POLL = 4_000

function field(value, label, limit) {
  const clean = typeof value === 'string'
    ? value.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ').trim()
    : ''
  if (!clean.replace(/[\s\p{Cf}]/gu, '')) throw new Error(`请输入${label}`)
  if ([...clean].length > limit) throw new Error(`${label}最多 ${limit} 个字`)
  return clean
}

function validate({ name, text }) {
  return { name: field(name, '昵称', 12), text: field(text, '祝福', 60) }
}

// Separate Pages projects share one origin. Keep their histories independent.
function localFeed(receive, onError) {
  const key = 'holiday:wishes:' + new URL('.', window.location.href).pathname
  function parse(raw) {
    try {
      const rows = JSON.parse(raw)
      return Array.isArray(rows) ? rows : []
    } catch {
      return []
    }
  }

  // Replay a snapshot so that appending in another tab cannot shift a page.
  let history = []
  try {
    history = parse(window.localStorage.getItem(key))
  } catch {
    queueMicrotask(() => onError('浏览器已限制本地存储，弹幕仅在当前页面可见'))
  }

  function onStorage(event) {
    if (event.key !== key || !event.newValue) return
    const rows = parse(event.newValue)
    receive(rows.slice(parse(event.oldValue).length))
  }

  window.addEventListener('storage', onStorage)
  return {
    history(limit) {
      return history.splice(-limit).reverse()
    },
    post(row) {
      const append = () => {
        try {
          const rows = parse(window.localStorage.getItem(key))
          rows.push({ ...row, time: Date.now() })
          window.localStorage.setItem(key, JSON.stringify(rows))
        } catch {
          onError('无法保存弹幕，仅在当前页面显示')
        }
      }
      // Serialize read/append/write across tabs where Web Locks are available.
      const locks = window.navigator?.locks
      return locks ? locks.request(key, append) : append()
    },
    destroy: () => window.removeEventListener('storage', onStorage),
  }
}

function sharedFeed(url, key) {
  const endpoint = url.replace(/\/+$/, '') + '/rest/v1/holiday_messages'
  let oldest, newest

  async function request(suffix, body) {
    if (!url.startsWith('https://') || !key || key.startsWith('sb_secret_')) {
      throw new Error('共享弹幕配置不完整，请检查网址和公开密钥')
    }
    const response = await fetch(endpoint + suffix, {
      method: body ? 'POST' : 'GET',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8_000),
    }).catch(() => { throw new Error('网络连接失败，请稍后重试') })
    if (response.status === 429) throw new Error('弹幕发送太快，请稍后重试')
    if (!response.ok) throw new Error('共享弹幕暂时不可用，请稍后重试')
    return response
  }

  async function page(cursor, backwards, limit) {
    const order = backwards ? 'desc' : 'asc'
    const query = new URLSearchParams({
      select: 'id,name,text,created_at', order: `created_at.${order},id.${order}`, limit,
    })
    if (cursor) {
      // Preserve Postgres microseconds and timezone. UUID breaks timestamp ties.
      const op = backwards ? 'lt' : 'gt'
      const at = cursor.created_at
      query.set('or', `(created_at.${op}.${at},and(created_at.eq.${at},id.${op}.${cursor.id}))`)
    }
    const rows = await (await request('?' + query)).json()
    if (!Array.isArray(rows)) throw new Error('弹幕格式错误')
    return rows
  }

  return {
    post: row => request('', row),
    async history(limit) {
      const rows = await page(oldest, true, limit)
      if (!oldest) newest = rows[0]
      oldest = rows.at(-1)
      return rows
    },
    async live() {
      const rows = await page(newest, false, PAGE)
      if (rows.length) newest = rows.at(-1)
      return rows
    },
  }
}

export function createMessages(onIncoming, {
  onError = () => {}, canLoadHistory = () => true, onHistoryEnd = () => {}, env = import.meta.env ?? {},
} = {}) {
  const url = env.VITE_SUPABASE_URL?.trim() || ''
  const key = env.VITE_SUPABASE_ANON_KEY?.trim() || ''
  const shared = Boolean(url || key)
  const seen = new Set()
  const pending = new Set()
  let closed = false
  let first = true
  let nextSend = 0

  function receive(rows, history = false) {
    for (const row of rows) {
      if (closed || typeof row?.id !== 'string' || seen.has(row.id)) continue
      let message
      try {
        message = { id: row.id, ...validate(row) }
      } catch {
        continue
      }
      seen.add(row.id)
      if (pending.has(row.id)) continue
      if (history) onIncoming(message, { history: true })
      else onIncoming(message)
    }
  }

  // The history queue and the live poller have independent timers and retries.
  function repeat(task, interval, warning) {
    let timer, retry = 0
    async function tick() {
      if (closed) return
      if (!globalThis.document?.hidden) {
        try {
          if (await task() === false) return
          retry = 0
        } catch {
          if (!closed && !retry) onError(warning)
          retry = Math.min(retry * 2 || POLL, 60_000)
        }
      }
      if (!closed) timer = setTimeout(tick, retry || interval)
    }
    queueMicrotask(tick)
    return () => clearTimeout(timer)
  }

  const feed = shared ? sharedFeed(url, key) : localFeed(receive, onError)
  const stopHistory = repeat(async () => {
    if (!first && !canLoadHistory()) return
    const limit = first ? INITIAL : PAGE
    const rows = await feed.history(limit)
    first = false
    receive(rows, true)
    if (rows.length === limit) return true
    // Keep completion outside the retry loop, even if the consumer throws.
    queueMicrotask(() => { if (!closed) onHistoryEnd() })
    return false
  }, 500, '暂时无法读取历史祝福，正在重试')

  const stopLive = shared && repeat(async () => {
    if (first) return
    while (!closed && !document.hidden) {
      const rows = await feed.live()
      receive(rows)
      if (rows.length < PAGE) break
    }
  }, POLL, '暂时收不到新弹幕，正在重连')

  return {
    shared,
    async send(name, text) {
      if (closed) throw new Error('请刷新页面后再发送')
      const content = validate({ name, text })
      if (Date.now() < nextSend) throw new Error('请间隔 2 秒再发送')
      if (shared && !crypto.randomUUID) throw new Error('请通过 HTTPS 页面发送共享弹幕')
      const id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)
      nextSend = Date.now() + COOLDOWN
      // A concurrent GET can confirm delivery even when a POST response is lost.
      pending.add(id)
      try {
        await feed.post({ id, ...content })
      } catch (error) {
        if (!seen.has(id)) throw error
      } finally {
        pending.delete(id)
      }
      seen.add(id)
      return { id, ...content }
    },
    destroy() {
      if (closed) return
      closed = true
      stopHistory()
      if (shared) stopLive()
      feed.destroy?.()
    },
  }
}
