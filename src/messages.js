const DAY = 86_400_000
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
  const recent = (raw) => {
    try {
      return JSON.parse(raw).filter(row => row?.time > Date.now() - DAY).slice(-5)
    } catch {
      return []
    }
  }

  function onStorage(event) {
    if (event.key === key) receive(recent(event.newValue))
  }

  window.addEventListener('storage', onStorage)
  queueMicrotask(() => {
    try {
      const raw = window.localStorage.getItem(key)
      const rows = recent(raw)
      if (raw && !rows.length) window.localStorage.removeItem(key)
      receive(rows)
    } catch {
      onError('浏览器已限制本地存储，弹幕仅在当前页面可见')
    }
  })

  return {
    post(row) {
      try {
        const history = recent(window.localStorage.getItem(key))
        const rows = [...history.slice(-4), { ...row, time: Date.now() }]
        window.localStorage.setItem(key, JSON.stringify(rows))
      } catch {
        onError('无法保存弹幕，仅在当前页面显示')
      }
    },
    destroy: () => window.removeEventListener('storage', onStorage),
  }
}

function sharedFeed(receive, onError, url, key) {
  const endpoint = url.replace(/\/+$/, '') + '/rest/v1/holiday_messages'
  let timer
  let stopped = false
  let delay = POLL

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

  async function poll() {
    if (!document.hidden) {
      try {
        const response = await request('?select=id,name,text&order=created_at.desc,id.desc&limit=20')
        receive((await response.json()).reverse())
        delay = POLL
      } catch {
        if (!stopped && delay === POLL) onError('暂时收不到新弹幕，正在重连')
        delay = Math.min(delay * 2, 60_000)
      }
    }
    if (!stopped) timer = setTimeout(poll, delay)
  }

  poll()
  return {
    post: row => request('', row),
    destroy() {
      stopped = true
      clearTimeout(timer)
    },
  }
}

export function createMessages(onIncoming, { onError = () => {}, env = import.meta.env ?? {} } = {}) {
  const url = env.VITE_SUPABASE_URL?.trim() || ''
  const key = env.VITE_SUPABASE_ANON_KEY?.trim() || ''
  const shared = Boolean(url || key)
  const seen = new Set()
  let first = true
  let closed = false
  let nextSend = 0

  function remember(id) {
    seen.add(id)
    if (seen.size > 100) seen.delete(seen.values().next().value)
  }

  function receive(rows) {
    if (closed) return
    const incoming = []
    for (const row of rows) {
      if (typeof row?.id !== 'string' || seen.has(row.id)) continue
      // Storage and the public API are both untrusted inputs.
      try {
        incoming.push({ id: row.id, ...validate(row) })
        remember(row.id)
      } catch {
        continue
      }
    }
    const batch = first ? incoming.slice(-5) : incoming
    first = false
    for (const row of batch) onIncoming(row)
  }

  const feed = shared ? sharedFeed(receive, onError, url, key) : localFeed(receive, onError)
  return {
    shared,
    async send(name, text) {
      if (closed) throw new Error('请刷新页面后再发送')
      const content = validate({ name, text })
      if (Date.now() < nextSend) throw new Error('请间隔 2 秒再发送')
      if (shared && !crypto.randomUUID) throw new Error('请通过 HTTPS 页面发送共享弹幕')
      const id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)
      nextSend = Date.now() + COOLDOWN
      // A poll may see this row before the POST response has arrived.
      remember(id)
      try {
        await feed.post({ id, ...content })
      } catch (error) {
        seen.delete(id)
        throw error
      }
      return { id, ...content }
    },
    destroy() {
      closed = true
      feed.destroy()
    },
  }
}
