// Pedidos al teléfono. Nunca fallan: devuelven { ok: false, codigo, aviso }.
import { connectStatus } from '@zos/ble'
import { messageFor } from '../shared/messages'

function failure(codigo, detail) {
  return { ok: false, codigo, aviso: messageFor(codigo, detail) }
}

export function askPhone(page, data, timeout) {
  if (!connectStatus()) return Promise.resolve(failure('sin_telefono'))
  return new Promise((resolve) => {
    // La biblioteca puede quedarse esperando la primera conexión para siempre.
    const timer = setTimeout(() => resolve(failure('telefono_mudo')), timeout)
    // La respuesta puede llegar mientras la app se está abriendo, y ahí lo que se
    // dibuja se pierde. El reloj frena los temporizadores hasta que la pantalla está.
    const finish = (result) => {
      clearTimeout(timer)
      setTimeout(() => resolve(result), 1)
    }
    page.request(data, { timeout, dataType: 'json' }).then(
      (result) => finish(result || failure('inesperado')),
      () => finish(failure('telefono_mudo')),
    )
  })
}
