/**
 * Convierte la grabación del reloj en un archivo Ogg Opus común, que es un
 * formato que la API de voz de Grok reconoce sola.
 *
 * Zepp OS graba a 16 kHz mono y guarda los paquetes Opus uno atrás de otro:
 *   [largo: uint32 big-endian][4 bytes de control][paquete Opus] ...
 * (docs.zepp.com, FAQ "How to convert Opus files to mp3").
 */

const PRE_SKIP = 312 // retardo habitual del codificador, en muestras de 48 kHz
const MAX_PACKET = 4000
const MAX_SEGMENTS = 255
const PACKETS_PER_PAGE = 50
const MIN_SECONDS = 0.4

const u32be = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
const u32le = (b, i) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0
const u16be = (b, i) => (b[i] << 8) | b[i + 1]
const u16le = (b, i) => (b[i + 1] << 8) | b[i]

// La primera es la documentada. Las otras son variantes por si cambia el
// firmware: solo se usan si el archivo entero calza con ellas.
const FRAMINGS = [
  { header: 8, size: u32be },
  { header: 8, size: u32le },
  { header: 4, size: u32be },
  { header: 4, size: u32le },
  { header: 2, size: u16be },
  { header: 2, size: u16le },
]

export function toBytes(data) {
  if (data instanceof Uint8Array) return data
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (data && data.buffer instanceof ArrayBuffer) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  }
  return null
}

function audioError(code, detail) {
  const error = new Error(code)
  error.code = code
  error.detail = detail
  return error
}

/** Duración de un paquete en muestras de 48 kHz, o 0 si no es un paquete Opus válido. */
export function packetSamples(packet) {
  if (!packet.length) return 0
  const config = packet[0] >> 3
  let frame
  if (config < 12) frame = [480, 960, 1920, 2880][config & 3]
  else if (config < 16) frame = [480, 960][config & 1]
  else frame = [120, 240, 480, 960][config & 3]

  const code = packet[0] & 3
  let frames = 1
  if (code === 1) {
    if (packet.length % 2 === 0) return 0
    frames = 2
  } else if (code === 2) {
    frames = 2
  } else if (code === 3) {
    if (packet.length < 2) return 0
    frames = packet[1] & 0x3f
  }
  const samples = frame * frames
  return frames > 0 && samples <= 5760 ? samples : 0
}

function readPackets(bytes, framing) {
  const packets = []
  const modes = {}
  let pos = 0
  let samples = 0
  while (pos + framing.header <= bytes.length) {
    const size = framing.size(bytes, pos)
    const start = pos + framing.header
    if (size > MAX_PACKET) return null
    if (start + size > bytes.length) break // la grabación se cortó en el último paquete
    if (size > 0) {
      const packet = bytes.subarray(start, start + size)
      const duration = packetSamples(packet)
      if (!duration) return null
      samples += duration
      packets.push(packet)
      const mode = packet[0] >> 2
      modes[mode] = (modes[mode] || 0) + 1
    }
    pos = start + size
  }
  if (!packets.length) return null

  // Un grabador usa siempre el mismo modo; si cambia todo el tiempo, estamos
  // leyendo los límites mal.
  const top = Math.max(...Object.keys(modes).map((mode) => modes[mode]))
  if (top < packets.length * 0.6) return null
  return { packets, samples }
}

const CRC_TABLE = (() => {
  const table = []
  for (let i = 0; i < 256; i++) {
    let r = i << 24
    for (let bit = 0; bit < 8; bit++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1
    table.push(r >>> 0)
  }
  return table
})()

function crc32(bytes) {
  let crc = 0
  for (let i = 0; i < bytes.length; i++) {
    crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0
  }
  return crc
}

function lacing(length) {
  const table = []
  for (let left = length; ; left -= 255) {
    table.push(Math.min(left, 255))
    if (left < 255) return table
  }
}

function writeU32le(bytes, pos, value) {
  for (let i = 0; i < 4; i++) bytes[pos + i] = (value >>> (8 * i)) & 0xff
}

function writeAscii(bytes, pos, text) {
  for (let i = 0; i < text.length; i++) bytes[pos + i] = text.charCodeAt(i)
}

function oggPage({ packets, segments, granule, serial, sequence, flags }) {
  const head = 27 + segments.length
  const page = new Uint8Array(head + packets.reduce((sum, p) => sum + p.length, 0))
  writeAscii(page, 0, 'OggS')
  page[5] = flags
  writeU32le(page, 6, granule)
  writeU32le(page, 14, serial)
  writeU32le(page, 18, sequence)
  page[26] = segments.length
  page.set(segments, 27)
  let pos = head
  packets.forEach((packet) => {
    page.set(packet, pos)
    pos += packet.length
  })
  writeU32le(page, 22, crc32(page))
  return page
}

function opusHead(channels) {
  const head = new Uint8Array(19)
  writeAscii(head, 0, 'OpusHead')
  head[8] = 1
  head[9] = channels
  head[10] = PRE_SKIP & 0xff
  head[11] = PRE_SKIP >> 8
  writeU32le(head, 12, 16000)
  return head
}

function opusTags() {
  const vendor = 'reloj'
  const tags = new Uint8Array(16 + vendor.length)
  writeAscii(tags, 0, 'OpusTags')
  writeU32le(tags, 8, vendor.length)
  writeAscii(tags, 12, vendor)
  return tags
}

function wrapInOgg(packets, serial) {
  const channels = packets[0][0] & 4 ? 2 : 1
  const pages = []
  const addPage = (pagePackets, granule, flags) => {
    const segments = []
    pagePackets.forEach((packet) => segments.push(...lacing(packet.length)))
    pages.push(oggPage({ packets: pagePackets, segments, granule, serial, sequence: pages.length, flags }))
  }

  addPage([opusHead(channels)], 0, 2)
  addPage([opusTags()], 0, 0)

  let granule = 0
  let group = []
  let segments = 0
  packets.forEach((packet, index) => {
    const needed = lacing(packet.length).length
    if (group.length === PACKETS_PER_PAGE || segments + needed > MAX_SEGMENTS) {
      addPage(group, granule, 0)
      group = []
      segments = 0
    }
    group.push(packet)
    segments += needed
    granule += packetSamples(packet)
    if (index === packets.length - 1) addPage(group, granule, 4)
  })

  const ogg = new Uint8Array(pages.reduce((sum, page) => sum + page.length, 0))
  let pos = 0
  pages.forEach((page) => {
    ogg.set(page, pos)
    pos += page.length
  })
  return ogg
}

/**
 * @param data ArrayBuffer o Uint8Array con lo que grabó el reloj
 * @returns {{ bytes: Uint8Array, seconds: number|null }}
 */
export function toOgg(data, serial = Math.floor(Math.random() * 0xffffffff)) {
  const bytes = toBytes(data)
  if (!bytes || bytes.length < 16) throw audioError('audio_vacio')

  const isOgg = bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53
  if (isOgg) return { bytes, seconds: null }

  for (let i = 0; i < FRAMINGS.length; i++) {
    const audio = readPackets(bytes, FRAMINGS[i])
    if (audio) {
      const seconds = audio.samples / 48000
      if (seconds < MIN_SECONDS) throw audioError('audio_corto')
      return { bytes: wrapInOgg(audio.packets, serial), seconds }
    }
  }

  const start = Array.from(bytes.subarray(0, 12), (b) => (b < 16 ? '0' : '') + b.toString(16)).join('')
  throw audioError('audio_desconocido', `${bytes.length}-${start}`)
}
