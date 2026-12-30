// Todos los avisos que puede ver el usuario cuando algo falla.

const MESSAGES = {
  // Grok Bot
  sin_bot: 'Conectá tu Grok Bot desde el teléfono: app Zepp, ajustes de Grok Bot.',
  bot_clave: 'Tu Bot no aceptó la clave. Copiá otra vez la dirección y la clave del webhook.',
  bot_direccion: 'No encuentro la rutina de tu Bot. Copiá otra vez la dirección y la clave del webhook.',
  bot_limite: 'Tu Bot llegó al límite de pedidos por hora. Probá más tarde.',
  bot_no_arranco: 'Tu Bot no tomó el mensaje. Fijate que la rutina no esté en pausa.',

  // Clave y cuenta de la API
  sin_clave: 'Cargá tu clave de Grok en el teléfono: app Zepp, ajustes de Grok Bot.',
  voz_sin_clave: 'Para hablar hace falta una clave de Grok. Se carga en el teléfono: app Zepp, ajustes de Grok Bot.',
  clave_invalida: 'Grok no reconoce tu clave. Revisala o creá otra en console.x.ai.',
  sin_credito: 'Tu cuenta de xAI no tiene crédito. Cargá saldo en console.x.ai.',
  sin_permiso: 'Tu clave no tiene permiso para esto. Creá otra en console.x.ai con todos los permisos.',
  modelo: 'Ese modelo de Grok no existe o ya no está. Elegí otro en los ajustes.',

  // Servicio
  limite: 'Demasiadas preguntas seguidas. Esperá un minuto y probá de nuevo.',
  grok_caido: 'Grok no está respondiendo. Probá de nuevo en un rato.',
  demora: 'Grok tardó demasiado. Probá de nuevo.',
  sin_internet: 'El teléfono no pudo conectarse con Grok. Revisá internet.',
  pedido: 'Grok rechazó el pedido.',
  sin_respuesta: 'Grok contestó vacío. Probá preguntarlo de otra forma.',

  // Voz
  sin_voz: 'No te escuché. Hablá cerca del reloj y probá de nuevo.',
  audio_corto: 'Fue muy corto. Tocá, hablá y tocá otra vez al terminar.',
  audio_vacio: 'El reloj no grabó nada. Probá de nuevo.',
  audio_desconocido: 'No pude leer la grabación del reloj.',
  microfono: 'No pude usar el micrófono. Cerrá llamadas o Alexa y probá de nuevo.',

  // Reloj y teléfono
  sin_telefono: 'El reloj no está conectado al teléfono. Abrí la app Zepp y probá de nuevo.',
  telefono_mudo: 'El teléfono no contesta. Abrí la app Zepp y dejala abierta un momento.',

  inesperado: 'Algo falló.',
}

export function messageFor(code, detail) {
  const text = MESSAGES[code] || MESSAGES.inesperado
  return detail ? `${text} (${String(detail).slice(0, 120)})` : text
}
