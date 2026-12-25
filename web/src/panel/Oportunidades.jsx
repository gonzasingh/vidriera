import { HandPalmIcon, PaperPlaneRightIcon, RobotIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { actualizarConversacion, escucharMensajes, responderConversacion } from '../servicios/tienda'
import { aFecha, formatearFechaCorta, formatearHora } from '../utiles/fechas'
import { mostrarNumero } from '../utiles/whatsapp'
import { ETAPAS } from '../../../compartido/agente.js'
import { formatearPrecio } from '../../../compartido/precios.js'
import { Burbuja } from './ChatPrueba'
import { useDatos } from './datos'
import { Campo, Dialogo, Etiqueta, useAccion } from './ui'

const DIA = 86400000

const cuando = (valor) => {
  const fecha = aFecha(valor)
  if (!fecha) return ''
  return Date.now() - fecha.getTime() < DIA ? formatearHora(fecha) : formatearFechaCorta(fecha)
}

const nombreDe = (c) => c.nombre || mostrarNumero(c.telefono ?? c.id)

function Tarjeta({ conversacion: c, onAbrir }) {
  return (
    <li>
      <button
        type="button"
        className="oportunidad"
        draggable
        onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)}
        onClick={onAbrir}
      >
        <span className="oportunidad__cabeza">
          <b>{nombreDe(c)}</b>
          <time>{cuando(c.actualizado)}</time>
        </span>
        {c.interes && <span className="oportunidad__interes">{c.interes}</span>}
        <span className="oportunidad__ultimo">
          {c.ultimoDe !== 'cliente' && 'Vos: '}
          {c.ultimoTexto}
        </span>
        <span className="oportunidad__pie">
          {c.monto > 0 && <b>{formatearPrecio(c.monto)}</b>}
          {c.atiende === 'persona' && <Etiqueta tono="error">Necesita una persona</Etiqueta>}
          {c.atiende !== 'persona' && c.proximoSeguimiento && (
            <Etiqueta tono="parcial">Le escribe {cuando(c.proximoSeguimiento)}</Etiqueta>
          )}
        </span>
      </button>
    </li>
  )
}

function Charla({ conversacion: c }) {
  const { tienda } = useTienda()
  const { ocupado, error, ejecutar } = useAccion()
  const [mensajes, setMensajes] = useState([])
  const [texto, setTexto] = useState('')
  const [notas, setNotas] = useState(c.notas ?? '')
  const final = useRef(null)
  const telefono = c.id
  const porPersona = c.atiende === 'persona'

  useEffect(() => escucharMensajes(telefono, setMensajes), [telefono])
  useEffect(() => {
    final.current?.scrollIntoView({ block: 'nearest' })
  }, [mensajes])

  const sinLeer = c.sinLeer > 0
  useEffect(() => {
    if (sinLeer) actualizarConversacion(telefono, { sinLeer: 0 }).catch(() => {})
  }, [telefono, sinLeer])

  const cambiar = (cambios) => ejecutar(() => actualizarConversacion(telefono, cambios))
  const responder = async (e) => {
    e.preventDefault()
    const dicho = texto.trim()
    if (dicho && (await ejecutar(() => responderConversacion({ tiendaId: tienda.id, telefono, texto: dicho }))))
      setTexto('')
  }

  return (
    <div className="charla">
      <div className="charla__ficha">
        {porPersona && c.motivo && <p className="aviso aviso--atencion">{c.motivo}</p>}
        {c.resumen && <p>{c.resumen}</p>}
        <Campo etiqueta="Etapa">
          <select
            value={c.etapa}
            disabled={ocupado}
            onChange={(e) =>
              cambiar({
                etapa: e.target.value,
                ...(['vendido', 'perdido'].includes(e.target.value) ? { proximoSeguimiento: null } : {}),
              })
            }
          >
            {Object.entries(ETAPAS).map(([id, t]) => (
              <option key={id} value={id}>
                {t}
              </option>
            ))}
          </select>
        </Campo>
        {c.pedidoId && <p>Pedido {c.pedidoId}</p>}
        <Campo etiqueta="Notas">
          <textarea
            rows={2}
            maxLength={1000}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            onBlur={() => notas !== (c.notas ?? '') && cambiar({ notas })}
          />
        </Campo>
        <button
          type="button"
          className="btn btn--suave btn--chico"
          disabled={ocupado}
          onClick={() =>
            cambiar(
              porPersona
                ? { atiende: 'agente', motivo: '' }
                : { atiende: 'persona', motivo: 'La tomaste vos', proximoSeguimiento: null },
            )
          }
        >
          {porPersona ? <RobotIcon size={18} weight="bold" /> : <HandPalmIcon size={18} weight="bold" />}
          {porPersona ? 'Que siga el agente' : 'Atenderla yo'}
        </button>
      </div>
      <div className="charla__chat">
        <div className="charla__mensajes">
          {mensajes.map((m) => (
            <Burbuja
              key={m.id}
              de={m.de}
              foto={typeof m.foto === 'string' ? m.foto : ''}
              texto={[
                m.foto === true && '(foto)',
                m.audio && '(audio)',
                m.texto,
                m.productos?.length && `Le mostró: ${m.productos.map((p) => p.name).join(', ')}`,
              ]
                .filter(Boolean)
                .join('\n')}
            />
          ))}
          <span ref={final} />
        </div>
        {error && (
          <p className="aviso aviso--error" role="alert">
            {error}
          </p>
        )}
        <form onSubmit={responder}>
          <input
            placeholder={porPersona ? 'Escribí tu respuesta' : 'Si escribís, el agente se corre'}
            maxLength={2000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Respuesta"
          />
          <button className="icono-boton icono-boton--lleno" disabled={ocupado || !texto.trim()} aria-label="Enviar">
            <PaperPlaneRightIcon size={20} weight="fill" />
          </button>
        </form>
      </div>
    </div>
  )
}

export default function Oportunidades() {
  const { conversaciones } = useDatos()
  const [parametros, setParametros] = useSearchParams()
  const abierta = parametros.get('chat')
  const [sobre, setSobre] = useState('')
  const { error, ejecutar } = useAccion()
  const actual = conversaciones.find((c) => c.id === abierta)
  const enJuego = conversaciones
    .filter((c) => !['vendido', 'perdido'].includes(c.etapa))
    .reduce((s, c) => s + (c.monto || 0), 0)
  const esperan = conversaciones.filter((c) => c.atiende === 'persona').length

  const soltar = (etapa) => (e) => {
    e.preventDefault()
    setSobre('')
    const id = e.dataTransfer.getData('text/plain')
    const c = conversaciones.find((x) => x.id === id)
    if (c && c.etapa !== etapa) ejecutar(() => actualizarConversacion(id, { etapa }))
  }

  return (
    <main className="panel__contenido panel__contenido--tablero">
      <header>
        <h1 className="panel__titulo">Chats</h1>
        <p className="panel__bajada">
          {conversaciones.length === 0
            ? 'Cuando alguien escriba al WhatsApp de la tienda, aparece acá.'
            : `${formatearPrecio(enJuego)} en ventas posibles. ${esperan === 0 ? 'Nadie espera a una persona.' : esperan === 1 ? 'Una conversación espera tu respuesta.' : `${esperan} conversaciones esperan tu respuesta.`}`}
        </p>
      </header>
      {error && <p className="aviso aviso--error">{error}</p>}
      <div className="tablero">
        {Object.entries(ETAPAS).map(([etapa, nombre]) => {
          const lista = conversaciones.filter((c) => c.etapa === etapa)
          return (
            <section
              key={etapa}
              className="columna"
              data-sobre={sobre === etapa || undefined}
              onDragOver={(e) => {
                e.preventDefault()
                setSobre(etapa)
              }}
              onDragLeave={() => setSobre('')}
              onDrop={soltar(etapa)}
            >
              <h2>
                {nombre} <span>{lista.length}</span>
              </h2>
              <ul>
                {lista.map((c) => (
                  <Tarjeta key={c.id} conversacion={c} onAbrir={() => setParametros({ chat: c.id })} />
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      {actual && (
        <Dialogo
          titulo={nombreDe(actual)}
          subtitulo={mostrarNumero(actual.id)}
          onClose={() => setParametros({}, { replace: true })}
          ancho
        >
          <Charla key={actual.id} conversacion={actual} />
        </Dialogo>
      )}
    </main>
  )
}
