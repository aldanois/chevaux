/** Le pasa mensajes al Grok Bot del usuario por el webhook de su rutina. */
import { PHONE_TIMEOUT } from '../shared/config'
import { errorText, failure, isOk, request } from './http'

function explain(status, text) {
  if (status === 401 || status === 403) return failure('bot_clave')
  if (status === 404) return failure('bot_direccion')
  if (status === 429 || /rate limit/i.test(text)) return failure('bot_limite')
  if (status >= 500) return failure('grok_caido')
  return failure('bot_no_arranco', `${status} ${text}`.trim())
}

/** Termina cuando el Bot acepta el mensaje: la respuesta llega después y por otro lado. */
export function sendToBot(text, { hasBot, botUrl, botKey }) {
  if (!hasBot) return Promise.reject(failure('sin_bot'))
  return request({
    url: botUrl,
    headers: { Authorization: `Bearer ${botKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mensaje: text }),
    timeout: PHONE_TIMEOUT.bot,
  }).then(({ status, body }) => {
    if (!isOk(status)) throw explain(status, errorText(body))
  })
}
