// Graba con el micrófono del reloj en un archivo temporal que se borra al leerlo.
import { codec, create, id } from '@zos/media'
import { readFileSync, rmSync } from '@zos/fs'

const FILE = 'voz.opus'
const STOP_WAIT = 1500

let recorder = null
let onStarted = null
let onStopped = null

function getRecorder() {
  if (recorder) return recorder
  recorder = create(id.RECORDER)
  recorder.addEventListener(recorder.event.START, (ok) => {
    if (onStarted) onStarted(ok !== false)
  })
  recorder.addEventListener(recorder.event.STOP, () => {
    if (onStopped) onStopped()
  })
  return recorder
}

/** `onStart(true|false)` avisa si el reloj pudo abrir el micrófono. */
export function startRecording(onStart) {
  onStarted = onStart
  onStopped = null
  rmSync({ path: FILE })
  const rec = getRecorder()
  rec.setFormat(codec.OPUS, { target_file: `data://${FILE}` })
  rec.start()
}

/** Termina y devuelve la grabación (o null si no se grabó nada). */
export function stopRecording() {
  return new Promise((resolve) => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      onStopped = null
      const data = readFileSync({ path: FILE })
      rmSync({ path: FILE })
      resolve(data && data.byteLength ? data : null)
    }
    onStarted = null
    // Un instante más para que termine de escribirse el archivo.
    onStopped = () => setTimeout(finish, 120)
    setTimeout(finish, STOP_WAIT)
    recorder.stop()
  })
}

export function cancelRecording() {
  onStarted = null
  onStopped = () => rmSync({ path: FILE })
  if (recorder) recorder.stop()
}
