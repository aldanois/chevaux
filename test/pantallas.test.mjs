// Recorridos por las pantallas del reloj, con toques simulados y un teléfono de mentira.
import assert from 'node:assert/strict'
import test from 'node:test'
import './registrar.mjs'
import { reloj } from './zos.mjs'

const yo = (content) => ({ role: 'user', content })
const bot = (content) => ({ role: 'assistant', content })
const ESTADO = { bot: true, listo: true, voz: true, frases: ['¿Qué tengo hoy?'], charla: [], reciente: false }

const textos = () => reloj.dibujado.map((w) => w.opciones.text).filter(Boolean)
const imagenes = () => reloj.dibujado.map((w) => w.opciones.normal_src).filter(Boolean)
const vibraciones = () => reloj.llamadas.filter(([nombre]) => nombre === 'vibrar').map(([, modo]) => modo)
const hay = (texto) => assert.ok(textos().includes(texto), `falta "${texto}" en ${JSON.stringify(textos())}`)
const noHay = (texto) => assert.ok(!textos().includes(texto), `sobra "${texto}"`)
const DEMORA = 'Todavía no llegó la respuesta. Fijate también en el chat de tu Bot.'

let vez = 0
/** Abre la app de cero. `telefono` = { pedido: respuesta o función }. */
async function abrir(t, telefono) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: new Date('2026-12-30') })
  Object.assign(reloj, { llamadas: [], dibujado: [], conectado: true })
  const pedidos = []
  const avanzar = async (ms) => {
    for (let pasado = 0; pasado < ms; pasado += 50) {
      t.mock.timers.tick(50)
      await new Promise((listo) => setImmediate(listo))
    }
  }
  vez += 1
  await import(`../page/index.js?vez=${vez}`)
  reloj.pagina.request = async (pedido) => {
    const nombre = pedido instanceof ArrayBuffer ? 'voz' : pedido.method
    pedidos.push(nombre)
    const respuesta = telefono[nombre]
    return typeof respuesta === 'function' ? respuesta(pedido.params) : { ok: true, ...respuesta }
  }
  reloj.pagina.build()
  await avanzar(100)
  return {
    telefono,
    pedidos,
    avanzar,
    async tocar(que) {
      // La última: el texto de un botón ancho va aparte y encima.
      const boton = reloj.dibujado.filter((w) => w.opciones.click_func)
        .find((w) => w.opciones.text === que || w.opciones.normal_src === `${que}.png`)
      assert.ok(boton, `no hay "${que}" en ${JSON.stringify([textos(), imagenes()])}`)
      boton.opciones.click_func(boton)
      await avanzar(300)
    },
  }
}

test('hablarle al Bot: espera a la vista y muestra la respuesta cuando llega', async (t) => {
  const charla = [yo('¿Llueve?')]
  const app = await abrir(t, {
    estado: ESTADO, voz: { texto: '¿Llueve?' }, preguntar: { charla }, novedades: {},
  })
  hay('Grok Bot')
  assert.deepEqual(imagenes(), ['mic.png'])
  await app.tocar('mic')
  hay('Te escucho')
  await app.tocar('stop')
  await app.avanzar(300)
  hay('¿Llueve?')
  hay('Tu Bot está trabajando')

  await app.avanzar(4100)
  hay('Tu Bot está trabajando')
  app.telefono.novedades = { charla: [...charla, bot('No.')] }
  reloj.llamadas = []
  await app.avanzar(4100)
  hay('No.')
  noHay('Tu Bot está trabajando')
  assert.deepEqual(vibraciones(), ['aviso'])
})

test('sin clave: se escribe, y avisa que la respuesta va al teléfono', async (t) => {
  const app = await abrir(t, { estado: { ...ESTADO, voz: false }, preguntar: { enviado: true } })
  assert.deepEqual(imagenes(), ['keyboard.png'])
  await app.tocar('Hablar')
  hay('Falta un paso')
  hay('Escribirla acá')
  await app.tocar('Volver')
  await app.tocar('Frases')
  reloj.dibujado.find((w) => w.tipo === 'BUTTON').opciones.click_func()
  await app.avanzar(200)
  hay('Enviado')
  await app.tocar('Listo')
  hay('Grok Bot')
  assert.ok(!app.pedidos.includes('novedades'))
})

test('el inicio se dibuja como la última vez, sin esperar al teléfono', async (t) => {
  reloj.archivos['inicio.json'] = JSON.stringify({ bot: false, voz: true, frases: ['una'] })
  const app = await abrir(t, { estado: () => new Promise(() => {}) })
  hay('Grok')
  await app.tocar('Frases')
  hay('una')
  reloj.archivos['inicio.json'] = '{roto'
})

test('sin conectar el Bot: explica el paso y al reintentar entra', async (t) => {
  const app = await abrir(t, { estado: { ...ESTADO, listo: false }, novedades: {} })
  hay('Falta un paso')
  noHay('Escribirla acá')
  app.telefono.estado = ESTADO
  await app.tocar('Probar de nuevo')
  hay('Tocá y hablá')
})

test('si no puede leer la respuesta dice por qué, y sigue probando', async (t) => {
  const app = await abrir(t, {
    estado: { ...ESTADO, charla: [yo('hola')], reciente: true },
    novedades: async () => ({ ok: false, codigo: 'sin_internet', aviso: 'Sin internet.' }),
  })
  await app.avanzar(100)
  hay('Sin internet.')
  app.telefono.novedades = {}
  await app.avanzar(4100)
  hay(DEMORA)
  app.telefono.novedades = { charla: [yo('hola'), bot('¡Hola!')] }
  await app.avanzar(4100)
  hay('¡Hola!')
})

test('si el Bot tarda, sugiere mirar su chat y sigue esperando', async (t) => {
  const app = await abrir(t, { estado: ESTADO, preguntar: { charla: [yo('hola')] }, novedades: {} })
  await app.tocar('Frases')
  reloj.dibujado.find((w) => w.tipo === 'BUTTON').opciones.click_func()
  await app.avanzar(55000)
  hay('Tu Bot está trabajando')
  await app.avanzar(10000)
  hay(DEMORA)
  noHay('Tu Bot está trabajando')
  // El aviso se dibuja una sola vez: redibujar cada tanto movería lo que se está leyendo.
  const antes = reloj.dibujado[0]
  await app.avanzar(30000)
  assert.equal(reloj.dibujado[0], antes)
  app.telefono.novedades = { charla: [yo('hola'), bot('¡Hola!')] }
  await app.avanzar(4100)
  hay('¡Hola!')
})

test('la respuesta que llega en otra pantalla no interrumpe, y después está', async (t) => {
  const app = await abrir(t, { estado: ESTADO, preguntar: { charla: [yo('hola')] }, novedades: {} })
  await app.tocar('Frases')
  reloj.dibujado.find((w) => w.tipo === 'BUTTON').opciones.click_func()
  await app.avanzar(200)
  let contestar
  app.telefono.novedades = () => new Promise((listo) => { contestar = listo })
  await app.avanzar(4100)
  await app.tocar('Teclado')
  hay('Tu mensaje')
  contestar({ ok: true, charla: [yo('hola'), bot('¡Hola!')] })
  await app.avanzar(200)
  hay('Tu mensaje')
  app.telefono.novedades = {}
  assert.equal(reloj.deslizar('derecha'), true)
  await app.tocar('Ver charla')
  hay('¡Hola!')
})

test('al abrir, trae lo que el Bot contestó mientras tanto', async (t) => {
  const app = await abrir(t, {
    estado: { ...ESTADO, charla: [yo('hola')] },
    novedades: { charla: [yo('hola'), bot('Listo, reservado.')] },
  })
  await app.avanzar(200)
  hay('Listo, reservado.')
})

test('si el teléfono estaba dormido al abrir, insiste una sola vez', async (t) => {
  const fallar = async () => { throw new Error('shake timeout') }
  const app = await abrir(t, { estado: fallar, novedades: {} })
  await app.avanzar(30000)
  assert.deepEqual(app.pedidos, ['estado', 'estado'])
  hay('Tocá y hablá')
  t.mock.timers.reset()

  let vez = 0
  const estado = () => (vez++ ? { ok: true, ...ESTADO, charla: [bot('Acá estoy.')], reciente: true } : fallar())
  const otra = await abrir(t, { estado, novedades: {} })
  await otra.avanzar(200)
  hay('Acá estoy.')
})

test('volver mientras se manda: el mensaje igual queda en la charla', async (t) => {
  let aceptar
  const app = await abrir(t, {
    estado: ESTADO, novedades: {}, preguntar: () => new Promise((listo) => { aceptar = listo }),
  })
  await app.tocar('Frases')
  reloj.dibujado.find((w) => w.tipo === 'BUTTON').opciones.click_func()
  await app.avanzar(200)
  hay('Avisándole a tu Bot')
  await app.tocar('Volver')
  noHay('Ver charla')
  aceptar({ ok: true, charla: [yo('hola')] })
  await app.avanzar(200)
  await app.tocar('Ver charla')
  hay('Tu Bot está trabajando')
})

test('Grok sin Bot: contesta en el momento y no busca novedades', async (t) => {
  const app = await abrir(t, {
    estado: { ...ESTADO, bot: false }, voz: { texto: '¿2+2?' }, preguntar: { charla: [yo('¿2+2?'), bot('4')] },
  })
  hay('Grok')
  noHay('Grok Bot')
  reloj.apretar('atajo', 'click')
  await app.avanzar(100)
  hay('Te escucho')
  reloj.apretar('atajo', 'click')
  await app.avanzar(500)
  hay('4')
  hay('Charla nueva')
  await app.avanzar(20000)
  assert.deepEqual(app.pedidos, ['estado', 'voz', 'preguntar'])
})

test('clave mal: se puede escribir en el reloj', async (t) => {
  const app = await abrir(t, {
    estado: { ...ESTADO, bot: false, voz: true },
    voz: async () => ({ ok: false, codigo: 'clave_invalida', aviso: 'Clave mal.' }),
    clave: { aviso: 'La clave funciona.' },
  })
  await app.tocar('mic')
  await app.tocar('stop')
  await app.avanzar(300)
  hay('Uy')
  await app.tocar('Escribirla acá')
  await app.tocar('Guardar y probar')
  hay('Tocá y hablá')
  assert.deepEqual(app.pedidos, ['estado', 'voz', 'clave', 'estado'])
})

test('al cerrar la app, lo que contesta tarde el teléfono ya no se dibuja', async (t) => {
  const pendientes = []
  const cortar = () => new Promise((_, fallar) => pendientes.push(() => fallar(new Error('cerrado'))))
  for (const pedido of ['novedades', 'preguntar', 'estado']) {
    const app = await abrir(t, {
      estado: { ...ESTADO, charla: [yo('hola')], reciente: true }, novedades: {}, preguntar: {}, [pedido]: cortar,
    })
    if (pedido === 'preguntar') {
      await app.tocar('Frases')
      reloj.dibujado.find((w) => w.tipo === 'BUTTON').opciones.click_func()
    }
    await app.avanzar(200)
    reloj.pagina.onDestroy()
    reloj.dibujado = []
    pendientes.splice(0).forEach((fallar) => fallar())
    await app.avanzar(5000)
    assert.deepEqual(reloj.dibujado, [], pedido)
    t.mock.timers.reset()
  }
})
