import assert from 'node:assert/strict'
import test from 'node:test'
import './registrar.mjs'
import { reloj } from './zos.mjs'

const { clear, label } = await import('../page/screen.js')
const { askPhone } = await import('../page/phone.js')

const dejarCorrer = () => new Promise((listo) => setImmediate(listo))

// Si no se traba, la inercia del desliz deja corrida la pantalla siguiente.
test('al cambiar de pantalla traba el desliz antes de volver arriba', () => {
  label({ y: 0, h: 10, size: 10, text: 'hola' })
  reloj.llamadas = []
  clear(false)
  assert.deepEqual(reloj.llamadas.map(([nombre]) => nombre), ['deleteWidget', 'setScrollLock', 'scrollTo'])
  assert.deepEqual(reloj.llamadas.slice(1), [['setScrollLock', { lock: true }], ['scrollTo', { y: 0 }]])

  reloj.llamadas = []
  clear(true)
  assert.deepEqual(reloj.llamadas, [
    ['setScrollLock', { lock: true }],
    ['scrollTo', { y: 0 }],
    ['setScrollLock', { lock: false }],
  ])
})

// Mientras la app se abre el reloj frena los temporizadores: lo que se dibuje antes se pierde.
test('la respuesta del teléfono se entrega con un temporizador', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let entregada = null
  askPhone({ request: async () => ({ ok: true, texto: 'listo' }) }, {}, 1000).then((r) => {
    entregada = r
  })
  await dejarCorrer()
  assert.equal(entregada, null)
  t.mock.timers.tick(1)
  await dejarCorrer()
  assert.deepEqual(entregada, { ok: true, texto: 'listo' })
})

test('teléfono desconectado, con error o mudo: siempre hay aviso', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const pedir = async (request, espera) => {
    const respuesta = askPhone({ request }, {}, 1000)
    await dejarCorrer()
    t.mock.timers.tick(espera)
    return respuesta
  }

  const falla = await pedir(async () => { throw new Error('shake timeout') }, 1)
  assert.equal(falla.codigo, 'telefono_mudo')
  assert.match(falla.aviso, /Abrí la app Zepp/)

  const mudo = await pedir(() => new Promise(() => {}), 1000)
  assert.equal(mudo.codigo, 'telefono_mudo')

  reloj.conectado = false
  const desconectado = await pedir(() => assert.fail('no tiene que llamar'), 0)
  assert.equal(desconectado.codigo, 'sin_telefono')
  reloj.conectado = true
})
