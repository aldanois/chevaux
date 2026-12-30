// Herramientas de las pruebas: audio de verdad hecho con ffmpeg y un Grok de
// mentira que exige lo que pide la documentación.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const hayFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0

export function enCarpeta(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'grok-reloj-'))
  try {
    return fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Codifica audio parecido a una voz y devuelve los paquetes Opus sueltos. */
export function paquetesOpus({ segundos = 3, trama = 20, bitrate = '16k' } = {}) {
  return enCarpeta((dir) => {
    const ogg = join(dir, 'a.ogg')
    execFileSync('ffmpeg', [
      '-v', 'error',
      '-f', 'lavfi', '-i', `aevalsrc=0.4*sin(2*PI*(140+40*sin(5*t))*t)*(0.5+0.5*sin(7*t))+0.05*random(0):s=16000:d=${segundos}`,
      '-ac', '1', '-ar', '16000', '-c:a', 'libopus', '-b:a', bitrate, '-application', 'voip',
      '-frame_duration', String(trama), ogg,
    ])
    return leerOgg(readFileSync(ogg)).slice(2)
  })
}

/** Lector de Ogg independiente del código de la app. */
export function leerOgg(data) {
  const paquetes = []
  let partes = []
  let pos = 0
  while (pos < data.length) {
    if (data.toString('latin1', pos, pos + 4) !== 'OggS') throw new Error(`página rota en ${pos}`)
    const segmentos = data[pos + 26]
    let inicio = pos + 27 + segmentos
    for (let i = 0; i < segmentos; i++) {
      const largo = data[pos + 27 + i]
      partes.push(data.subarray(inicio, inicio + largo))
      inicio += largo
      if (largo < 255) {
        paquetes.push(Buffer.concat(partes))
        partes = []
      }
    }
    pos = inicio
  }
  return paquetes
}

/** Guarda los paquetes como lo hace el reloj. */
export function comoReloj(paquetes, { bytesLargo = 4, extra = 4, orden = 'BE' } = {}) {
  return Buffer.concat(
    paquetes.flatMap((p) => {
      const cabeza = Buffer.alloc(bytesLargo + extra)
      cabeza[`writeUInt${bytesLargo * 8}${orden}`](p.length, 0)
      if (extra) cabeza.writeUInt32BE(0xdeadbeef, bytesLargo)
      return [cabeza, p]
    }),
  )
}

/** Decodifica con ffmpeg; cualquier queja del decodificador hace fallar la prueba. */
export function decodificar(ogg) {
  return enCarpeta((dir) => {
    const archivo = join(dir, 'a.ogg')
    writeFileSync(archivo, ogg)
    const salida = spawnSync(
      'ffmpeg',
      ['-v', 'warning', '-err_detect', 'crccheck+explode', '-i', archivo, '-f', 's16le', '-ar', '16000', '-ac', '1', '-'],
      { maxBuffer: 1 << 28 },
    )
    const quejas = salida.stderr.toString()
    if (salida.status !== 0 || quejas) throw new Error(`ffmpeg: ${quejas || salida.status}`)
    return new Int16Array(salida.stdout.buffer, salida.stdout.byteOffset, salida.stdout.length / 2)
  })
}

function leerMultipart(tipo, cuerpo) {
  const limite = /boundary=(.+)$/.exec(tipo)[1]
  const texto = cuerpo.toString('latin1')
  if (!texto.startsWith(`--${limite}\r\n`) || !texto.endsWith(`\r\n--${limite}--\r\n`)) {
    throw new Error('formulario mal cerrado')
  }
  return texto
    .slice(`--${limite}\r\n`.length, -`\r\n--${limite}--\r\n`.length)
    .split(`\r\n--${limite}\r\n`)
    .map((parte) => {
      const corte = parte.indexOf('\r\n\r\n')
      const cabeza = parte.slice(0, corte)
      return {
        nombre: /name="([^"]+)"/.exec(cabeza)[1],
        archivo: (/filename="([^"]+)"/.exec(cabeza) || [])[1],
        datos: Buffer.from(parte.slice(corte + 4), 'latin1'),
      }
    })
}

export const CLAVE = 'xai-clave-de-prueba'
export const CLAVE_BOT = 'crsr_clave-del-webhook'
export const WEBHOOK = 'https://api2.cursor.sh/automations/webhook/1234'

/**
 * Servidor local que se comporta como api.grok.com según su documentación, y
 * también como el webhook de una rutina de Grok Bot.
 */
export async function grokDeMentira({ voz = 'Hola, ¿qué hora es?', responder } = {}) {
  const pedidos = []
  const recibidos = [] // lo que le llega al Bot
  const archivos = [] // los de la cuenta de la API, del más viejo al más nuevo
  const falla = {} // { webhook | lista | borrar: [estado, cuerpo] }
  let numero = 0

  const guardar = (filename, contenido) => {
    numero += 1
    archivos.push({ id: `file_${numero}`, object: 'file', bytes: contenido.length, created_at: 1_800_000_000, filename, contenido })
  }

  const servidor = createServer((req, res) => {
    const trozos = []
    req.on('data', (t) => trozos.push(t))
    req.on('end', () => {
      const cuerpo = Buffer.concat(trozos)
      const enviar = (estado, datos) => {
        res.writeHead(estado, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(datos))
      }
      const { pathname, searchParams } = new URL(req.url, 'http://local')
      const clave = (req.headers.authorization || '').replace(/^Bearer /, '')

      if (pathname === new URL(WEBHOOK).pathname) {
        if (clave !== CLAVE_BOT) return enviar(401, { code: 'error', message: 'Invalid API key' })
        if (falla.webhook) return enviar(...falla.webhook)
        recibidos.push(JSON.parse(cuerpo.toString('utf8')))
        return enviar(200, { success: true })
      }

      if (clave !== CLAVE) {
        return enviar(400, {
          code: 'invalid-argument',
          error: 'Incorrect API key provided. You can obtain an API key from https://console.x.ai.',
        })
      }
      if (pathname === '/v1/files' && req.method === 'POST') {
        const partes = leerMultipart(req.headers['content-type'], cuerpo)
        const nombres = partes.map((p) => p.nombre)
        const vence = Number((partes.find((p) => p.nombre === 'expires_after') || { datos: '3600' }).datos)
        if (nombres.indexOf('expires_after') > nombres.indexOf('file')) return enviar(400, { error: 'expires_after must come before file' })
        if (!(vence >= 3600 && vence <= 2592000)) return enviar(400, { error: 'expires_after out of range' })
        const archivo = partes.find((p) => p.nombre === 'file')
        guardar(archivo.archivo, archivo.datos)
        return enviar(200, { id: `file_${numero}`, filename: archivo.archivo })
      }
      if (pathname === '/v1/files') {
        pedidos.push({ url: req.url })
        if (falla.lista) return enviar(...falla.lista)
        const lista = archivos.map(({ contenido, ...datos }) => datos)
        if (searchParams.get('order') !== 'asc') lista.reverse()
        return enviar(200, { data: lista.slice(0, Number(searchParams.get('limit') || 100)), pagination_token: null })
      }
      const [, id, contenido] = /^\/v1\/files\/([^/]+)(\/content)?$/.exec(pathname) || []
      if (id) {
        const lugar = archivos.findIndex((a) => a.id === id)
        if (lugar < 0) return enviar(404, { error: 'File not found' })
        if (contenido) {
          pedidos.push({ url: req.url })
          res.writeHead(200, { 'Content-Type': 'application/octet-stream' })
          return res.end(archivos[lugar].contenido)
        }
        if (falla.borrar) return enviar(...falla.borrar)
        archivos.splice(lugar, 1)
        return enviar(200, { id, deleted: true })
      }
      if (pathname === '/v1/stt') {
        const partes = leerMultipart(req.headers['content-type'], cuerpo)
        const nombres = partes.map((p) => p.nombre)
        if (nombres.indexOf('file') !== nombres.length - 1) {
          return enviar(400, { error: 'file must be the last field' })
        }
        if (nombres.includes('format') && !nombres.includes('language')) {
          return enviar(400, { error: 'format requires language' })
        }
        pedidos.push({ url: req.url, partes })
        return enviar(200, { text: voz, language: 'es', duration: 2 })
      }
      if (pathname === '/v1/responses') {
        const datos = JSON.parse(cuerpo.toString('utf8'))
        pedidos.push({ url: req.url, datos })
        const [estado, respuesta] = responder ? responder(datos) : [200, 'Son las diez.']
        if (typeof respuesta !== 'string') return enviar(estado, respuesta)
        return enviar(estado, {
          object: 'response',
          status: 'completed',
          output: [
            { type: 'reasoning', summary: [], encrypted_content: 'xxx' },
            {
              type: 'message',
              role: 'assistant',
              status: 'completed',
              content: [{ type: 'output_text', text: respuesta, annotations: [] }],
            },
          ],
        })
      }
      enviar(404, { error: 'not found' })
    })
  })
  await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo))
  const base = `http://127.0.0.1:${servidor.address().port}`
  return {
    base, pedidos, recibidos, archivos, falla,
    /** Como si el Bot hubiera subido su respuesta. */
    contestar: (texto, nombre = 'respuesta-reloj.txt') => guardar(nombre, Buffer.from(texto)),
    vaciar() {
      for (const lista of [pedidos, recibidos, archivos]) lista.length = 0
      Object.keys(falla).forEach((nombre) => delete falla[nombre])
    },
    cerrar: () => new Promise((listo) => servidor.close(listo)),
  }
}

/**
 * Imita el `fetch` del teléfono: solo manda binario si el cuerpo es un
 * ArrayBuffer; cualquier otro objeto lo convierte en JSON. Los archivos llegan
 * como texto y lo demás, según el teléfono, como objeto o como texto.
 */
export function fetchDelTelefono(base, { cuerpoComoTexto = false } = {}) {
  return async ({ url, method, headers, body }) => {
    const real = globalThis.fetchOriginal || globalThis.fetch
    const cuerpo = body === undefined || typeof body === 'string' || body instanceof ArrayBuffer ? body : JSON.stringify(body)
    const res = await real(url.replace(/^https:\/\/(api\.grok\.com|api2\.cursor\.sh)/, base), { method, headers, body: cuerpo })
    const texto = await res.text()
    const esJson = res.headers.get('content-type') === 'application/json'
    return { status: res.status, headers: {}, body: cuerpoComoTexto || !esJson ? texto : JSON.parse(texto) }
  }
}

export function memoria(inicial = {}) {
  const datos = { ...inicial }
  return {
    datos,
    getItem: (k) => datos[k],
    setItem: (k, v) => {
      if (typeof v !== 'string') throw new Error(`setItem(${k}) recibió ${typeof v}`)
      datos[k] = v
    },
  }
}
