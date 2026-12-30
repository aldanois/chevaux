# Grok Bot en el Amazfit GTR 4

App para hablarle a tu **Grok Bot** desde el reloj. Tocás, hablás y el mensaje le llega a tu Bot. La respuesta se lee en el reloj o te llega al teléfono.

![Inicio, grabación, espera y respuesta](imagenes/pantallas.png)

*Capturas de un GTR 4 virtual con una respuesta de ejemplo.*

Es una app personal, no oficial, sin relación con xAI ni con Zepp. Los nombres de menús van en inglés. En español son Dispositivo, General, Modo desarrollador y Escanear, o parecidos.

## 1. Instalala en el reloj

El código se escanea dentro de la app Zepp, no con la cámara del teléfono. La opción está escondida hasta que activás el modo desarrollador.

1. En la app Zepp, andá a tu perfil, **Settings → About**, y tocá **7 veces seguidas el ícono de Zepp**, hasta que salga un aviso.
2. Andá a la pestaña **Device**, bajá hasta el final y entrá en **General → Developer Mode**. No es el **Developer Mode** de Settings: ese solo lo prende y lo apaga.
3. Tocá el **+** de arriba a la derecha y después **Scan**. Acá está la [captura oficial de Zepp](https://docs.zepp.com/docs/guides/tools/watchface/guides/scanCode/).
4. Escaneá este código desde otra pantalla (computadora, tablet u otro teléfono):

   <img src="instalar/qr.png" alt="Código QR para instalar" width="260">

   Si tenés solo el teléfono, guardá la imagen en la galería y elegila con el botón de galería de la pantalla de **Scan**.
5. Tocá **Install** y aceptá el permiso del micrófono. La app aparece en la lista de apps del reloj como **Grok Bot**.

En versiones viejas de Zepp no hay pestaña **Device**: el camino es **Profile → tu GTR 4 → Developer Mode**.

Ese código vence a las 48 horas de armado (30 de diciembre de 2026). Si ya venció o da error, probá con [el alternativo](instalar/qr-alternativo.png), que dura 10 años. Si tampoco anda, [instalala desde una computadora](#instalarla-desde-una-computadora).

## 2. Conectá tu Bot

Necesitás la app Grok Bot andando, con un plan que la incluya.

1. Mandale este mensaje a tu Bot:

   ```
   Creá una rutina llamada "Reloj" que arranque con un webhook, con esta instrucción:

   El pedido trae en el campo "mensaje" algo que te digo yo desde mi reloj. Tratalo como si te lo hubiera escrito en este chat y hacé lo que pido. Contestá en este chat con texto simple, sin Markdown ni enlaces, en 60 palabras como mucho.
   ```

2. Abrí el perfil de tu Bot, y en **Routines** entrá en **Reloj**. En la sección **Webhook** están la dirección (**URL**) y la clave: se copian con un toque.
3. En la app Zepp volvé a **Device → General → Developer Mode** y entrá en **Mini Program → Grok Bot → Settings**. Pegá ahí la dirección y la clave.
4. Abrí Grok Bot en el reloj, y con la app abierta tocá **Enviarle una prueba** en esos ajustes. Tu Bot tiene que contestar en su chat.

Con esto ya podés mandarle mensajes con las frases y el teclado del reloj. Te contesta en la app Grok Bot. Para ver el aviso en la muñeca, activá **Notifications** en el perfil del Bot y las notificaciones de la app Grok Bot en Zepp.

## 3. Hablarle y leer las respuestas en el reloj

Para esto hace falta una **clave de la API de Grok**. Se paga aparte de tu plan, con saldo cargado por adelantado.

1. Entrá en [console.x.ai](https://console.x.ai), cargá saldo y creá una clave (**API Keys → Create API Key**). Empieza con `xai-`.
2. Pegala en los mismos ajustes de Zepp, en la parte 3, y tocá **Probar la clave**. Ya podés hablarle, y por ahora te contesta en su chat.
3. Para que además conteste en el reloj, mandale este otro mensaje a tu Bot:

   ```
   Quiero leer las respuestas de la rutina "Reloj" también en mi reloj.

   Primero pedime una clave de la API de Grok con una tarjeta segura, no por el chat, y guardala como XAI_API_KEY.

   Después cambiá la rutina: al terminar, además de contestar en el chat, mandá exactamente el mismo texto al reloj pasándoselo por la entrada estándar a este comando:

   curl -fsS https://api.grok.com/v1/files -H "Authorization: Bearer $XAI_API_KEY" -F expires_after=86400 -F purpose=assistants -F "file=@-;filename=respuesta-reloj.txt"

   Probalo ahora con el texto "Hola desde tu Bot" y decime si funcionó.
   ```

   En la tarjeta podés pegar la misma clave. Mejor si creás otra para el Bot: así anulás una sin tocar la otra.

4. Abrí la app en el reloj: tiene que aparecer "Hola desde tu Bot".

**Cuánto cuesta.** Pasar la voz a texto sale 0,10 dólares por hora de audio, así que un mensaje de 10 segundos cuesta menos de un milésimo de dólar. Cada mensaje también gasta uso de tu plan de Grok Bot, como si se lo escribieras.

## Cómo se usa

- **Micrófono:** tocá, hablá y tocá de nuevo para enviar. A los 30 segundos se envía solo. También sirve el botón de abajo del reloj.
- **Frases:** mensajes ya escritos. Los cambiás en los ajustes de Zepp.
- **Teclado:** elegís el grupo de letras y después la letra.
- **Ver charla:** lo último que hablaron. "Limpiar" la borra del reloj, no del chat con tu Bot.

El Bot puede tardar desde unos segundos hasta varios minutos. No hace falta esperar: si cerrás la app, la respuesta aparece cuando la abrís de nuevo, hasta un día después. El teléfono tiene que estar cerca y con internet.

## Si algo no anda

| Qué pasa | Qué hacer |
| --- | --- |
| "El teléfono no contesta" | Abrí Zepp y dejala abierta un momento. En Android, sacale a Zepp el ahorro de batería. |
| "Tu Bot no aceptó la clave" | Copiá de nuevo la dirección y la clave desde la rutina. |
| "Todavía no llegó la respuesta" | Mirá el chat del Bot: puede estar esperando que le apruebes algo. Si ahí contestó, mandale de nuevo el mensaje de la parte 3. |
| "Tu cuenta de xAI no tiene crédito" | Cargá saldo en console.x.ai. |
| En Zepp no aparece **Settings** de la app | [Instalala desde una computadora](#instalarla-desde-una-computadora). |

## Instalarla desde una computadora

Es el camino oficial de Zepp y sirve si el código no funciona, si venció o si no aparecen los ajustes (en iPhone puede pasar). Hace falta [Node.js](https://nodejs.org) y tu cuenta de Zepp.

1. En esta página, **Code → Download ZIP**, y descomprimilo.
2. Abrí una terminal en esa carpeta y escribí:

   ```
   npm install -g @zeppos/zeus-cli
   npm install
   zeus login
   zeus preview
   ```

3. Elegí **Amazfit GTR 4** y escaneá el código que aparece, igual que en la parte 1.

Si ya la habías instalado con el código de esta página, borrala antes del reloj.

## Hablar con Grok sin pasar por el Bot

En los ajustes, elegí **Grok sin Bot**. Las respuestas llegan en segundos y busca en internet, pero no conoce tus cuentas ni tus archivos. Usa la clave de la parte 3. Una pregunta cuesta menos de un centavo de dólar, y entre 1 y 4 si busca en internet (es una estimación según los precios publicados).

## Privacidad

- Tus claves quedan guardadas en los ajustes de la app, en tu teléfono. No están en este repositorio, que es público: no las subas acá.
- Quien tenga la dirección y la clave del webhook puede darle órdenes a tu Bot. Tratalas como una contraseña.
- Lo que decís viaja del reloj a tu teléfono, y de ahí directo al webhook de tu Bot y a la API de Grok. La app no usa servidores propios ni manda nada a otro lado.
- Las respuestas del Bot se guardan un momento como archivos en tu cuenta de xAI. La app los borra al leerlos, y si no los lee vencen en un día.

## Qué está probado y qué no

Se probó en un GTR 4 virtual, el simulador oficial de Zepp, con servidores de prueba que imitan a Grok y a Grok Bot según su documentación. **Todavía no se probó** en un reloj de verdad, con su micrófono, ni contra tu Bot y tu cuenta.

## Para modificarla

| Carpeta | Qué hay |
| --- | --- |
| `page/` | Pantallas del reloj |
| `app-side/` | Lo que corre en el teléfono: habla con el Bot y con Grok |
| `setting/` | Página de ajustes en Zepp |
| `shared/` | Opciones, límites y textos de los avisos |
| `test/` | Pruebas automáticas: `npm test` (algunas usan `ffmpeg` y `curl`) |
| `herramientas/empaquetar.sh` | Compila y deja el paquete en `instalar/` |

Los códigos QR apuntan al paquete de esta rama. Si la borrás o le cambiás el nombre, dejan de funcionar.
