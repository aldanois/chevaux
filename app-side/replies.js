/**
 * Respuestas del Bot para leer en el reloj. El Bot las sube como archivos a la
 * cuenta de la API de Grok del usuario; acá se pasan a la charla y se borran.
 */
import { PHONE_TIMEOUT, REPLY_FILE } from '../shared/config'
import { callGrok } from './grok'
import { asJson } from './http'
import { plainText } from './text'

const timeout = PHONE_TIMEOUT.files

function download({ id }, key) {
  return callGrok({ method: 'GET', path: `/files/${id}/content`, key, timeout }).then(
    (body) => ({ id, text: plainText(typeof body === 'string' ? body : JSON.stringify(body)) }),
    () => null, // no se marca como leído: se intenta de nuevo en la próxima consulta
  )
}

/** Suma a la charla lo que haya contestado el Bot. Devuelve si había algo nuevo. */
export function collectReplies({ key, chat, seen }) {
  return callGrok({ method: 'GET', path: '/files?limit=100&order=desc&sort_by=created_at', key, timeout })
    .then((body) => {
      const files = (asJson(body) || {}).data || []
      const unread = files.filter((file) => file.filename === REPLY_FILE && !seen.has(file.id))
      return Promise.all(unread.reverse().map((file) => download(file, key)))
    })
    .then((replies) => {
      // Otra consulta pudo traer las mismas mientras tanto: se vuelve a mirar.
      const fresh = replies.filter((reply) => reply && !seen.has(reply.id))
      if (!fresh.length) return false
      seen.add(fresh.map((reply) => reply.id))
      chat.add(fresh.map((reply) => ({ role: 'assistant', content: reply.text || '(respuesta vacía)' })))
      // Si alguno no se puede borrar no pasa nada: vencen solos.
      fresh.forEach(({ id }) => {
        callGrok({ method: 'DELETE', path: `/files/${id}`, key, timeout }).catch(() => {})
      })
      return true
    })
}
