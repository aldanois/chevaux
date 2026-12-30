import { prop, widget } from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { scrollTo } from '@zos/page'
import {
  pauseDropWristScreenOff,
  resetDropWristScreenOff,
  setPageBrightTime,
  setWakeUpRelaunch,
} from '@zos/display'
import {
  GESTURE_RIGHT,
  KEY_DOWN,
  KEY_EVENT_CLICK,
  KEY_SELECT,
  KEY_SHORTCUT,
  onGesture,
  onKey,
} from '@zos/interaction'
import { Vibrator, VIBRATOR_SCENE_NOTIFICATION, VIBRATOR_SCENE_SHORT_MIDDLE } from '@zos/sensor'
import { PHRASES, WATCH_TIMEOUT } from '../shared/config'
import { messageFor } from '../shared/messages'
import { showKeyboard } from './keyboard'
import { recall, remember } from './memory'
import { askPhone } from './phone'
import { cancelRecording, startRecording, stopRecording } from './recorder'
import { CENTER, COLOR, SIZE, add, clear, image, label, paragraph, pill, wideButton } from './screen'

const MAX_SECONDS = 30
const PATIENCE = 60000 // pasado este tiempo, sugiere mirar también el chat del Bot
const TALK_KEYS = [KEY_SHORTCUT, KEY_DOWN, KEY_SELECT]
const NEEDS_KEY = ['sin_clave', 'clave_invalida', 'voz_sin_clave']
const NOT_READY = ['sin_bot', 'sin_clave', 'voz_sin_clave']

let page
let view = ''
let task = 0 // cambia al pasar de pantalla: lo que llegue tarde se descarta
let timers = []
let chat = [] // [{ role, content }] igual que en el teléfono
let checking = false
let askedAt = 0
let notice = '' // lo que se lee en la charla mientras se espera al Bot
// bot: ¿habla con el Grok Bot o con Grok a secas?  voz: ¿hay clave para hablar?
let setup = Object.assign({ bot: true, voz: true, frases: PHRASES.bot }, recall())

const vibrator = new Vibrator()
const vibrate = (mode) => vibrator.start({ mode })

function every(ms, fn) {
  timers.push(setInterval(fn, ms))
}

/** Deja la pantalla actual: frena sus temporizadores y descarta lo que llegue tarde. */
function leave(next) {
  if (view === 'recording' && next !== 'sending') cancelRecording()
  view = next
  task += 1
  timers.forEach((timer) => clearInterval(timer))
  timers = []
}

function open(name, { bright = 20000, canScroll = false } = {}) {
  leave(name)
  clear(canScroll)
  setPageBrightTime({ brightTime: bright })
  return task
}

// ---------------------------------------------------------------- Inicio

function showHome() {
  open('home')
  label({ y: 40, h: 52, size: 40, text: setup.bot ? 'Grok Bot' : 'Grok' })
  label({ y: 92, h: 36, size: 26, color: COLOR.gray, text: setup.voz ? 'Tocá y hablá' : 'Tocá y escribí' })
  image({ x: CENTER - 80, y: 140, size: 160, name: setup.voz ? 'mic' : 'keyboard', onTap: start })
  pill({ x: 70, y: 318, w: 158, h: 62, text: 'Frases', onTap: showPhrases })
  if (setup.voz) pill({ x: 238, y: 318, w: 158, h: 62, text: 'Teclado', onTap: typeQuestion })
  else pill({ x: 238, y: 318, w: 158, h: 62, text: 'Hablar', onTap: explainVoice })
  if (chat.length) pill({ x: 143, y: 390, w: 180, h: 50, size: 25, text: 'Ver charla', onTap: openChat })
}

function start() {
  if (setup.voz) talk()
  else typeQuestion()
}

function explainVoice() {
  showProblem(messageFor('voz_sin_clave'), null, 'voz_sin_clave')
}

function showPhrases() {
  open('phrases', { bright: 60000, canScroll: true })
  label({ y: 44, h: 48, size: 34, text: 'Frases' })
  let y = 108
  setup.frases.forEach((phrase) => {
    y = wideButton({ y, text: phrase, onTap: () => ask(phrase) }) + 12
  })
  y = paragraph({
    x: 83, y: y + 14, w: 300, size: 24, color: COLOR.gray, center: true,
    text: 'Podés cambiarlas en el teléfono, en los ajustes de Grok Bot.',
  })
  add(widget.FILL_RECT, { x: 0, y: y + 70, w: 1, h: 1, color: 0 })
}

function typeQuestion() {
  open('keyboard', { bright: 120000 })
  showKeyboard({ title: setup.bot ? 'Tu mensaje' : 'Tu pregunta', doneText: 'Enviar', onDone: ask })
}

// ---------------------------------------------------------------- Hablar

function talk() {
  const current = open('recording', { bright: 60000 })
  let seconds = 0

  const ring = add(widget.ARC, {
    x: 4, y: 4, w: SIZE - 8, h: SIZE - 8,
    start_angle: -90, end_angle: -89, line_width: 8, color: COLOR.red,
  })
  label({ y: 48, h: 44, size: 32, text: 'Te escucho' })
  const clock = label({ y: 92, h: 40, size: 28, color: COLOR.gray, text: '0:00' })
  image({ x: CENTER - 80, y: 148, size: 160, name: 'stop', onTap: send })
  label({ y: 316, h: 36, size: 26, text: 'Tocá para enviar' })
  pill({ x: 143, y: 366, w: 180, h: 56, size: 26, text: 'Cancelar', onTap: showHome })

  vibrate(VIBRATOR_SCENE_SHORT_MIDDLE)
  try {
    startRecording((ok) => {
      if (!ok && current === task) showProblem(messageFor('microfono'), talk)
    })
  } catch (error) {
    showProblem(messageFor('microfono', error && error.message), talk)
    return
  }
  every(1000, () => {
    seconds += 1
    clock.setProperty(prop.TEXT, `0:${seconds < 10 ? '0' : ''}${seconds}`)
    ring.setProperty(prop.END_ANGLE, -90 + Math.round((360 * seconds) / MAX_SECONDS))
    if (seconds >= MAX_SECONDS) send()
  })
}

function send() {
  if (view !== 'recording') return
  const recorded = stopRecording()
  const current = showWaiting('Pasando tu voz a texto')
  vibrate(VIBRATOR_SCENE_SHORT_MIDDLE)
  recorded
    .then((audio) => {
      if (!audio) return { ok: false, aviso: messageFor('audio_vacio') }
      return askPhone(page, audio, WATCH_TIMEOUT.transcribe)
    })
    .then((result) => {
      if (current !== task) return
      if (result.ok) ask(result.texto)
      else showProblem(result.aviso, talk, result.codigo)
    })
}

// ---------------------------------------------------------------- Preguntar

/** Tres puntos que se van encendiendo. */
function drawDots(y) {
  const dots = [-1, 0, 1].map((i) =>
    add(widget.CIRCLE, { center_x: CENTER + i * 44, center_y: y, radius: 12, color: COLOR.white, alpha: 70 }),
  )
  let step = 0
  every(350, () => {
    dots.forEach((dot, i) => dot.setProperty(prop.ALPHA, step % 3 === i ? 255 : 70))
    step += 1
  })
}

function showWaiting(status, { question, close = 'Cancelar', later = {} } = {}) {
  const current = open('sending', { bright: 150000 })
  if (question) {
    paragraph({ x: 73, y: 70, w: 320, size: 28, color: COLOR.gray, center: true, text: question, maxHeight: 110 })
  }
  drawDots(222)
  const text = label({ y: 262, h: 44, size: 28, x: 43, w: 380, text: status })
  pill({ x: 143, y: 350, w: 180, h: 56, size: 26, text: close, onTap: showHome })

  let seconds = 0
  every(1000, () => {
    seconds += 1
    if (later[seconds]) text.setProperty(prop.TEXT, later[seconds])
  })
  return current
}

function ask(question) {
  askedAt = Date.now()
  const current = setup.bot
    ? showWaiting('Avisándole a tu Bot', { question, close: 'Volver' })
    : showWaiting('Grok está pensando', { question, later: { 12: 'Sigue pensando', 30: 'Ya casi, está buscando' } })
  askPhone(page, { method: 'preguntar', params: { texto: question } }, WATCH_TIMEOUT.ask).then((result) => {
    if (result.charla) chat = result.charla
    if (current !== task) {
      // Ya se pasó a otra pantalla: igual queda en la charla.
      if (view === 'chat') showChat()
      if (view === 'home') showHome()
      return
    }
    if (!result.ok) {
      showProblem(result.aviso, () => ask(question), result.codigo)
      return
    }
    vibrate(setup.bot ? VIBRATOR_SCENE_SHORT_MIDDLE : VIBRATOR_SCENE_NOTIFICATION)
    if (result.enviado) showSent()
    else showChat()
  })
}

/** Sin clave de la API el Bot contesta solamente en el teléfono. */
function showSent() {
  open('sent')
  label({ y: 96, h: 50, size: 38, text: 'Enviado' })
  paragraph({
    x: 58, y: 162, w: 350, size: 28, color: COLOR.gray, center: true,
    text: 'Tu Bot te contesta en su chat, en el teléfono.',
  })
  pill({ x: 143, y: 318, w: 180, h: 60, text: 'Listo', onTap: showHome })
}

function showProblem(text, retry, code) {
  open('problem', { bright: 60000 })
  if (NOT_READY.indexOf(code) < 0) label({ y: 50, h: 44, size: 32, color: COLOR.red, text: 'Uy' })
  else label({ y: 50, h: 44, size: 32, text: 'Falta un paso' })
  paragraph({ x: 58, y: 104, w: 350, size: 28, center: true, text, maxHeight: 200 })
  const needsKey = NEEDS_KEY.indexOf(code) >= 0
  if (needsKey) {
    pill({ x: 83, y: 316, w: 300, h: 58, size: 26, text: 'Escribirla acá', onTap: typeKey })
  } else {
    pill({ x: 83, y: 316, w: 300, h: 58, size: 26, text: 'Probar de nuevo', onTap: retry })
  }
  // Al volver se mira de nuevo, por si la clave ya se cargó en el teléfono.
  pill({ x: 143, y: 384, w: 180, h: 52, size: 26, text: 'Volver', onTap: needsKey ? refresh : showHome })
}

// ---------------------------------------------------------------- Charla

/** ¿Se pueden leer acá las respuestas del Bot? */
const canCheck = () => setup.bot && setup.voz

/** ¿Falta que el Bot conteste lo último? */
const isWaiting = () => canCheck() && chat.length > 0 && chat[chat.length - 1].role === 'user'

const waitingText = () => (Date.now() - askedAt < PATIENCE
  ? 'Tu Bot está trabajando'
  : 'Todavía no llegó la respuesta. Fijate también en el chat de tu Bot.')

function showChat(text = waitingText()) {
  const waiting = isWaiting()
  notice = text
  open('chat', { bright: waiting ? 180000 : 90000, canScroll: true })
  const x = 50
  const w = SIZE - x * 2
  let y = 76
  let lastQuestion = 0
  chat.forEach((message) => {
    if (message.role === 'user') {
      lastQuestion = y
      y = paragraph({ x, y, w, size: 27, color: COLOR.gray, center: true, text: message.content }) + 14
      return
    }
    // Un cuadro por párrafo: los textos muy altos se dibujan peor.
    message.content.split('\n').filter(Boolean).forEach((line) => {
      y = paragraph({ x, y, w, size: 33, text: line }) + 12
    })
    y += 26
  })
  if (waiting) {
    drawDots(y + 30)
    y = paragraph({ x, y: y + 62, w, size: 27, center: true, text: notice }) + 34
  }

  if (setup.voz) {
    image({ x: CENTER - 60, y, size: 120, name: 'mic_small', onTap: talk })
    y += 134
  }
  pill({ x: 70, y, w: 158, h: 62, text: 'Frases', onTap: showPhrases })
  pill({ x: 238, y, w: 158, h: 62, text: 'Teclado', onTap: typeQuestion })
  y += 74
  // El Bot sigue acordándose de todo: ahí solo se limpia la pantalla.
  pill({ x: 113, y, w: 240, h: 60, text: setup.bot ? 'Limpiar' : 'Charla nueva', onTap: newChat })
  y += 60
  add(widget.FILL_RECT, { x: 0, y: y + 70, w: 1, h: 1, color: 0 })

  if (lastQuestion > 76) scrollTo({ y: 64 - lastQuestion })
  if (canCheck()) every(waiting ? 4000 : 15000, checkReplies)
}

function openChat() {
  showChat()
  checkReplies()
}

/** Le pregunta al teléfono si el Bot contestó; si hay algo nuevo, lo muestra. */
function checkReplies() {
  if (checking || !canCheck()) return
  checking = true
  askPhone(page, { method: 'novedades' }, WATCH_TIMEOUT.short).then((result) => {
    checking = false
    if (result.charla) {
      chat = result.charla
      if (view !== 'home' && view !== 'chat') return // no interrumpe si está haciendo otra cosa
      vibrate(VIBRATOR_SCENE_NOTIFICATION)
      showChat()
    } else if (view === 'chat' && isWaiting()) {
      const text = result.aviso || waitingText()
      if (text !== notice) showChat(text)
    }
  })
}

function newChat() {
  chat = []
  askPhone(page, { method: 'nueva' }, WATCH_TIMEOUT.short)
  showHome()
}

// ---------------------------------------------------------------- Teléfono

function typeKey() {
  open('keyboard', { bright: 300000 })
  showKeyboard({
    title: 'Clave', initial: 'xai-', forKey: true, doneText: 'Guardar y probar',
    onDone: (key) => {
      const current = showWaiting('Probando la clave')
      askPhone(page, { method: 'clave', params: { clave: key } }, WATCH_TIMEOUT.ask).then((result) => {
        if (current !== task) return
        if (result.ok) refresh()
        else showProblem(result.aviso, typeKey, result.codigo)
      })
    },
  })
}

/** Pide al teléfono los ajustes y la charla, y avisa si falta conectar algo. */
function refresh(isRetry) {
  showHome()
  const current = task
  askPhone(page, { method: 'estado' }, WATCH_TIMEOUT.status).then((result) => {
    if (!result.ok) {
      // El teléfono puede estar dormido: se insiste una vez. Si sigue sin
      // contestar, ya va a avisar al preguntar.
      if (current === task && !isRetry) refresh(true)
      return
    }
    const { bot, voz, frases } = result
    const changed = bot !== setup.bot || voz !== setup.voz
    setup = { bot, voz, frases }
    remember(setup)
    chat = result.charla
    if (current !== task) return
    if (!result.listo) {
      const code = bot ? 'sin_bot' : 'sin_clave'
      showProblem(messageFor(code), refresh, code)
    } else if (result.reciente) {
      openChat()
    } else {
      if (changed || chat.length) showHome()
      checkReplies()
    }
  })
}

Page(
  BasePage({
    build() {
      page = this
      setWakeUpRelaunch({ relaunch: true })
      pauseDropWristScreenOff({ duration: 0 })
      onGesture({
        callback: (gesture) => {
          if (gesture !== GESTURE_RIGHT || view === 'home') return false
          showHome()
          return true
        },
      })
      onKey({
        callback: (key, action) => {
          if (TALK_KEYS.indexOf(key) < 0) return false
          if (action === KEY_EVENT_CLICK) {
            if (view === 'recording') send()
            else if (view !== 'sending') start()
          }
          return true
        },
      })
      refresh()
    },

    onDestroy() {
      // Los pedidos pendientes fallan recién ahora: sin esto, el aviso se dibujaría
      // encima de lo que se abra después.
      leave('closed')
      resetDropWristScreenOff()
      vibrator.stop()
    },
  }),
)
