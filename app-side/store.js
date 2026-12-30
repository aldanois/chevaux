/**
 * Ajustes y charlas guardados en el teléfono (en los ajustes de esta app
 * dentro de Zepp). `storage` guarda solo textos.
 */
import { DEFAULTS, PHRASES, cleanBotKey, cleanKey, isWebhook, phraseList } from '../shared/config'

const HISTORY_MESSAGES = 12
const HISTORY_CHARS = 6000
const SEEN_FILES = 40
const RECENT = 3 * 60 * 1000

function read(storage, name) {
  const value = storage.getItem(name)
  return value === undefined || value === null || value === '' ? DEFAULTS[name] : String(value)
}

function readList(storage, name) {
  try {
    const list = JSON.parse(storage.getItem(name) || '[]')
    return Array.isArray(list) ? list : []
  } catch (e) {
    return []
  }
}

export function readSettings(storage) {
  const bot = read(storage, 'talkTo') === 'bot'
  const botUrl = read(storage, 'botUrl').trim()
  const botKey = cleanBotKey(read(storage, 'botKey'))
  const phrases = phraseList(read(storage, 'phrases'))
  return {
    bot,
    botUrl,
    botKey,
    hasBot: isWebhook(botUrl) && Boolean(botKey),
    key: cleanKey(read(storage, 'apiKey')),
    model: read(storage, 'model').trim(),
    language: read(storage, 'language'),
    search: read(storage, 'search') === 'true',
    about: read(storage, 'about').trim(),
    phrases: phrases.length ? phrases : PHRASES[bot ? 'bot' : 'grok'],
  }
}

/** Si la charla es larga, se queda con lo último, empezando por una pregunta. */
export function trimHistory(history) {
  let start = -HISTORY_MESSAGES // por si no hay ninguna: el Bot puede escribir solo
  let chars = 0
  for (let i = history.length - 1; i >= 0; i -= 1) {
    chars += history[i].content.length
    if (history.length - i > HISTORY_MESSAGES) return history.slice(start)
    if (chars > HISTORY_CHARS && start >= 0) return history.slice(start)
    if (history[i].role === 'user') start = i
  }
  return history
}

/** La charla con el Bot y la de Grok sin Bot van por separado. */
export function openChat(storage, { bot }) {
  const name = bot ? 'historyBot' : 'history'
  const messages = () => readList(storage, name)
  return {
    messages,
    add(list) {
      storage.setItem(name, JSON.stringify(trimHistory(messages().concat(list))))
      storage.setItem('lastMessage', String(Date.now()))
    },
    clear() {
      storage.setItem(name, '[]')
    },
    /** ¿Hubo un mensaje hace un momento? Entonces el reloj reabre en la charla. */
    isRecent: () => messages().length > 0 && Date.now() - Number(storage.getItem('lastMessage') || 0) < RECENT,
  }
}

/** Archivos del Bot que ya se leyeron, por si alguno no se pudo borrar. */
export function openSeen(storage) {
  const ids = () => readList(storage, 'seenFiles')
  return {
    has: (id) => ids().indexOf(id) >= 0,
    add: (list) => storage.setItem('seenFiles', JSON.stringify(ids().concat(list).slice(-SEEN_FILES))),
  }
}
