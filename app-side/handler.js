/**
 * Atiende los pedidos del reloj. Está separado de index.js para poder probarlo
 * sin el teléfono.
 */
import { cleanKey } from '../shared/config'
import { messageFor } from '../shared/messages'
import { toBytes } from './audio'
import { sendToBot } from './bot'
import { ask, transcribe } from './grok'
import { collectReplies } from './replies'
import { openChat, openSeen, readSettings } from './store'

export function createHandler(storage) {
  const seen = openSeen(storage)
  const open = () => {
    const settings = readSettings(storage)
    return { settings, chat: openChat(storage, settings) }
  }

  const actions = {
    estado() {
      const { settings, chat } = open()
      return {
        bot: settings.bot,
        listo: settings.bot ? settings.hasBot : Boolean(settings.key),
        voz: Boolean(settings.key),
        frases: settings.phrases,
        charla: chat.messages(),
        reciente: chat.isRecent(),
      }
    },

    preguntar({ texto }) {
      const { settings, chat } = open()
      const question = { role: 'user', content: texto }
      if (!settings.bot) {
        return ask(texto, Object.assign({ history: chat.messages() }, settings)).then((answer) => {
          chat.add([question, { role: 'assistant', content: answer }])
          return { charla: chat.messages() }
        })
      }
      // Sin clave de la API no hay forma de leer acá la respuesta: queda en el Bot.
      if (!settings.key) return sendToBot(texto, settings).then(() => ({ enviado: true }))
      // Las respuestas atrasadas se guardan antes, así no parecen de esta pregunta.
      const late = collectReplies({ key: settings.key, chat, seen }).catch(() => {})
      return Promise.all([sendToBot(texto, settings), late]).then(() => {
        chat.add([question])
        return { charla: chat.messages() }
      })
    },

    /** ¿Contestó el Bot? La charla va solo si cambió. */
    novedades() {
      const { settings, chat } = open()
      if (!settings.bot) return {} // cambió de modo con la app abierta en el reloj
      return collectReplies({ key: settings.key, chat, seen }).then((found) =>
        found ? { charla: chat.messages() } : {},
      )
    },

    nueva() {
      open().chat.clear()
      return {}
    },

    // Cargar la clave desde el reloj, por si el teléfono no muestra los ajustes.
    clave({ clave }) {
      storage.setItem('apiKey', cleanKey(clave))
      return actions.probarClave()
    },

    probarClave() {
      const { key, model } = readSettings(storage)
      return ask('Contestá solamente: listo', { key, model }).then(() => ({ aviso: 'La clave funciona.' }))
    },

    probarBot() {
      return actions
        .preguntar({ texto: 'Esto es una prueba. Contestá solamente: listo.' })
        .then(() => ({ aviso: 'Tu Bot recibió la prueba. Fijate que te conteste en su chat.' }))
    },
  }

  function run(request) {
    const audio = toBytes(request)
    if (audio) {
      const settings = readSettings(storage)
      return transcribe(audio, settings).then((texto) => ({ texto }))
    }
    const action = actions[request && request.method]
    if (!action) throw new Error('pedido desconocido')
    return action(request.params || {})
  }

  /** Nunca falla: si algo sale mal, devuelve el aviso ya escrito para mostrar. */
  return function handle(request) {
    return Promise.resolve()
      .then(() => run(request))
      .then(
        (result) => Object.assign({ ok: true }, result),
        (error) => {
          const code = (error && error.code) || 'inesperado'
          const detail = (error && error.code ? error.detail : error && error.message) || ''
          return { ok: false, codigo: String(code), aviso: messageFor(code, detail) }
        },
      )
  }
}
