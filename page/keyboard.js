// Teclado para pantalla chica: primero se toca un grupo y después la letra.
// Cada letra son siempre dos toques, sin esperas.
import { COLOR, clear, label, pill } from './screen'

const TEXT_GROUPS = [
  ['abc', 'abcá'], ['def', 'defé'], ['ghi', 'ghií'], ['jkl', 'jkl'],
  ['mnñ', 'mnñoó'], ['pqrs', 'pqrs'], ['tuv', 'tuvú'], ['wxyz', 'wxyz'],
  ['123', '123'], ['456', '456'], ['7890', '7890'], ['?,.!', '¿?,.¡!:-'],
]
// En la clave importan las mayúsculas.
const KEY_GROUPS = [
  ['abc', 'abcABC'], ['def', 'defDEF'], ['ghi', 'ghiGHI'], ['jkl', 'jklJKL'],
  ['mno', 'mnoMNO'], ['pqrs', 'pqrsPQRS'], ['tuv', 'tuvTUV'], ['wxyz', 'wxyzWXYZ'],
  ['123', '123'], ['456', '456'], ['7890', '7890'], ['-_', '-_'],
]

const COLUMNS = 4
const KEY = { w: 84, h: 64, gap: 7 }
const LEFT = (466 - COLUMNS * KEY.w - (COLUMNS - 1) * KEY.gap) / 2

function grid(items, top, height, onTap) {
  items.forEach((item, i) => {
    pill({
      x: LEFT + (i % COLUMNS) * (KEY.w + KEY.gap),
      y: top + Math.floor(i / COLUMNS) * (height + KEY.gap),
      w: KEY.w,
      h: height,
      text: item[0],
      size: height > KEY.h ? 40 : 27,
      onTap: () => onTap(item),
    })
  })
}

export function showKeyboard({ title, initial = '', forKey = false, doneText, onDone }) {
  const groups = forKey ? KEY_GROUPS : TEXT_GROUPS
  let value = initial

  function drawValue() {
    const shown = value.length > 18 ? `…${value.slice(-18)}` : value
    label({ y: 34, h: 30, size: 22, color: COLOR.gray, x: 103, w: 260, text: forKey && value ? `${title} (${value.length})` : title })
    label({ y: 66, h: 48, size: 32, x: 63, w: 340, text: `${shown}|` })
  }

  function drawGroups() {
    clear()
    drawValue()
    grid(groups, 124, KEY.h, drawLetters)
    pill({ x: 76, y: 338, w: 98, h: 60, text: 'Borrar', size: 25, onTap: () => edit(value.slice(0, -1)) })
    if (!forKey) pill({ x: 181, y: 338, w: 104, h: 60, text: 'Espacio', size: 25, onTap: () => edit(`${value} `) })
    pill({
      x: forKey ? 181 : 292,
      y: 338,
      w: forKey ? 209 : 98,
      h: 60,
      text: doneText,
      size: 25,
      color: COLOR.white,
      press: COLOR.gray,
      textColor: 0,
      onTap: () => value.trim() && onDone(value.trim()),
    })
  }

  function drawLetters([, letters]) {
    clear()
    drawValue()
    grid(letters.split('').map((letter) => [letter]), 150, 84, ([letter]) => edit(value + letter))
    pill({ x: 153, y: 344, w: 160, h: 58, text: 'Volver', size: 25, onTap: drawGroups })
  }

  function edit(next) {
    value = next
    drawGroups()
  }

  drawGroups()
}
