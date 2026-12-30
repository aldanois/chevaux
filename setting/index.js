import {
  DEFAULTS, GOOD, LANGUAGES, MAX_PHRASES, MODELS, PHRASES, TALK_TO, cleanBotKey, cleanKey, isWebhook,
} from '../shared/config'

const styles = {
  page: { padding: '16px', fontSize: '15px', lineHeight: '1.45' },
  card: { background: '#fff', borderRadius: '14px', padding: '14px 16px', marginBottom: '14px' },
  title: { fontSize: '17px', fontWeight: 'bold', marginBottom: '6px' },
  help: { fontSize: '13px', color: '#6b7280', margin: '4px 0' },
  good: { fontSize: '14px', color: '#15803d', margin: '6px 0' },
  bad: { fontSize: '14px', color: '#b91c1c', margin: '6px 0' },
  button: {
    fontSize: '15px', borderRadius: '24px', background: '#111318', color: '#fff',
    width: '100%', padding: '10px 0', marginTop: '10px',
  },
  input: { border: '1px solid #d1d5db', borderRadius: '10px', padding: '8px 12px', margin: '8px 0' },
  inputText: { color: '#4b5563', whiteSpace: 'pre-line', wordBreak: 'normal' },
  label: { margin: '8px 0 6px' },
  choices: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' },
  choice: {
    fontSize: '14px', borderRadius: '18px', padding: '6px 14px', minWidth: '0',
    background: '#eceef1', color: '#111318', boxShadow: 'none',
  },
}
styles.chosen = Object.assign({}, styles.choice, { background: '#111318', color: '#fff' })

const ends = (text) => `${text.slice(0, 4)}…${text.slice(-4)}`

AppSettingsPage({
  build(props) {
    const storage = props.settingsStorage
    const get = (name) => {
      const value = storage.getItem(name)
      return value === undefined || value === null || value === '' ? DEFAULTS[name] : value
    }
    const set = (name) => (value) => storage.setItem(name, String(value))

    const note = (style, text) => View({ style }, [Text({ paragraph: true }, text)])
    const card = (title, items) => View({ style: styles.card }, [View({ style: styles.title }, [Text({}, title)]), ...items])
    const field = (options) => View({ style: styles.input }, [TextInput(options)])

    // Botones y no Select: el Select de Zepp no muestra cuál está elegido.
    const choose = (title, name, options) =>
      View({}, [
        ...(title ? [View({ style: styles.label }, [Text({}, title)])] : []),
        View({ style: styles.choices }, options.map((option) =>
          Button({
            label: option.name,
            style: option.value === get(name) ? styles.chosen : styles.choice,
            onClick: () => storage.setItem(name, option.value),
          }),
        )),
      ])

    /** Botón que le pide una prueba al servicio del teléfono y muestra cómo salió. */
    const tester = (label, method) => {
      const result = storage.getItem(`resultado:${method}`)
      const style = !result || result.indexOf('Probando') === 0 ? styles.help
        : result.indexOf(GOOD) === 0 ? styles.good : styles.bad
      return [
        Button({
          label,
          style: styles.button,
          onClick: () => {
            storage.setItem(`resultado:${method}`, 'Probando… (la app tiene que estar abierta en el reloj)')
            storage.setItem('prueba', `${method} ${Date.now()}`)
          },
        }),
        ...(result ? [note(style, result)] : []),
      ]
    }

    /** Campo para pegar un dato secreto: muestra que está guardado, pero no lo muestra entero. */
    const secret = ({ name, what, placeholder, clean, method, optional }) => {
      const value = clean(get(name))
      return [
        value ? note(styles.good, `${what}: ${ends(value)}`) : note(optional ? styles.label : styles.bad, `${what}: falta`),
        field({
          label: value ? 'Tocá para cambiarla' : 'Tocá para pegarla',
          placeholder,
          value: '',
          onChange: (text) => {
            if (!clean(text)) return
            storage.setItem(`resultado:${method}`, '')
            storage.setItem(name, clean(text))
          },
        }),
      ]
    }

    const bot = get('talkTo') === 'bot'
    const url = get('botUrl').trim()
    const apiKey = secret({
      name: 'apiKey', what: 'Clave de Grok', placeholder: 'xai-...', clean: cleanKey, method: 'probarClave', optional: bot,
    })
    const keyHelp = note(styles.help, 'Se crea en console.x.ai y necesita saldo cargado: es aparte de tu suscripción. Tratala como una contraseña.')
    const spoken = choose('Idioma en el que hablás', 'language', LANGUAGES)
    const botCards = () => [
      card('2. Conectá tu Bot', [
        note(styles.help, 'Pedile a tu Bot una rutina con webhook (el mensaje para copiar está en la guía). Al abrir la rutina aparecen la dirección y la clave.'),
        ...secret({ name: 'botUrl', what: 'Dirección', placeholder: 'https://...', clean: (text) => text.trim(), method: 'probarBot' }),
        ...(url && !isWebhook(url) ? [note(styles.bad, 'La dirección tiene que empezar con https:// y estar completa.')] : []),
        ...secret({ name: 'botKey', what: 'Clave del webhook', placeholder: 'Clave de la rutina', clean: cleanBotKey, method: 'probarBot' }),
        ...tester('Enviarle una prueba', 'probarBot'),
      ]),
      card('3. Hablar y leer en el reloj (opcional)', [
        note(styles.help, 'Con una clave de Grok podés hablarle y leer sus respuestas en el reloj. Sin ella, le escribís y te contesta en el teléfono.'),
        ...apiKey,
        keyHelp,
        ...tester('Probar la clave', 'probarClave'),
        spoken,
      ]),
    ]

    const grokCards = () => [
      card('2. Tu clave de Grok', [...apiKey, keyHelp, ...tester('Probar la clave', 'probarClave')]),
      card('3. Cómo responde', [
        spoken,
        choose('Modelo de Grok', 'model', MODELS),
        Toggle({ label: 'Buscar en internet cuando haga falta', value: get('search') === 'true', onChange: set('search') }),
        note(styles.help, 'Cada búsqueda cuesta medio centavo de dólar, además de la respuesta.'),
        field({
          label: 'Algo sobre vos (opcional)',
          placeholder: 'Vivo en Córdoba, soy vegetariano',
          value: get('about'),
          multiline: true,
          rows: 2,
          subStyle: styles.inputText,
          onChange: set('about'),
        }),
      ]),
    ]

    return View({ style: styles.page }, [
      card('1. ¿Con quién querés hablar?', [
        choose('', 'talkTo', TALK_TO),
        note(styles.help, bot
          ? 'Tu Bot de la app Grok Bot: recibe lo que le digas y trabaja con tus cuentas y archivos.'
          : 'Preguntas y respuestas directas con Grok, en segundos. No pasa por tu Bot.'),
      ]),

      ...(bot ? botCards() : grokCards()),

      card('4. Frases rápidas', [
        note(styles.help, `Una por renglón, hasta ${MAX_PHRASES}. Aparecen en el reloj en "Frases".`),
        field({
          label: 'Tocá para cambiarlas',
          value: get('phrases') || PHRASES[bot ? 'bot' : 'grok'].join('\n'),
          multiline: true,
          rows: 6,
          subStyle: styles.inputText,
          onChange: set('phrases'),
        }),
      ]),

      note(styles.help, 'Guía: github.com/aldanois/chevaux'),
      note(styles.help, 'App personal no oficial, sin relación con xAI. Lo que decís viaja del reloj al teléfono y de ahí a tu Bot o a Grok, con tus claves.'),
    ])
  },
})
