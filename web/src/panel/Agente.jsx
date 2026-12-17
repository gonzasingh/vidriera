import { useState } from 'react'
import { useTienda } from '../contexto/Tienda'
import { guardarAgente, guardarClaveGemini, quitarClaveGemini } from '../servicios/tienda'
import { useDocumento } from '../servicios/useFirestore'
import { AGENTE_BASE, TONOS } from '../../../compartido/agente.js'
import { MODELOS } from '../../../compartido/gemini.js'
import { permite } from '../../../compartido/planes.js'
import ChatPrueba from './ChatPrueba'
import ConexionWhatsApp from './ConexionWhatsApp'
import { Campo, Etiqueta, useAccion } from './ui'

const TRAE = [
  ['Contesta como una persona', 'Entiende lo que le escriben, sin menús ni opciones numeradas.'],
  ['No inventa precios', 'Responde con los precios, talles y stock que cargaste en el panel.'],
  ['Entiende fotos y audios', 'Si le mandan una foto, busca lo más parecido en tu catálogo.'],
  ['Vuelve a escribir', 'Retoma la charla con quien dijo que lo iba a pensar.'],
  ['Te pasa lo importante', 'Deriva compras grandes y reclamos con el resumen de la charla.'],
  ['Ordena las oportunidades', 'Cada chat queda en un tablero, del primer mensaje a la venta.'],
]

function SinPlan() {
  return (
    <main className="panel__contenido panel__contenido--angosto">
      <header>
        <h1 className="panel__titulo">Un agente que atiende tu WhatsApp</h1>
        <p className="panel__bajada">
          Viene con el plan Pro. Pedile el cambio a quien te dio la tienda: no hay que volver a cargar nada.
        </p>
      </header>
      <dl className="trae">
        {TRAE.map(([titulo, detalle]) => (
          <div key={titulo}>
            <dt>{titulo}</dt>
            <dd>{detalle}</dd>
          </div>
        ))}
      </dl>
    </main>
  )
}

function ClaveGemini({ config }) {
  const { tienda } = useTienda()
  const { ocupado, error, ejecutar } = useAccion()
  const [clave, setClave] = useState('')
  const [cambiando, setCambiando] = useState(false)

  const guardar = async () => {
    if (await ejecutar(() => guardarClaveGemini({ tiendaId: tienda.id, clave }))) {
      setClave('')
      setCambiando(false)
    }
  }

  return (
    <fieldset className="grupo">
      <legend className="grupo__titulo">Gemini</legend>
      {config.claveCargada && !cambiando ? (
        <div className="acciones">
          <Etiqueta tono="ok">Conectado, clave terminada en {config.terminaEn}</Etiqueta>
          <button type="button" className="btn btn--suave btn--chico" onClick={() => setCambiando(true)}>
            Cambiar
          </button>
          <button
            type="button"
            className="btn btn--peligro-suave btn--chico"
            disabled={ocupado}
            onClick={() => ejecutar(() => quitarClaveGemini({ tiendaId: tienda.id }))}
          >
            Quitar
          </button>
        </div>
      ) : (
        <>
          <ol className="pasos-clave">
            <li>
              Entrá a{' '}
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
                Google AI Studio
              </a>{' '}
              con la cuenta de Google de la tienda.
            </li>
            <li>Tocá Crear clave de API y copiala.</li>
            <li>Pegala acá. La comprobamos y se guarda cifrada.</li>
          </ol>
          <div className="fila-agregar">
            <Campo etiqueta="Clave de API de Gemini">
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
            </Campo>
            <button type="button" className="btn" disabled={ocupado || clave.trim().length < 20} onClick={guardar}>
              {ocupado ? 'Comprobando…' : 'Conectar'}
            </button>
          </div>
          <p className="grupo__nota">
            En el nivel gratuito, Google puede usar las conversaciones para mejorar sus productos. Para que no pase,
            activá la facturación en esa cuenta.
          </p>
        </>
      )}
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}

function Configuracion({ config }) {
  const { ocupado, error, ejecutar } = useAccion()
  const [datos, setDatos] = useState(() => {
    const { nombre, tono, instrucciones, preguntas, modelo, avisarA, seguimiento } = config
    return { nombre, tono, instrucciones, preguntas, modelo, avisarA, seguimiento }
  })
  const [guardado, setGuardado] = useState(false)
  const poner = (cambios) => {
    setGuardado(false)
    setDatos((d) => ({ ...d, ...cambios }))
  }
  const cambiar = (campo) => (e) => poner({ [campo]: e.target.value })
  const seguimiento = (cambios) => poner({ seguimiento: { ...datos.seguimiento, ...cambios } })

  return (
    <form
      className="formulario"
      onSubmit={async (e) => {
        e.preventDefault()
        setGuardado(await ejecutar(() => guardarAgente(datos)))
      }}
    >
      <fieldset className="grupo">
        <legend className="grupo__titulo">Cómo atiende</legend>
        <div className="campos">
          <Campo etiqueta="Nombre" ayuda="Opcional. Con qué nombre se presenta.">
            <input maxLength={40} value={datos.nombre} onChange={cambiar('nombre')} />
          </Campo>
          <Campo etiqueta="Tono">
            <select value={datos.tono} onChange={cambiar('tono')}>
              {Object.entries(TONOS).map(([id, t]) => (
                <option key={id} value={id}>
                  {t}
                </option>
              ))}
            </select>
          </Campo>
          <Campo
            etiqueta="Preguntas frecuentes y políticas"
            className="campo--ancho"
            ayuda="Cambios, garantías, tabla de talles. Los envíos, pagos y horarios ya los toma de Mi tienda."
          >
            <textarea rows={4} maxLength={6000} value={datos.preguntas} onChange={cambiar('preguntas')} />
          </Campo>
          <Campo
            etiqueta="Indicaciones"
            className="campo--ancho"
            ayuda="Qué ofrecer, qué evitar, cuándo pasarte la charla."
          >
            <textarea rows={3} maxLength={3000} value={datos.instrucciones} onChange={cambiar('instrucciones')} />
          </Campo>
        </div>
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Seguimiento</legend>
        <label className="casilla">
          <input
            type="checkbox"
            checked={datos.seguimiento.activo}
            onChange={(e) => seguimiento({ activo: e.target.checked })}
          />
          <span>Volver a escribirle a quien quedó pensando</span>
        </label>
        {datos.seguimiento.activo && (
          <div className="campos">
            <Campo etiqueta="Después de" ayuda="Siempre entre las 9 y las 21.">
              <select value={datos.seguimiento.horas} onChange={(e) => seguimiento({ horas: Number(e.target.value) })}>
                {[
                  [4, '4 horas'],
                  [24, '1 día'],
                  [48, '2 días'],
                  [72, '3 días'],
                ].map(([h, t]) => (
                  <option key={h} value={h}>
                    {t}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Como máximo">
              <select
                value={datos.seguimiento.maximo}
                onChange={(e) => seguimiento({ maximo: Number(e.target.value) })}
              >
                <option value={1}>1 mensaje</option>
                <option value={2}>2 mensajes</option>
                <option value={3}>3 mensajes</option>
              </select>
            </Campo>
          </div>
        )}
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Cuando hace falta una persona</legend>
        <div className="campos">
          <Campo etiqueta="Avisar por WhatsApp a" ayuda="Le llega el motivo, el resumen y el link para responder.">
            <input type="tel" inputMode="tel" maxLength={30} value={datos.avisarA} onChange={cambiar('avisarA')} />
          </Campo>
          <Campo etiqueta="Modelo de Gemini">
            <select value={datos.modelo} onChange={cambiar('modelo')}>
              {Object.entries(MODELOS).map(([id, t]) => (
                <option key={id} value={id}>
                  {t}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      </fieldset>

      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}
      <div className="acciones acciones--pie">
        <button className="btn" disabled={ocupado}>
          {ocupado ? 'Guardando…' : 'Guardar'}
        </button>
        {guardado && <span role="status">Guardado.</span>}
      </div>
    </form>
  )
}

function ConPlan() {
  const { tienda } = useTienda()
  const { datos, cargando } = useDocumento('config', 'agente')
  const { ocupado, error, ejecutar } = useAccion()
  if (cargando) return null
  const config = { ...AGENTE_BASE, ...datos, seguimiento: { ...AGENTE_BASE.seguimiento, ...datos?.seguimiento } }
  const falta = !config.claveCargada
    ? 'Falta conectar Gemini.'
    : !tienda.whatsapp.conectado
      ? 'Falta conectar WhatsApp.'
      : ''

  return (
    <main className="panel__contenido panel__contenido--agente">
      <div className="agente__ajustes">
        <header>
          <h1 className="panel__titulo">Agente</h1>
          <p className="panel__bajada">Atiende el WhatsApp de la tienda con tu catálogo y tu stock.</p>
        </header>

        <div className="encendido" data-activo={config.activo || undefined}>
          <div>
            <b>{config.activo ? 'Está contestando' : 'Está apagado'}</b>
            <p>
              {falta ||
                (config.activo
                  ? 'Responde los mensajes nuevos. Si contestás vos, se corre.'
                  : 'Los chats llegan al tablero sin respuesta automática.')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.activo}
            aria-label="Agente encendido"
            className="llave"
            disabled={ocupado || (!config.activo && !config.claveCargada)}
            onClick={() => ejecutar(() => guardarAgente({ activo: !config.activo }))}
          >
            <i />
          </button>
        </div>
        {error && <p className="aviso aviso--error">{error}</p>}

        <ClaveGemini config={config} />
        <ConexionWhatsApp />
        <Configuracion config={config} />
      </div>
      <ChatPrueba disponible={config.claveCargada} />
    </main>
  )
}

export default function Agente() {
  const { tienda } = useTienda()
  return permite(tienda, 'agente') ? <ConPlan /> : <SinPlan />
}
