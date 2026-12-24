import './style.css'
import { createScene } from './scene.js'
import { localPeriod } from './period.js'
import { createMessages } from './messages.js'

const byId = id => document.getElementById(id)
const world = byId('world')
const stream = byId('stream')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const storageKey = 'holiday:nickname:' + new URL('.', location.href).pathname

let noticeTimer
function notify(message) {
  clearTimeout(noticeTimer)
  byId('notice').textContent = message
  noticeTimer = setTimeout(() => { byId('notice').textContent = '' }, 3200)
}

function describe(button, label) {
  button.title = label
  button.setAttribute('aria-label', label)
}

// A manual scene choice lasts until the tab reloads or the visitor selects auto.
let scene
let selection = 'auto'
let period = localPeriod()
const labels = { auto:'跟随时间', morning:'清晨', noon:'午间', night:'夜晚' }
const picker = byId('period')
const list = byId('periods')

function setMenu(open) {
  picker.setAttribute('aria-expanded', String(open))
  list.hidden = !open
}

function updatePeriod() {
  const next = selection === 'auto' ? localPeriod() : selection
  picker.querySelector('use').setAttribute('href', '#' + next)
  picker.querySelector('span').textContent = labels[next]
  describe(picker, '切换场景，当前为' + labels[next] + (selection === 'auto' ? '（跟随当地时间）' : ''))
  for (const item of list.children) {
    item.setAttribute('aria-pressed', String(item.dataset.period === selection))
  }
  if (period === next) return
  period = next
  scene?.setPeriod(period)
  document.body.dataset.period = period
}

for (const [key,label] of Object.entries(labels)) {
  const button = document.createElement('button')
  button.dataset.period = key
  button.innerHTML = '<svg aria-hidden="true"><use href="#' + key + '"/></svg>'
  button.append(label)
  button.addEventListener('click', () => {
    selection = key
    updatePeriod()
    setMenu(false)
    picker.focus()
  })
  list.append(button)
}
picker.addEventListener('click', () => setMenu(list.hidden))
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('.picker')) setMenu(false)
})
document.addEventListener('focusin', e => {
  if (!e.target.closest('.picker')) setMenu(false)
})
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !list.hidden) {
    setMenu(false)
    picker.focus()
  }
})
updatePeriod()
document.addEventListener('visibilitychange', updatePeriod)
setInterval(updatePeriod, 15000)

const track = byId('audio')
const music = byId('music')
track.volume = .56
music.addEventListener('click', async () => {
  if (!track.paused) return track.pause()
  try {
    await track.play()
  } catch {
    notify('音乐暂时无法播放，请稍后重试')
  }
})
function showPlayback() {
  music.setAttribute('aria-pressed', String(!track.paused))
  describe(music, (track.paused ? '播放' : '暂停') + ' Jingle Bells')
}
track.addEventListener('playing',showPlayback)
track.addEventListener('pause',showPlayback)

const fullscreen = byId('fullscreen')
fullscreen.hidden = !document.fullscreenEnabled
fullscreen.addEventListener('click',async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notify('当前浏览器无法切换全屏')
  }
})
document.addEventListener('fullscreenchange',() => {
  const active = Boolean(document.fullscreenElement)
  describe(fullscreen, active ? '退出全屏' : '进入全屏')
  fullscreen.querySelector('path').setAttribute('d',active
    ? 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5'
    : 'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5')
})

const visibility = byId('visibility')
const liveQueue = []
const historyQueue = []
const lanes = []
let nextReplay = 0
function showMessages(visible) {
  stream.hidden = !visible
  visibility.setAttribute('aria-pressed',String(visible))
  describe(visibility, visible ? '隐藏弹幕' : '显示弹幕')
  if (!visible) {
    liveQueue.length = 0
    lanes.length = 0
    stream.replaceChildren()
  }
}
visibility.addEventListener('click', () => showMessages(stream.hidden))

// Pace each lane by the previous message's width so long wishes never collide.
function playNext() {
  if (document.hidden || stream.hidden) return
  const now = Date.now()
  if (!liveQueue.length && (!historyQueue.length || now < nextReplay)) return
  const spacing = Math.max(48,innerHeight*.063)
  const count = reduced.matches ? 1 : Math.max(1,Math.floor(innerHeight*.43/spacing))
  for (let lane=0; lane<count; lane++) {
    if (lanes[lane] > now) continue
    // Space out old wishes so they don't arrive in a wall or block live replies.
    const replay = !liveQueue.length
    if (replay && (!historyQueue.length || now < nextReplay)) break
    const firstReplay = replay && !nextReplay
    const { name, text, own } = replay ? historyQueue.shift() : liveQueue.shift()
    if (replay) nextReplay = now + 3200
    const bubble = document.createElement('div')
    bubble.className = 'wish'
    const nick = document.createElement('b')
    nick.textContent = name
    bubble.append(nick, text)
    stream.append(bubble)
    bubble.style.top = 'calc(24% + '+ lane*spacing +'px)'
    const width = bubble.offsetWidth
    if (reduced.matches) {
      lanes[lane] = now + 5000
      setTimeout(() => bubble.remove(), 5000)
      continue
    }
    const speed = Math.max(74, innerWidth/12)
    const start = own || firstReplay ? Math.max(innerWidth*.12,innerWidth*.92-width) : innerWidth
    const duration = (start+width+18)/speed*1000
    lanes[lane] = now + (width+44)/speed*1000
    const scroll = bubble.animate([
      { transform:'translateX('+start+'px)' },
      { transform:'translateX(-'+(width+18)+'px)' },
    ], {duration,fill:'forwards'})
    scroll.onfinish = () => bubble.remove()
  }
}
function enqueue(message, { history = false, own = false } = {}) {
  if (history) historyQueue.push(message)
  else if (own) liveQueue.unshift({...message,own})
  else if (!stream.hidden) liveQueue.push(message)
  playNext()
}
setInterval(playNext, 250)
const feed = createMessages(enqueue, {
  onError: notify,
  canLoadHistory: () => !stream.hidden && !document.hidden && historyQueue.length < 5,
})
const nickname = byId('nickname')
const message = byId('message')
const form = byId('send')
const submit = form.querySelector('button')
form.title = feed.shared ? '昵称和祝福将永久保存并公开展示' : '祝福在当前浏览器的标签页之间同步'
if (feed.shared) {
  message.placeholder = '留下祝福，永久公开'
  message.setAttribute('aria-description', form.title)
}
try { nickname.value = localStorage.getItem(storageKey) || '' } catch { /* Private mode */ }
nickname.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing && !message.value.trim()) {
    e.preventDefault()
    message.focus()
  }
})
form.addEventListener('submit',async e => {
  e.preventDefault()
  if (submit.disabled) return
  const original = message.value
  try {
    submit.disabled = true
    const sent = await feed.send(nickname.value,original)
    try { localStorage.setItem(storageKey,sent.name) } catch { /* Session only */ }
    if (message.value === original) message.value = ''
    showMessages(true)
    enqueue(sent, { own:true })
  } catch (error) {
    notify(error.message)
    if (error.message.includes('昵称')) nickname.focus()
    else message.focus()
  } finally {
    submit.disabled = false
  }
})

// Browsers without WebGL2 can still play a recording of the correct scene.
// Only request video on failure. Normal visits download one backdrop and the GLB.
document.body.dataset.period = period
function showPostcard(error) {
  if (document.body.classList.contains('postcard')) return
  console.warn('3D 场景不可用',error)
  scene?.stop()
  document.body.classList.add('postcard')
  const film = document.createElement('video')
  film.loop = film.muted = film.playsInline = true
  film.preload = 'none'
  film.setAttribute('aria-label','外滩圣诞树动画')
  world.after(film)
  const control = byId('motion').cloneNode(true)
  byId('motion').replaceWith(control)
  control.hidden = false
  function playback() {
    describe(control,film.paused ? '播放动画' : '暂停动画')
    control.setAttribute('aria-pressed',String(!film.paused))
  }
  function play() {
    film.play().catch(playback)
  }
  function load() {
    const file = (innerWidth/innerHeight<.945 ? 'portrait-' : '') + period
    if (file === film.dataset.scene) return
    film.dataset.scene = file
    const url = import.meta.env.BASE_URL+'postcards/'+file
    film.poster = url+'.jpg'
    film.src = url+'.mp4'
    if (!reduced.matches) play()
  }
  control.addEventListener('click',()=>film.paused ? play() : film.pause())
  film.addEventListener('playing',playback)
  film.addEventListener('pause',playback)
  window.addEventListener('resize',load)
  reduced.addEventListener('change',()=>reduced.matches ? film.pause() : play())
  playback()
  load()
  scene = { setPeriod:load }
  notify('当前浏览器使用动画回放，仍可发送祝福和播放音乐')
}

createScene(world, period, showPostcard).then(instance => {
  if (document.body.classList.contains('postcard')) return instance.stop()
  scene = instance
  scene.setPeriod(period)
  document.body.classList.add('ready')
}).catch(showPostcard)
