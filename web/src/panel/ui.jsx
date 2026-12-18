import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowSquareOutIcon,
  ArrowUpIcon,
  CheckIcon,
  ImageIcon,
  MinusIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  WhatsappLogoIcon,
  XIcon,
} from '@phosphor-icons/react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { ErrorVisible } from '../servicios/ventas'
import { mensajeDeError } from '../utiles/errores'

const ICONOS = {
  abajo: ArrowDownIcon,
  arriba: ArrowUpIcon,
  cerrar: XIcon,
  chat: WhatsappLogoIcon,
  check: CheckIcon,
  externo: ArrowSquareOutIcon,
  flecha: ArrowRightIcon,
  foto: ImageIcon,
  lapiz: PencilSimpleIcon,
  mas: PlusIcon,
  menos: MinusIcon,
  papelera: TrashIcon,
}

export function Icono({ nombre, className = 'icono' }) {
  const Dibujo = ICONOS[nombre]
  return <Dibujo className={className} size={20} weight="bold" aria-hidden="true" />
}

export function Campo({ etiqueta, ayuda, className = '', children }) {
  return (
    <label className={`campo ${className}`}>
      <span className="campo__etiqueta">{etiqueta}</span>
      {children}
      {ayuda && <span className="campo__ayuda">{ayuda}</span>}
    </label>
  )
}

export function Etiqueta({ tono, children }) {
  return (
    <span className={`etiqueta etiqueta--${tono}`}>
      <span className="etiqueta__punto" aria-hidden="true" />
      {children}
    </span>
  )
}

export const ESTADOS_COBRO = {
  generada: ['generada', 'Por confirmar'],
  pagada: ['ok', 'Pagada'],
  parcial: ['parcial', 'Pago parcial'],
  debe: ['error', 'Sin cobrar'],
  cancelada: ['apagado', 'Cancelada'],
}

export function Cifras({ items }) {
  return (
    <dl className="cifras">
      {items.map((item) => (
        <div key={item.rotulo} className={item.tono ? `cifra cifra--${item.tono}` : 'cifra'}>
          <dt className="cifra__rotulo">{item.rotulo}</dt>
          <dd className="cifra__valor">{item.valor}</dd>
          {item.detalle && <dd className="cifra__detalle">{item.detalle}</dd>}
        </div>
      ))}
    </dl>
  )
}

export function Efecto({ titulo = 'Así queda', filas }) {
  const cambian = filas.filter((fila) => fila.antes !== fila.despues)
  if (cambian.length === 0) return null

  return (
    <div className="efecto" aria-live="polite">
      <p className="efecto__titulo">{titulo}</p>
      <ul className="efecto__lista">
        {cambian.map((fila) => (
          <li key={fila.etiqueta}>
            <span className="efecto__etiqueta">{fila.etiqueta}</span>
            <span className="efecto__valores">
              <span className="efecto__antes">{fila.antes}</span>
              <Icono nombre="flecha" className="efecto__flecha" />
              <b>{fila.despues}</b>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const mensajeError = (error) => {
  if (error instanceof ErrorVisible) return error.message
  if (error?.code === 'permission-denied') {
    return 'No tenés permiso para ese cambio. Cerrá sesión y volvé a ingresar.'
  }
  if (error?.code === 'unavailable') return 'No hay conexión. Revisá internet y probá de nuevo.'
  return mensajeDeError(error)
}

export function useAccion() {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const ejecutar = useCallback(async (accion) => {
    setOcupado(true)
    setError('')
    try {
      await accion()
      return true
    } catch (e) {
      console.error(e)
      setError(mensajeError(e))
      return false
    } finally {
      setOcupado(false)
    }
  }, [])

  return { ocupado, error, ejecutar, setError }
}

const SALIDA_MS = 160
const DialogoContext = createContext({ cerrar: () => {} })
export const useDialogo = () => useContext(DialogoContext)

export function Dialogo({ titulo, subtitulo, ancho = false, onClose, children }) {
  const referencia = useRef(null)
  const saliendo = useRef(false)
  const presionoFondo = useRef(false)
  const [cerrando, setCerrando] = useState(false)
  const idTitulo = useId()

  useEffect(() => {
    const dialogo = referencia.current
    if (!dialogo.open) dialogo.showModal()
    document.documentElement.classList.add('con-dialogo')
    return () => document.documentElement.classList.remove('con-dialogo')
  }, [])

  const cerrar = useCallback(() => {
    if (saliendo.current) return
    saliendo.current = true
    setCerrando(true)
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(
      () => {
        referencia.current?.close()
        onClose()
      },
      reducido ? 0 : SALIDA_MS,
    )
  }, [onClose])

  const clases = ['dialogo', ancho ? 'dialogo--ancho' : '', cerrando ? 'dialogo--saliendo' : '']

  return (
    <dialog
      ref={referencia}
      className={clases.filter(Boolean).join(' ')}
      aria-labelledby={idTitulo}
      onCancel={(evento) => {
        evento.preventDefault()
        cerrar()
      }}
      onPointerDown={(evento) => {
        presionoFondo.current = evento.target === evento.currentTarget
      }}
      onClick={(evento) => {
        if (presionoFondo.current && evento.target === evento.currentTarget) cerrar()
        presionoFondo.current = false
      }}
    >
      <DialogoContext.Provider value={{ cerrar }}>
        <div className="dialogo__panel">
          <header className="dialogo__cabecera">
            <div>
              <h2 id={idTitulo} className="dialogo__titulo">
                {titulo}
              </h2>
              {subtitulo && <p className="dialogo__subtitulo">{subtitulo}</p>}
            </div>
            <button type="button" className="icono-boton" onClick={cerrar} aria-label="Cerrar">
              <Icono nombre="cerrar" />
            </button>
          </header>
          <div className="dialogo__cuerpo">{children}</div>
        </div>
      </DialogoContext.Provider>
    </dialog>
  )
}

export function Confirmar({ children, textoSi, onSi, onNo, ocupado }) {
  return (
    <div className="confirmar" role="alert">
      <div className="confirmar__texto">{children}</div>
      <div className="acciones">
        <button type="button" className="btn btn--suave" onClick={onNo} disabled={ocupado} autoFocus>
          Volver
        </button>
        <button type="button" className="btn btn--peligro" onClick={onSi} disabled={ocupado}>
          {ocupado ? 'Un momento…' : textoSi}
        </button>
      </div>
    </div>
  )
}

export function NumeroEditable({ valor, onGuardar, etiqueta, min = 0, prefijo, className = '' }) {
  const [texto, setTexto] = useState(String(valor ?? ''))
  const [estado, setEstado] = useState('')
  const [anterior, setAnterior] = useState(valor)

  if (valor !== anterior) {
    setAnterior(valor)
    setTexto(String(valor ?? ''))
  }

  useEffect(() => {
    if (estado !== 'guardado') return undefined
    const temporizador = setTimeout(() => setEstado(''), 1600)
    return () => clearTimeout(temporizador)
  }, [estado])

  const guardar = async () => {
    const numero = texto === '' ? null : Number(texto)
    if (numero === (valor ?? null)) return
    if (numero !== null && (!Number.isFinite(numero) || numero < min)) {
      setTexto(String(valor ?? ''))
      return
    }
    setEstado('guardando')
    try {
      await onGuardar(numero)
      setEstado('guardado')
    } catch (e) {
      console.error(e)
      setEstado('error')
      setTexto(String(valor ?? ''))
    }
  }

  return (
    <span className={`numero-editable numero-editable--${estado || 'quieto'} ${className}`}>
      {prefijo && (
        <span className="numero-editable__prefijo" aria-hidden="true">
          {prefijo}
        </span>
      )}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        step="1"
        value={texto}
        aria-label={etiqueta}
        onChange={(evento) => setTexto(evento.target.value)}
        onBlur={guardar}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter') evento.currentTarget.blur()
          if (evento.key === 'Escape') {
            setTexto(String(valor ?? ''))
            evento.currentTarget.blur()
          }
        }}
      />
      <span className="numero-editable__estado" role="status">
        {estado === 'guardado' && <Icono nombre="check" />}
        <span className="sr-only">
          {estado === 'guardado' ? 'Guardado' : estado === 'error' ? 'No se pudo guardar' : ''}
        </span>
      </span>
    </span>
  )
}

export const numeroSeguro = (valor) => Math.max(0, Math.round(Number(valor) || 0))

export const promoValida = (valor, precio) => {
  const promo = numeroSeguro(valor)
  if (!promo) return null
  if (promo >= numeroSeguro(precio)) throw new Error('El precio de promoción tiene que ser menor al precio')
  return promo
}
