// Reloj de mentira: reemplaza a los módulos del reloj y anota lo que la app le pide.
export const reloj = {
  llamadas: [],
  dibujado: [], // lo que se ve ahora en la pantalla
  archivos: {},
  conectado: true,
  pagina: null,
  apretar: null, // simula los botones de costado
  deslizar: null,
}

const anotar = (nombre) => (datos) => {
  reloj.llamadas.push([nombre, datos])
}

// @zos/ui
export const align = {}
export const text_style = {}
export const prop = { TEXT: 'text', ALPHA: 'alpha', END_ANGLE: 'end_angle' }
export const widget = { TEXT: 'TEXT', BUTTON: 'BUTTON', ARC: 'ARC', CIRCLE: 'CIRCLE', FILL_RECT: 'FILL_RECT' }
export const createWidget = (tipo, opciones) => {
  const item = {
    tipo,
    opciones: { ...opciones },
    setEnable() {},
    setProperty(nombre, valor) {
      item.opciones[nombre] = valor
    },
  }
  reloj.dibujado.push(item)
  return item
}
export const deleteWidget = (item) => {
  reloj.llamadas.push(['deleteWidget', item])
  reloj.dibujado = reloj.dibujado.filter((otro) => otro !== item)
}
export const getTextLayout = () => ({ height: 40 })

// @zos/page
export const scrollTo = anotar('scrollTo')
export const setScrollLock = anotar('setScrollLock')

// @zos/ble
export const connectStatus = () => reloj.conectado

// @zos/display
export const pauseDropWristScreenOff = anotar('pauseDropWristScreenOff')
export const resetDropWristScreenOff = anotar('resetDropWristScreenOff')
export const setPageBrightTime = anotar('setPageBrightTime')
export const setWakeUpRelaunch = anotar('setWakeUpRelaunch')

// @zos/interaction
export const GESTURE_RIGHT = 'derecha'
export const KEY_DOWN = 'abajo'
export const KEY_SELECT = 'corona'
export const KEY_SHORTCUT = 'atajo'
export const KEY_EVENT_CLICK = 'click'
export const onGesture = ({ callback }) => {
  reloj.deslizar = callback
}
export const onKey = ({ callback }) => {
  reloj.apretar = callback
}

// @zos/sensor
export const VIBRATOR_SCENE_NOTIFICATION = 'aviso'
export const VIBRATOR_SCENE_SHORT_MIDDLE = 'corta'
export class Vibrator {
  start({ mode }) {
    reloj.llamadas.push(['vibrar', mode])
  }

  stop() {}
}

// @zos/fs
export const readFileSync = ({ path }) => reloj.archivos[path]
export const writeFileSync = ({ path, data }) => {
  reloj.archivos[path] = data
}
export const rmSync = ({ path }) => {
  delete reloj.archivos[path]
}

// @zos/media
export const codec = { OPUS: 'opus' }
export const id = { RECORDER: 'grabador' }
export const create = () => {
  const avisar = {}
  return {
    event: { START: 'START', STOP: 'STOP' },
    addEventListener: (evento, fn) => {
      avisar[evento] = fn
    },
    setFormat() {},
    start() {
      reloj.archivos['voz.opus'] = new ArrayBuffer(64)
      avisar.START(true)
    },
    stop: () => avisar.STOP(),
  }
}

// @zeppos/zml/base-page
export const BasePage = (opciones) => opciones
globalThis.Page = (opciones) => {
  reloj.pagina = opciones
}
