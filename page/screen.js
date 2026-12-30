// Piezas para dibujar en la pantalla redonda de 466 x 466 del GTR 4.
import { align, createWidget, deleteWidget, getTextLayout, text_style, widget } from '@zos/ui'
import { scrollTo, setScrollLock } from '@zos/page'

export const SIZE = 466
export const CENTER = SIZE / 2
export const COLOR = {
  white: 0xffffff,
  gray: 0x9aa0a6,
  key: 0x26282e,
  keyPress: 0x4a4e59,
  red: 0xe5383b,
}

let widgets = []

export function add(type, options) {
  const item = createWidget(type, options)
  widgets.push(item)
  return item
}

/**
 * Borra la pantalla y vuelve arriba. El desliz tiene inercia propia y sigue aunque
 * cambie el contenido: si no se traba antes, la pantalla nueva puede quedar corrida.
 */
export function clear(canScroll) {
  widgets.forEach((item) => deleteWidget(item))
  widgets = []
  setScrollLock({ lock: true })
  scrollTo({ y: 0 })
  if (canScroll) setScrollLock({ lock: false })
}

export function label({ y, h, size, text, color = COLOR.white, x = 0, w = SIZE }) {
  return add(widget.TEXT, {
    x, y, w, h, color, text,
    text_size: size,
    align_h: align.CENTER_H,
    align_v: align.CENTER_V,
    text_style: text_style.ELLIPSIS,
  })
}

export function textHeight(text, size, width) {
  return getTextLayout(text, { text_size: size, text_width: width, wrapped: 1 }).height
}

/** Texto de varias líneas; devuelve dónde termina. */
export function paragraph({ x, y, w, size, color = COLOR.white, text, center = false, maxHeight }) {
  let h = textHeight(text, size, w)
  if (maxHeight && h > maxHeight) h = maxHeight
  add(widget.TEXT, {
    x, y, w, h, color, text,
    text_size: size,
    align_h: center ? align.CENTER_H : align.LEFT,
    align_v: align.TOP,
    text_style: text_style.WRAP,
  })
  return y + h
}

export function pill({ x, y, w, h, text, size = 28, onTap, color = COLOR.key, press = COLOR.keyPress, textColor = COLOR.white }) {
  return add(widget.BUTTON, {
    x, y, w, h, text,
    text_size: size,
    color: textColor,
    normal_color: color,
    press_color: press,
    radius: Math.floor(h / 2),
    click_func: () => onTap(),
  })
}

/** Botón ancho con texto que puede ocupar varias líneas; devuelve dónde termina. */
export function wideButton({ y, text, onTap }) {
  const x = 48
  const w = SIZE - x * 2
  const size = 30
  const textW = w - 48
  const textH = textHeight(text, size, textW)
  const h = Math.max(72, textH + 36)
  add(widget.BUTTON, {
    x, y, w, h,
    text: '',
    normal_color: COLOR.key,
    press_color: COLOR.keyPress,
    radius: 32,
    click_func: () => onTap(),
  })
  add(widget.TEXT, {
    x: x + 24,
    y: y + Math.floor((h - textH) / 2),
    w: textW,
    h: textH,
    text,
    text_size: size,
    color: COLOR.white,
    align_h: align.CENTER_H,
    align_v: align.TOP,
    text_style: text_style.WRAP,
  }).setEnable(false)
  return y + h
}

export function image({ x, y, size, name, onTap }) {
  return add(widget.BUTTON, {
    x, y, w: size, h: size,
    text: '',
    normal_src: `${name}.png`,
    press_src: `${name}_press.png`,
    click_func: () => onTap(),
  })
}
