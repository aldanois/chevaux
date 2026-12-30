// Valores que comparten el reloj, el teléfono y la página de ajustes.

export const TALK_TO = [
  { name: 'Mi Grok Bot', value: 'bot' },
  { name: 'Grok sin Bot', value: 'grok' },
]

export const MODELS = [
  { name: 'Grok 4.7 (recomendado)', value: 'grok-4.7' },
  { name: 'Grok 4.3 (más barato)', value: 'grok-4.3' },
]

export const LANGUAGES = [
  { name: 'Español', value: 'es' },
  { name: 'Inglés', value: 'en' },
  { name: 'Portugués', value: 'pt' },
  { name: 'Italiano', value: 'it' },
  { name: 'Francés', value: 'fr' },
  { name: 'Detectar solo', value: 'auto' },
]

export const DEFAULTS = {
  talkTo: 'bot',
  botUrl: '',
  botKey: '',
  apiKey: '',
  model: 'grok-4.7',
  language: 'es',
  search: 'true',
  about: '',
  phrases: '',
}

// Las que se ven hasta que el usuario escribe las suyas.
export const PHRASES = {
  bot: [
    '¿Qué tengo hoy en la agenda?',
    'Resumime los correos importantes de hoy',
    '¿Cómo va a estar el clima hoy?',
    'Contame las noticias más importantes de hoy',
    '¿En qué estás trabajando?',
  ],
  grok: [
    '¿Cómo va a estar el clima hoy?',
    'Contame las noticias más importantes de hoy',
    '¿Qué puedo cocinar rápido con pocas cosas?',
    'Decime un dato curioso',
    'Contame un chiste',
  ],
}
export const MAX_PHRASES = 12

// Con este nombre deja el Bot sus respuestas (está en las instrucciones del README).
export const REPLY_FILE = 'respuesta-reloj.txt'

// Así empieza el resultado de una prueba que salió bien en la página de ajustes.
export const GOOD = '✓ '

// El reloj espera siempre más que el teléfono: así llega primero el error explicado.
export const PHONE_TIMEOUT = { transcribe: 45000, ask: 90000, bot: 20000, files: 10000 }
export const WATCH_TIMEOUT = { status: 12000, transcribe: 60000, ask: 105000, short: 25000 }

export function cleanKey(value) {
  return String(value || '').replace(/[\s"'`]/g, '')
}

/** La app Grok Bot también deja copiar el encabezado entero: "Authorization: Bearer …". */
export function cleanBotKey(value) {
  return cleanKey(value).replace(/^(authorization:)?(bearer)?/i, '')
}

export function isWebhook(url) {
  return /^https:\/\/[^/]+\.[^/]+\/./.test(url)
}

export function phraseList(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_PHRASES)
}
