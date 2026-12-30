import { PHONE_TIMEOUT } from '../shared/config'
import { toOgg } from './audio'
import { asJson, errorText, failure, isOk, request } from './http'
import { buildMultipart } from './multipart'
import { plainText, systemPrompt } from './text'

const API = 'https://api.grok.com/v1'

function explain(status, text) {
  if (/credit|spending limit|billing/i.test(text)) return failure('sin_credito')
  if (status === 401 || /api key/i.test(text)) return failure('clave_invalida')
  if (status === 403) return failure('sin_permiso')
  if (status === 404) return failure('modelo')
  if (status === 429) return failure('limite')
  if (status >= 500) return failure('grok_caido')
  return failure('pedido', `${status} ${text}`.trim())
}

/** Pedido a la API de Grok con la clave del usuario; devuelve el cuerpo tal cual. */
export function callGrok({ method, path, key, headers, body, timeout }) {
  if (!key) return Promise.reject(failure('sin_clave'))
  return request({
    method,
    url: `${API}${path}`,
    headers: Object.assign({ Authorization: `Bearer ${key}` }, headers),
    body,
    timeout,
  }).then((response) => {
    if (!isOk(response.status)) throw explain(response.status, errorText(response.body))
    return response.body
  })
}

/** Voz a texto. `audio` es lo que grabó el reloj, tal cual. */
export function transcribe(audio, { key, language }) {
  return Promise.resolve()
    .then(() => {
      if (!key) throw failure('sin_clave')
      const ogg = toOgg(audio)
      const fields = [['model', 'grok-voice-transcribe-2.0']]
      if (language && language !== 'auto') fields.push(['language', language], ['format', 'true'])
      return buildMultipart(fields, {
        name: 'file',
        filename: 'voz.ogg',
        type: 'audio/ogg',
        bytes: ogg.bytes,
      })
    })
    .then(({ contentType, body }) =>
      callGrok({
        path: '/stt',
        key,
        headers: { 'Content-Type': contentType },
        body,
        timeout: PHONE_TIMEOUT.transcribe,
      }),
    )
    .then((body) => {
      const text = String((asJson(body) || {}).text || '').trim()
      if (!text) throw failure('sin_voz')
      return text
    })
}

function answerFrom(body) {
  const response = asJson(body) || {}
  const parts = []
  const output = response.output || []
  output.forEach((item) => {
    if (item.type !== 'message') return
    const content = item.content || []
    content.forEach((part) => {
      if (part.type === 'output_text' && part.text) parts.push(part.text)
      if (part.type === 'refusal' && part.refusal) parts.push(part.refusal)
    })
  })
  const text = plainText(parts.join('\n'))
  if (!text) throw failure('sin_respuesta')
  return response.status === 'incomplete' ? `${text}…` : text
}

/**
 * Pregunta con memoria de la charla.
 * @param history [{ role: 'user'|'assistant', content }]
 */
export function ask(question, { key, model, search, about, history = [], now = new Date() }) {
  const body = {
    model,
    input: [{ role: 'system', content: systemPrompt({ now, about }) }]
      .concat(history)
      .concat([{ role: 'user', content: question }]),
    reasoning: { effort: 'low' },
    max_output_tokens: 900,
    store: false,
  }
  if (search) body.tools = [{ type: 'web_search' }]

  return callGrok({
    path: '/responses',
    key,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    timeout: PHONE_TIMEOUT.ask,
  }).then(answerFrom)
}
