import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import './registrar.mjs'
import { CLAVE, comoReloj, decodificar, fetchDelTelefono, grokDeMentira, hayFfmpeg, memoria, paquetesOpus } from './ayuda.mjs'

const { createHandler } = await import('../app-side/handler.js')
const { plainText, describeDate } = await import('../app-side/text.js')
const { trimHistory } = await import('../app-side/store.js')

let grok
let responder
// Estas pruebas son de "Grok sin Bot"; las del Bot están en bot.test.mjs.
const ajustes = (otros = {}) => memoria({ talkTo: 'grok', apiKey: CLAVE, ...otros })
globalThis.fetchOriginal = globalThis.fetch
before(async () => {
  grok = await grokDeMentira({ responder: (datos) => responder(datos) })
})
after(() => grok.cerrar())
beforeEach(() => {
  grok.vaciar()
  responder = () => [200, 'Son las diez.']
  globalThis.fetch = fetchDelTelefono(grok.base)
})

test('sin clave, avisa cómo cargarla y no llama a Grok', async () => {
  const handle = createHandler(ajustes({ apiKey: '' }))
  const { bot, listo, voz } = await handle({ method: 'estado' })
  assert.deepEqual({ bot, listo, voz }, { bot: false, listo: false, voz: false })
  for (const pedido of [{ method: 'preguntar', params: { texto: 'hola' } }, comoReloj([Buffer.alloc(40, 72)])]) {
    const r = await handle(pedido)
    assert.equal(r.ok, false)
    assert.equal(r.codigo, 'sin_clave')
    assert.match(r.aviso, /clave/)
  }
  assert.equal(grok.pedidos.length, 0)
})

test('voz: la grabación del reloj llega a Grok como audio válido', { skip: !hayFfmpeg }, async () => {
  const handle = createHandler(ajustes())
  const grabacion = comoReloj(paquetesOpus())
  assert.deepEqual(await handle(Uint8Array.from(grabacion).buffer), { ok: true, texto: 'Hola, ¿qué hora es?' })
  const { partes } = grok.pedidos[0]
  assert.deepEqual(partes.map((p) => p.nombre), ['model', 'language', 'format', 'file'])
  assert.equal(partes[1].datos.toString(), 'es')
  assert.equal(partes[3].archivo, 'voz.ogg')
  assert.ok(Math.abs(decodificar(partes[3].datos).length / 16000 - 3) < 0.1)
})

test('voz con idioma automático: no manda idioma ni formato', { skip: !hayFfmpeg }, async () => {
  const handle = createHandler(ajustes({ language: 'auto' }))
  await handle(Uint8Array.from(comoReloj(paquetesOpus())))
  assert.deepEqual(grok.pedidos[0].partes.map((p) => p.nombre), ['model', 'file'])
})

test('pregunta: manda ajustes, recuerda la charla y la borra al empezar otra', async () => {
  const storage = ajustes({ apiKey: ` "${CLAVE}"\n`, about: 'Vivo en Rosario' })
  const handle = createHandler(storage)
  assert.deepEqual(await handle({ method: 'preguntar', params: { texto: '¿Qué hora es?' } }), {
    ok: true,
    charla: [
      { role: 'user', content: '¿Qué hora es?' },
      { role: 'assistant', content: 'Son las diez.' },
    ],
  })
  responder = () => [200, 'Las once.']
  await handle({ method: 'preguntar', params: { texto: '¿Y en una hora?' } })

  const [primero, segundo] = grok.pedidos.map((p) => p.datos)
  assert.equal(primero.model, 'grok-4.7')
  assert.equal(primero.store, false)
  assert.deepEqual(primero.reasoning, { effort: 'low' })
  assert.deepEqual(primero.tools, [{ type: 'web_search' }])
  assert.match(primero.input[0].content, /Vivo en Rosario/)
  assert.deepEqual(segundo.input.slice(1), [
    { role: 'user', content: '¿Qué hora es?' },
    { role: 'assistant', content: 'Son las diez.' },
    { role: 'user', content: '¿Y en una hora?' },
  ])
  assert.equal((await handle({ method: 'estado' })).charla.length, 4)

  await handle({ method: 'nueva' })
  assert.deepEqual((await handle({ method: 'estado' })).charla, [])
})

test('al reabrir enseguida vuelve a la charla; más tarde, al inicio', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  const handle = createHandler(ajustes())
  const reciente = async () => (await handle({ method: 'estado' })).reciente
  assert.equal(await reciente(), false)
  await handle({ method: 'preguntar', params: { texto: 'hola' } })
  assert.equal(await reciente(), true)
  t.mock.timers.tick(4 * 60 * 1000)
  assert.equal(await reciente(), false)
  await handle({ method: 'preguntar', params: { texto: 'hola' } })
  await handle({ method: 'nueva' })
  assert.equal(await reciente(), false)
})

test('ajustes: otro modelo y sin búsqueda en internet', async () => {
  const handle = createHandler(ajustes({ model: 'grok-4.3', search: 'false' }))
  await handle({ method: 'preguntar', params: { texto: 'hola' } })
  assert.equal(grok.pedidos[0].datos.model, 'grok-4.3')
  assert.equal(grok.pedidos[0].datos.tools, undefined)
})

test('funciona aunque el teléfono entregue la respuesta como texto', async () => {
  globalThis.fetch = fetchDelTelefono(grok.base, { cuerpoComoTexto: true })
  const handle = createHandler(ajustes())
  assert.equal((await handle({ method: 'preguntar', params: { texto: 'hola' } })).charla[1].content, 'Son las diez.')
})

test('clave cargada desde el reloj: la guarda y la prueba', async () => {
  const storage = memoria()
  const handle = createHandler(storage)
  assert.deepEqual(await handle({ method: 'clave', params: { clave: ` ${CLAVE} ` } }), { ok: true, aviso: 'La clave funciona.' })
  assert.equal(storage.datos.apiKey, CLAVE)
  assert.equal(storage.datos.history, undefined)
  assert.equal((await handle({ method: 'clave', params: { clave: 'xai-mal' } })).codigo, 'clave_invalida')
})

test('cada problema de Grok tiene su aviso, y no se guarda en la charla', async () => {
  const casos = [
    [403, { error: "Your newly created team doesn't have any credits yet." }, 'sin_credito'],
    [429, { error: 'Your team has used all available credits or reached its monthly spending limit.' }, 'sin_credito'],
    [429, { error: 'Too many requests' }, 'limite'],
    [401, { error: 'Unauthorized' }, 'clave_invalida'],
    [403, { error: 'Forbidden' }, 'sin_permiso'],
    [404, { error: 'The model does not exist' }, 'modelo'],
    [503, { error: 'unavailable' }, 'grok_caido'],
    [422, { error: { message: 'campo inválido' } }, 'pedido'],
    [200, { status: 'completed', output: [] }, 'sin_respuesta'],
  ]
  for (const [estado, cuerpo, esperado] of casos) {
    const storage = ajustes()
    responder = () => [estado, cuerpo]
    const r = await createHandler(storage)({ method: 'preguntar', params: { texto: 'hola' } })
    assert.equal(r.codigo, esperado, JSON.stringify(cuerpo))
    assert.ok(r.aviso.length > 10)
    assert.equal(storage.datos.history, undefined)
  }
})

test('sin internet y demoras', async () => {
  const handle = createHandler(ajustes())
  globalThis.fetch = async () => { throw new Error('network error') }
  assert.equal((await handle({ method: 'preguntar', params: { texto: 'x' } })).codigo, 'sin_internet')
  globalThis.fetch = async () => { throw new Error('timeout error') }
  assert.equal((await handle({ method: 'preguntar', params: { texto: 'x' } })).codigo, 'demora')
})

test('si el teléfono nunca contesta, corta la espera', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  globalThis.fetch = () => new Promise(() => {})
  const espera = createHandler(ajustes())({ method: 'preguntar', params: { texto: 'x' } })
  await Promise.resolve().then(() => {}).then(() => {})
  t.mock.timers.tick(90000)
  assert.equal((await espera).codigo, 'demora')
})

test('la clave nunca aparece en lo que recibe el reloj', async () => {
  for (const estado of [200, 400, 401, 403, 500]) {
    responder = () => [estado, { error: 'algo', output: [] }]
    const handle = createHandler(ajustes())
    for (const method of ['estado', 'preguntar', 'probarClave', 'nueva']) {
      assert.ok(!JSON.stringify(await handle({ method, params: { texto: 'x' } })).includes(CLAVE))
    }
  }
})

test('respuesta cortada por largo: lo marca con puntos suspensivos', async () => {
  responder = () => [200, {
    status: 'incomplete',
    output: [{ type: 'message', content: [{ type: 'output_text', text: 'Había una vez' }] }],
  }]
  const r = await createHandler(ajustes())({ method: 'preguntar', params: { texto: 'x' } })
  assert.equal(r.charla[1].content, 'Había una vez…')
})

test('texto simple para el reloj', () => {
  assert.equal(
    plainText('## Clima\n\n**Hoy** hace *mucho* calor.[[1]](https://x.ai/a)[[2]](https://x.ai/b)\n- Máxima: `38`\n* Mínima: 24\n\n\n\nMás en [el sitio](https://smn.gob.ar). 😀'),
    'Clima\n\nHoy hace mucho calor.\n• Máxima: 38\n• Mínima: 24\n\nMás en el sitio.',
  )
  assert.equal(plainText('2*3*4 = 24 y 5 * 6 = 30'), '2*3*4 = 24 y 5 * 6 = 30')
  assert.equal(plainText('snake_case __fuerte__'), 'snake_case fuerte')
  assert.equal(plainText('```js\nhola\n```'), 'hola')
})

test('fecha escrita en español', () => {
  assert.match(describeDate(new Date(2026, 11, 30, 9, 5)), /^miércoles 30 de diciembre de 2026, 09:05 \(UTC[+-]\d+(:\d\d)?\)$/)
})

test('la charla guardada tiene límite y siempre arranca con una pregunta', () => {
  const larga = []
  for (let i = 0; i < 20; i++) larga.push({ role: 'user', content: `p${i}` }, { role: 'assistant', content: `r${i}` })
  const corta = trimHistory(larga)
  assert.equal(corta.length, 12)
  assert.equal(corta[0].content, 'p14')
  assert.equal(corta[11].content, 'r19')
  const enorme = [{ role: 'user', content: 'x' }, { role: 'assistant', content: 'y'.repeat(9000) }]
  assert.equal(trimHistory(enorme).length, 2)
  // Si el Bot escribe solo, sin preguntas a la vista, quedan los últimos mensajes.
  const solo = trimHistory([larga[0], ...larga.filter((m) => m.role === 'assistant')])
  assert.equal(solo.length, 12)
  assert.equal(solo[11].content, 'r19')
  // Y si entra todo, no se pierde lo que el Bot escribió antes de la pregunta.
  assert.equal(trimHistory([larga[1], larga[2]]).length, 2)
})
