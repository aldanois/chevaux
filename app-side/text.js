/** Deja la respuesta de Grok como texto simple: el reloj no muestra Markdown. */
export function plainText(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/\s*\[\[\d+\]\]\([^)\s]*\)/g, '') // citas de las búsquedas
    .replace(/!\[[^\]]*\]\([^)\s]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)\s]*\)/g, '$1')
    .replace(/^\s*```.*$/gm, '')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(\*\*|__)(\S(?:[\s\S]*?\S)?)\1/g, '$2')
    .replace(/(^|[\s(¿¡"])\*(\S(?:[^*\n]*\S)?)\*(?=$|[\s.,;:!?)"])/gm, '$1$2')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/[\uD800-\uDFFF\uFE0F\u200D]/g, '') // emojis
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

const two = (n) => (n < 10 ? `0${n}` : `${n}`)

export function describeDate(date) {
  const offset = -date.getTimezoneOffset()
  const hours = Math.floor(Math.abs(offset) / 60)
  const minutes = Math.abs(offset) % 60
  const zone = `UTC${offset < 0 ? '-' : '+'}${hours}${minutes ? `:${two(minutes)}` : ''}`
  return (
    `${DAYS[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}, ` +
    `${two(date.getHours())}:${two(date.getMinutes())} (${zone})`
  )
}

export function systemPrompt({ now, about }) {
  const lines = [
    'Sos Grok y contestás en la pantalla chica y redonda de un reloj.',
    'Contestá en el idioma de la pregunta. En español, usá el voseo rioplatense.',
    'Andá directo a la respuesta: 60 palabras como mucho, salvo que te pidan más detalle.',
    'Usá solo texto simple: sin Markdown, sin tablas, sin enlaces y sin emojis.',
    'La pregunta suele venir de un dictado y puede tener palabras mal reconocidas: interpretá lo que se quiso decir.',
    `Ahora es ${describeDate(now)}.`,
  ]
  if (about) lines.push(`Datos de quien pregunta, por si sirven: ${about}`)
  return lines.join('\n')
}
