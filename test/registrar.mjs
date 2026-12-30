// El código de la app importa sin extensión (como pide Zepp OS); Node la necesita.
// Los módulos del reloj se reemplazan por uno de mentira.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@zos/') || specifier === '@zeppos/zml/base-page') return next(new URL('./zos.mjs', import.meta.url).href, context)
    if (/^\.{1,2}\//.test(specifier) && !/\.(m?js|json)$/.test(specifier)) {
      return next(`${specifier}.js`, context)
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    if (/\/(app-side|shared|page)\/[^/]+\.js$/.test(url)) return next(url, { ...context, format: 'module' })
    return next(url, context)
  },
})
