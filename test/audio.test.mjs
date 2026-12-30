import assert from 'node:assert/strict'
import { test } from 'node:test'
import './registrar.mjs'
import { comoReloj, decodificar, hayFfmpeg, leerOgg, paquetesOpus } from './ayuda.mjs'

const { toOgg, packetSamples } = await import('../app-side/audio.js')
const opciones = { skip: hayFfmpeg ? false : 'hace falta ffmpeg' }
const codigo = (code) => (error) => error.code === code

// Paquetes inventados: sirven para probar límites sin codificar nada.
const falso = (largo, toc = 0x48) => {
  const p = Buffer.alloc(largo, 7)
  p[0] = toc
  return p
}

for (const [trama, bitrate] of [[20, '16k'], [20, '32k'], [40, '16k'], [60, '12k'], [10, '24k']]) {
  test(`grabación real de ${trama} ms a ${bitrate}: suena igual después de convertir`, opciones, () => {
    const paquetes = paquetesOpus({ trama, bitrate })
    const { bytes, seconds } = toOgg(comoReloj(paquetes), 1)
    assert.deepEqual(leerOgg(Buffer.from(bytes)).slice(2), paquetes)
    assert.ok(Math.abs(seconds - 3) < 0.1, `duró ${seconds}`)
    const pcm = decodificar(bytes)
    assert.ok(Math.abs(pcm.length / 16000 - 3) < 0.1)
    const energia = Math.sqrt(pcm.reduce((s, v) => s + v * v, 0) / pcm.length)
    assert.ok(energia > 500, `demasiado bajo: ${energia}`)
  })
}

test('grabación larga: varias páginas y duración exacta', opciones, () => {
  const paquetes = paquetesOpus({ segundos: 30 })
  const { bytes, seconds } = toOgg(comoReloj(paquetes), 1)
  assert.equal(seconds, paquetes.length * 0.02)
  assert.ok(Math.abs(decodificar(bytes).length / 16000 - 30) < 0.1)
})

test('acepta ArrayBuffer y vistas sobre un buffer más grande', opciones, () => {
  const datos = comoReloj(paquetesOpus())
  const grande = new Uint8Array(datos.length + 20)
  grande.set(datos, 9)
  const exacto = toOgg(Uint8Array.from(datos).buffer, 1).bytes
  const vista = toOgg(grande.subarray(9, 9 + datos.length), 1).bytes
  assert.deepEqual(vista, exacto)
})

test('si el último paquete quedó cortado, usa los anteriores', opciones, () => {
  const paquetes = paquetesOpus()
  const datos = comoReloj(paquetes)
  const { bytes } = toOgg(datos.subarray(0, datos.length - 5), 1)
  assert.deepEqual(leerOgg(Buffer.from(bytes)).slice(2), paquetes.slice(0, -1))
  decodificar(bytes)
})

test('ignora el relleno con ceros del final', opciones, () => {
  const paquetes = paquetesOpus()
  const { bytes } = toOgg(Buffer.concat([comoReloj(paquetes), Buffer.alloc(512)]), 1)
  assert.deepEqual(leerOgg(Buffer.from(bytes)).slice(2), paquetes)
})

test('entiende otras formas de separar los paquetes', opciones, () => {
  const paquetes = paquetesOpus()
  for (const [bytesLargo, extra, orden] of [[4, 4, 'LE'], [4, 0, 'BE'], [4, 0, 'LE'], [2, 0, 'BE'], [2, 0, 'LE']]) {
    const { bytes } = toOgg(comoReloj(paquetes, { bytesLargo, extra, orden }), 1)
    assert.deepEqual(leerOgg(Buffer.from(bytes)).slice(2), paquetes, `${bytesLargo}+${extra} ${orden}`)
  }
})

test('paquetes de largo múltiplo de 255 y páginas llenas', () => {
  const paquetes = []
  for (let i = 0; i < 300; i++) paquetes.push(falso([254, 255, 256, 510, 1275, 1][i % 6]))
  const { bytes } = toOgg(comoReloj(paquetes), 1)
  assert.deepEqual(leerOgg(Buffer.from(bytes)).slice(2), paquetes)
})

test('si ya viene en Ogg lo deja igual', () => {
  const ogg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(60, 1)])
  assert.deepEqual(Buffer.from(toOgg(ogg).bytes), ogg)
})

test('duraciones de los paquetes según el estándar Opus', () => {
  assert.equal(packetSamples(falso(10, 0x00)), 480) // SILK 10 ms
  assert.equal(packetSamples(falso(10, 0x18)), 2880) // SILK 60 ms
  assert.equal(packetSamples(falso(10, 0x48)), 960) // SILK banda ancha 20 ms
  assert.equal(packetSamples(falso(10, 0x68)), 960) // híbrido 20 ms
  assert.equal(packetSamples(falso(10, 0x80)), 120) // CELT 2,5 ms
  assert.equal(packetSamples(falso(11, 0x49)), 1920) // dos tramas iguales
  assert.equal(packetSamples(falso(10, 0x49)), 0) // dos tramas iguales, largo imposible
  assert.equal(packetSamples(Buffer.from([0x4b, 3, 1])), 2880) // tres tramas
  assert.equal(packetSamples(Buffer.from([0x4b, 7, 1])), 0) // más de 120 ms
})

test('avisos claros cuando no se puede usar la grabación', () => {
  assert.throws(() => toOgg(new ArrayBuffer(0)), codigo('audio_vacio'))
  assert.throws(() => toOgg(null), codigo('audio_vacio'))
  assert.throws(() => toOgg(comoReloj([falso(40), falso(40)])), codigo('audio_corto'))
  let semilla = 42
  const ruido = Buffer.from(Array.from({ length: 5000 }, () => (semilla = (semilla * 1103515245 + 12345) & 0x7fffffff) >> 16 & 0xff))
  assert.throws(() => toOgg(ruido), (e) => e.code === 'audio_desconocido' && /^5000-[0-9a-f]{24}$/.test(e.detail))
})
