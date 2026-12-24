const REPLAY_SPACING = 3200

// History arrives newest first, live messages oldest first. Keep new arrivals
// separate until the next round so they can't move the current playback cursor.
export function createWishPlayback() {
  let wishes = []
  const arrivals = []
  const live = []
  let complete = false
  let cursor = 0
  let repeating = false
  let nextReplay = 0
  let lastId

  return {
    add(message, { history = false, own = false } = {}) {
      if (history) {
        wishes.push(message)
        return
      }
      arrivals.push(message)
      if (own) live.unshift({ ...message, immediate: true })
      else live.push(message)
    },
    needsHistory: () => !complete && wishes.length - cursor < 5,
    finishHistory() { complete = true },

    // Called only when a lane is free. Live messages bypass the replay timer.
    take(now, hasVisibleWishes) {
      if (live.length) {
        const message = live.shift()
        nextReplay = now + REPLAY_SPACING
        lastId = message.id
        return message
      }
      if (now < nextReplay) return
      if (cursor === wishes.length) {
        if (!complete || hasVisibleWishes) return
        if (arrivals.length) {
          wishes = arrivals.reverse().concat(wishes)
          arrivals.length = 0
        }
        if (!wishes.length) return
        // A live wish shown at the boundary already opened the next round.
        cursor = wishes.length > 1 && wishes[0].id === lastId ? 1 : 0
        repeating = true
      }
      const message = wishes[cursor++]
      lastId = message.id
      nextReplay = now + REPLAY_SPACING
      return { ...message, immediate: !repeating && cursor === 1, repeating }
    },
  }
}
