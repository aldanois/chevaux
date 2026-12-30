// Se ejecuta solo después de "npm install".
// La biblioteca de Zepp trae código que el compilador del GTR 4 no entiende (campos
// de clase). "zeus build" lo convierte por su cuenta, pero "zeus preview" no y falla.
const { buildSync } = require('esbuild')

const carpeta = 'node_modules/@zeppos/zml/dist'

buildSync({
  entryPoints: ['app', 'page', 'side'].map((parte) => `${carpeta}/zml-${parte}.js`),
  outdir: carpeta,
  allowOverwrite: true,
  target: 'es2015',
  logLevel: 'warning',
})
