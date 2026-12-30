import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { after, before, beforeEach, test } from 'node:test'
import './registrar.mjs'
import { CLAVE, CLAVE_BOT, WEBHOOK, comoReloj, fetchDelTelefono, grokDeMentira, memoria } from './ayuda.mjs'

const { createHandler } = await import('../app-side/handler.js')

const CONECTADO = { botUrl: WEBHOOK, botKey: CLAVE_BOT }
const COMPLETO = { ...CONECTADO, apiKey: CLAVE }
const yo = (content) => ({ role: 'user', content })
const bot = (content) => ({ role: 'assistant', content })
const preguntar = (texto) => ({ method: 'preguntar', params: { texto } })
const novedades = { method: 'novedades' }

let grok
globalThis.fetchOriginal = globalThis.fetch
before(async () => {
  grok = await grokDeMentira()
})
after(() => grok.cerrar())
beforeEach(() => {
  grok.vaciar()
  globalThis.fetch = fetchDelTelefono(grok.base)
})

// El borrado de los archivos leídos queda andando después de contestarle al reloj.
async function hasta(condicion) {
  for (let i = 0; i < 200 && !condicion(); i++) await new Promise((listo) => setTimeout(listo, 5))
  assert.ok(condicion())
}

test('de entrada habla con el Bot, y sin conectar avisa cómo hacerlo', async () => {
  for (const faltante of [{}, { botUrl: WEBHOOK }, { botKey: CLAVE_BOT }, { ...CONECTADO, botUrl: 'api2.cursor.sh/x' }]) {
    const handle = createHandler(memoria({ apiKey: CLAVE, ...faltante }))
    const estado = await handle({ method: 'estado' })
    assert.equal(estado.bot, true)
    assert.equal(estado.listo, false)
    const r = await handle(preguntar('hola'))
    assert.equal(r.codigo, 'sin_bot')
    assert.match(r.aviso, /app Zepp/)
  }
  assert.equal(grok.recibidos.length, 0)
})

test('sin clave de la API: el mensaje le llega al Bot y la respuesta queda en el teléfono', async () => {
  const storage = memoria(CONECTADO)
  const handle = createHandler(storage)
  const { listo, voz, charla } = await handle({ method: 'estado' })
  assert.deepEqual({ listo, voz, charla }, { listo: true, voz: false, charla: [] })
  assert.deepEqual(await handle(preguntar('¿Qué tengo hoy en la agenda?')), { ok: true, enviado: true })
  assert.deepEqual(grok.recibidos, [{ mensaje: '¿Qué tengo hoy en la agenda?' }])
  assert.equal(storage.datos.historyBot, undefined)
  assert.equal((await handle(comoReloj([Buffer.alloc(40, 72)]))).codigo, 'sin_clave')
})

test('con clave: manda el mensaje, espera y trae la respuesta una sola vez', async () => {
  const handle = createHandler(memoria(COMPLETO))
  assert.deepEqual(await handle(preguntar('¿Qué tengo hoy?')), { ok: true, charla: [yo('¿Qué tengo hoy?')] })
  assert.deepEqual(await handle(novedades), { ok: true })

  grok.contestar('**Dentista** a las 16. 😀')
  const charla = [yo('¿Qué tengo hoy?'), bot('Dentista a las 16.')]
  assert.deepEqual(await handle(novedades), { ok: true, charla })
  assert.deepEqual(await handle(novedades), { ok: true })
  assert.deepEqual((await handle({ method: 'estado' })).charla, charla)
  await hasta(() => grok.archivos.length === 0)
})

test('la respuesta puede ser cualquier texto, aunque parezca otra cosa', async () => {
  const handle = createHandler(memoria(COMPLETO))
  for (const texto of ['42', '{"a":1}', 'Ñandú, ¿sí?', 'uno\n\ndos']) {
    grok.contestar(texto)
    assert.equal((await handle(novedades)).charla.at(-1).content, texto)
  }
  grok.contestar('  \n')
  assert.equal((await handle(novedades)).charla.at(-1).content, '(respuesta vacía)')
})

test('una respuesta atrasada queda con su pregunta, no con la siguiente', async () => {
  const handle = createHandler(memoria(COMPLETO))
  await handle(preguntar('primera'))
  grok.contestar('respuesta a la primera')
  assert.deepEqual((await handle(preguntar('segunda'))).charla, [
    yo('primera'), bot('respuesta a la primera'), yo('segunda'),
  ])
})

test('varias respuestas juntas llegan en orden', async () => {
  const handle = createHandler(memoria(COMPLETO))
  await handle(preguntar('hola'))
  ;['uno', 'dos', 'tres'].forEach((texto) => grok.contestar(texto))
  assert.deepEqual((await handle(novedades)).charla.map((m) => m.content), ['hola', 'uno', 'dos', 'tres'])
})

test('nunca repite una respuesta: ni con dos consultas a la vez ni si no la puede borrar', async () => {
  const handle = createHandler(memoria(COMPLETO))
  grok.falla.borrar = [500, { error: 'no' }]
  grok.contestar('única')
  const juntas = await Promise.all([handle(novedades), handle(novedades), handle(preguntar('y ahora?'))])
  assert.ok(juntas.every((r) => r.ok))
  assert.deepEqual(await handle(novedades), { ok: true })
  const { charla } = await handle({ method: 'estado' })
  assert.equal(charla.filter((m) => m.content === 'única').length, 1)
  assert.equal(grok.archivos.length, 1)
})

test('no lee ni borra los otros archivos de la cuenta', async () => {
  const handle = createHandler(memoria(COMPLETO))
  grok.contestar('privado', 'contrato.pdf')
  grok.contestar('privado', 'mi-respuesta-reloj.txt')
  grok.contestar('para el reloj')
  assert.deepEqual((await handle(novedades)).charla, [bot('para el reloj')])
  await hasta(() => grok.archivos.length === 2)
  assert.deepEqual(grok.archivos.map((a) => a.filename), ['contrato.pdf', 'mi-respuesta-reloj.txt'])
  assert.equal(grok.pedidos.filter((p) => p.url.endsWith('/content')).length, 1)
})

test('si falla la lectura de respuestas, el mensaje sale igual y se explica después', async () => {
  const handle = createHandler(memoria({ ...COMPLETO, apiKey: 'xai-mal' }))
  assert.deepEqual((await handle(preguntar('hola'))).charla, [yo('hola')])
  assert.deepEqual(grok.recibidos, [{ mensaje: 'hola' }])
  assert.equal((await handle(novedades)).codigo, 'clave_invalida')
})

test('acepta la clave copiada de cualquiera de las formas que da la app', async () => {
  for (const botKey of [`Bearer ${CLAVE_BOT}`, `Authorization: Bearer ${CLAVE_BOT}`, ` "${CLAVE_BOT}"\n`]) {
    const handle = createHandler(memoria({ botUrl: ` ${WEBHOOK}\n`, botKey }))
    assert.equal((await handle(preguntar('hola'))).ok, true, botKey)
  }
})

test('cada problema del webhook tiene su aviso, y el mensaje no queda en la charla', async () => {
  const casos = [
    [401, { code: 'error', message: 'Invalid API key' }, 'bot_clave'],
    [404, { message: 'Not found' }, 'bot_direccion'],
    [429, { message: 'Automation run rate limit exceeded' }, 'bot_limite'],
    [400, { message: 'Automation run rate limit exceeded' }, 'bot_limite'],
    [409, { message: 'Automation is paused' }, 'bot_no_arranco'],
    [502, 'Bad gateway', 'grok_caido'],
  ]
  for (const [estado, cuerpo, esperado] of casos) {
    grok.falla.webhook = [estado, cuerpo]
    const storage = memoria(COMPLETO)
    const r = await createHandler(storage)(preguntar('hola'))
    assert.equal(r.codigo, esperado, JSON.stringify(cuerpo))
    assert.ok(r.aviso.length > 10)
    assert.equal(storage.datos.historyBot, undefined)
  }
})

test('las dos charlas van por separado, y limpiar una no toca la otra', async () => {
  const storage = memoria(COMPLETO)
  const handle = createHandler(storage)
  const charla = async () => (await handle({ method: 'estado' })).charla.map((m) => m.content)
  await handle(preguntar('para el Bot'))
  storage.setItem('talkTo', 'grok')
  assert.deepEqual(await charla(), [])
  await handle(preguntar('para Grok'))
  assert.equal(grok.recibidos.length, 1)
  grok.contestar('del Bot')
  assert.deepEqual(await handle(novedades), { ok: true })
  await handle({ method: 'nueva' })
  assert.deepEqual(await charla(), [])
  storage.setItem('talkTo', 'bot')
  assert.deepEqual(await charla(), ['para el Bot'])
})

test('las frases de fábrica dependen de con quién se habla', async () => {
  const frases = async (ajustes) => (await createHandler(memoria(ajustes))({ method: 'estado' })).frases
  assert.ok((await frases({})).includes('¿Qué tengo hoy en la agenda?'))
  assert.ok((await frases({ talkTo: 'grok' })).includes('Contame un chiste'))
  assert.deepEqual(await frases({ phrases: ' una \n\ndos' }), ['una', 'dos'])
  assert.equal((await frases({ phrases: ' \n ' })).length, 5)
})

test('las pruebas de los ajustes', async () => {
  const handle = createHandler(memoria(COMPLETO))
  assert.match((await handle({ method: 'probarBot' })).aviso, /recibió la prueba/)
  assert.match(grok.recibidos[0].mensaje, /prueba/)
  assert.deepEqual(await handle({ method: 'probarClave' }), { ok: true, aviso: 'La clave funciona.' })
  assert.equal(grok.recibidos.length, 1)
})

test('ninguna clave aparece en lo que recibe el reloj', async () => {
  const handle = createHandler(memoria(COMPLETO))
  for (const falla of [undefined, [401, { message: 'Invalid API key' }], [500, { message: 'x' }]]) {
    grok.falla.webhook = falla
    for (const method of ['estado', 'preguntar', 'novedades', 'probarBot', 'probarClave', 'nueva']) {
      const texto = JSON.stringify(await handle({ method, params: { texto: 'x' } }))
      for (const secreto of [CLAVE, CLAVE_BOT, WEBHOOK]) assert.ok(!texto.includes(secreto), method)
    }
  }
})

const hayCurl = spawnSync('curl', ['--version']).status === 0

// Es el comando que se le pasa al Bot: si alguien lo cambia en el README, tiene que seguir andando.
test('el comando del README le hace llegar la respuesta al reloj', { skip: !hayCurl }, async () => {
  const guia = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const comando = /^ *(curl .*api\.grok\.com\/v1\/files.*)$/m.exec(guia)[1].replace('https://api.grok.com', grok.base)
  const texto = 'Hola desde tu Bot: "comillas", $PESOS, ñandú; y\notro renglón'
  const proceso = spawn('bash', ['-c', comando], { env: { ...process.env, XAI_API_KEY: CLAVE, no_proxy: '127.0.0.1' } })
  proceso.stdin.end(texto)
  assert.equal(await new Promise((listo) => proceso.on('close', listo)), 0)
  const handle = createHandler(memoria(COMPLETO))
  assert.deepEqual((await handle(novedades)).charla, [bot(texto)])
})
