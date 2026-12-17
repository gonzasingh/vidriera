import { ArrowCounterClockwiseIcon, ImageIcon, PaperPlaneRightIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useTienda } from '../contexto/Tienda'
import { USA_MEMORIA } from '../modo'
import { probarAgente } from '../servicios/tienda'
import { mensajeDeError } from '../utiles/errores'
import { prepararFoto } from '../utiles/imagen'
import { formatearPrecio } from '../../../compartido/precios.js'
import { ETAPAS } from '../../../compartido/agente.js'

const IDEAS = ['¿Tienen camperas oversize?', '¿Hacen envíos?', 'Lo voy a pensar', 'Necesito 200 remeras']

export function Burbuja({ de, texto, foto }) {
  return (
    <div className={`burbuja burbuja--${de}`}>
      {foto && <img src={foto} alt="" />}
      {texto && <p>{texto}</p>}
    </div>
  )
}

export default function ChatPrueba({ disponible }) {
  const { tienda } = useTienda()
  const [mensajes, setMensajes] = useState([])
  const [texto, setTexto] = useState('')
  const [ficha, setFicha] = useState(null)
  const [estado, setEstado] = useState({ ocupado: false, error: '' })
  const lista = useRef(null)

  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: 'smooth' })
  }, [mensajes, estado.ocupado])

  const mandar = async (dicho, foto = '') => {
    if (estado.ocupado || (!dicho.trim() && !foto)) return
    setTexto('')
    setMensajes((m) => [...m, { de: 'cliente', texto: dicho, foto }])
    setEstado({ ocupado: true, error: '' })
    try {
      const r = await probarAgente({ tiendaId: tienda.id, texto: dicho, foto })
      setMensajes((m) => [...m, ...r.mensajes.map((x) => ({ de: 'agente', texto: x.texto, foto: x.foto }))])
      setFicha(r.ficha)
      setEstado({ ocupado: false, error: '' })
    } catch (e) {
      setEstado({ ocupado: false, error: mensajeDeError(e) })
    }
  }

  const subir = async (e) => {
    const archivo = e.target.files[0]
    e.target.value = ''
    if (!archivo) return
    try {
      await mandar(texto, await prepararFoto(archivo, 800, 400_000))
    } catch (err) {
      setEstado({ ocupado: false, error: err.message })
    }
  }

  const reiniciar = async () => {
    setMensajes([])
    setFicha(null)
    setEstado({ ocupado: false, error: '' })
    await probarAgente({ tiendaId: tienda.id, reiniciar: true }).catch(() => {})
  }

  return (
    <section className="chat-prueba" aria-label="Probar el agente">
      <header>
        <div>
          <h2>Probalo acá</h2>
          <p>
            Escribile como si fueras un cliente. No crea pedidos ni manda mensajes.
            {USA_MEMORIA && ' En esta demo las respuestas son de muestra: en tu tienda contesta Gemini.'}
          </p>
        </div>
        <button type="button" className="icono-boton" onClick={reiniciar} aria-label="Empezar de nuevo">
          <ArrowCounterClockwiseIcon size={18} weight="bold" />
        </button>
      </header>
      <div className="chat-prueba__mensajes" ref={lista} aria-live="polite">
        {mensajes.length === 0 && (
          <div className="chat-prueba__ideas">
            {IDEAS.map((i) => (
              <button key={i} type="button" disabled={!disponible} onClick={() => mandar(i)}>
                {i}
              </button>
            ))}
          </div>
        )}
        {mensajes.map((m, i) => (
          <Burbuja key={i} {...m} />
        ))}
        {estado.ocupado && (
          <div className="burbuja burbuja--agente burbuja--escribe" role="status" aria-label="Escribiendo">
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
      {ficha && (
        <p className="chat-prueba__ficha">
          <b>{ficha.atiende === 'persona' ? 'Pasa a una persona' : ETAPAS[ficha.etapa]}</b>
          {ficha.atiende === 'persona'
            ? ficha.motivo
            : [ficha.interes, ficha.monto > 0 && formatearPrecio(ficha.monto)].filter(Boolean).join(', ')}
        </p>
      )}
      {estado.error && (
        <p className="aviso aviso--error" role="alert">
          {estado.error}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          mandar(texto)
        }}
      >
        <label className="icono-boton btn--archivo" aria-label="Mandar una foto">
          <ImageIcon size={20} weight="bold" />
          <input type="file" accept="image/*" disabled={!disponible} onChange={subir} />
        </label>
        <input
          placeholder={disponible ? 'Escribí un mensaje' : 'Primero conectá Gemini'}
          disabled={!disponible}
          maxLength={1000}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Mensaje"
        />
        <button
          className="icono-boton icono-boton--lleno"
          disabled={!disponible || estado.ocupado || !texto.trim()}
          aria-label="Enviar"
        >
          <PaperPlaneRightIcon size={20} weight="fill" />
        </button>
      </form>
    </section>
  )
}
