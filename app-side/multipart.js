/**
 * El servicio del teléfono no tiene FormData ni Blob, así que el formulario
 * con el audio se arma a mano. El archivo va siempre al final: la API de Grok
 * lo exige.
 */

export function utf8(text) {
  const encoded = encodeURIComponent(text)
  const bytes = []
  for (let i = 0; i < encoded.length; i++) {
    if (encoded[i] === '%') {
      bytes.push(parseInt(encoded.substr(i + 1, 2), 16))
      i += 2
    } else {
      bytes.push(encoded.charCodeAt(i))
    }
  }
  return new Uint8Array(bytes)
}

function randomBoundary() {
  let id = ''
  while (id.length < 24) id += Math.random().toString(36).slice(2)
  return `reloj${id.slice(0, 24)}`
}

/**
 * @param fields [[nombre, valor], ...] en orden
 * @param file { name, filename, type, bytes }
 * @returns {{ contentType: string, body: ArrayBuffer }}
 */
export function buildMultipart(fields, file, boundary = randomBoundary()) {
  let head = ''
  fields.forEach(([name, value]) => {
    head += `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
  })
  head +=
    `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\n` +
    `Content-Type: ${file.type}\r\n\r\n`

  const start = utf8(head)
  const end = utf8(`\r\n--${boundary}--\r\n`)
  // Tiene que ser un ArrayBuffer del tamaño justo: el teléfono solo manda
  // binario de verdad con ese tipo de dato.
  const body = new Uint8Array(start.length + file.bytes.length + end.length)
  body.set(start, 0)
  body.set(file.bytes, start.length)
  body.set(end, start.length + file.bytes.length)
  return { contentType: `multipart/form-data; boundary=${boundary}`, body: body.buffer }
}
