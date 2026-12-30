// Lo último que contó el teléfono, para dibujar bien el inicio sin esperarlo.
import { readFileSync, writeFileSync } from '@zos/fs'

const FILE = 'inicio.json'
const options = { encoding: 'utf8' }

export function recall() {
  try {
    return JSON.parse(readFileSync({ path: FILE, options }))
  } catch (e) {
    return null
  }
}

export function remember(data) {
  writeFileSync({ path: FILE, data: JSON.stringify(data), options })
}
