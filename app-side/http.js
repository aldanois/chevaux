/** Error con el código de aviso que le corresponde (ver shared/messages.js). */
export function failure(code, detail) {
  const error = new Error(code)
  error.code = code
  error.detail = detail
  return error
}

/** Según el teléfono, el cuerpo llega como objeto o como texto JSON. */
export function asJson(body) {
  if (typeof body !== 'string') return body
  try {
    return JSON.parse(body)
  } catch (e) {
    return body
  }
}

/** El mensaje de error que mandó el servidor, si mandó alguno. */
export function errorText(body) {
  const data = asJson(body)
  if (!data) return ''
  if (typeof data === 'string') return data
  const error = data.error || data.message || ''
  return typeof error === 'string' ? error : error.message || ''
}

export const isOk = (status) => status >= 200 && status < 300

/** Devuelve { status, body } de cualquier respuesta; falla solo si no la hubo. */
export function request({ method = 'POST', url, headers, body, timeout }) {
  let timer
  const expired = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(failure('demora')), timeout)
  })
  const answered = Promise.resolve()
    .then(() => fetch({ method, url, headers, body, timeout }))
    .then(
      (response) => ({ status: response && response.status, body: response && response.body }),
      (error) => {
        const text = String((error && error.message) || error || '')
        throw failure(/time.?out/i.test(text) ? 'demora' : 'sin_internet')
      },
    )

  return Promise.race([answered, expired]).then(
    (result) => {
      clearTimeout(timer)
      return result
    },
    (error) => {
      clearTimeout(timer)
      throw error
    },
  )
}
