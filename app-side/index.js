import { BaseSideService } from '@zeppos/zml/base-side'
import { GOOD } from '../shared/config'
import { createHandler } from './handler'

const storage = {
  getItem: (key) => settings.settingsStorage.getItem(key),
  setItem: (key, value) => settings.settingsStorage.setItem(key, value),
}
const handle = createHandler(storage)

AppSideService(
  BaseSideService({
    onRequest(request, reply) {
      handle(request).then((result) => reply(null, result))
    },

    // Los botones de prueba de los ajustes escriben "probarBot 123" en `prueba`; acá
    // se hace la prueba y se deja el resultado para que la página lo muestre.
    onSettingsChange({ key, newValue }) {
      if (key !== 'prueba' || !newValue) return
      const method = newValue.split(' ')[0]
      handle({ method }).then(({ ok, aviso }) => {
        storage.setItem(`resultado:${method}`, `${ok ? GOOD : ''}${aviso}`)
      })
    },
  }),
)
