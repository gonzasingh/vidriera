import { ArrowRightIcon, SealCheckIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { formatearPrecio } from '../../../compartido/precios.js'
import campera from './fotos/campera.webp'
import gorra from './fotos/gorra.webp'
import persona from './fotos/persona.webp'
import bolsa from './vidrio/bolsa.webp'
import burbuja from './vidrio/burbuja.webp'
import carrito from './vidrio/carrito.webp'
import corazon from './vidrio/corazon.webp'
import estrella from './vidrio/estrella.webp'
import './frente.css'

const VIDRIOS = [
  { id: 'bolsa', src: bolsa, p: 0.55, orden: 4 },
  { id: 'burbuja', src: burbuja, p: 0.35, orden: 2 },
  { id: 'estrella', src: estrella, p: 0.45, orden: 3 },
  { id: 'corazon', src: corazon, p: 1.15, orden: 6 },
  { id: 'carrito', src: carrito, p: 0.95, orden: 5 },
]

const MOVIMIENTO = '(prefers-reduced-motion: reduce)'

function useProfundidad(ref) {
  useEffect(() => {
    const el = ref.current
    const quieto = matchMedia(MOVIMIENTO)
    if (!el || quieto.matches) return undefined
    let objetivo = { x: 0, y: 0 }
    let actual = { x: 0, y: 0 }
    let bajada = 0
    let cuadro = 0
    let visible = true

    const pintar = () => {
      cuadro = 0
      actual = {
        x: actual.x + (objetivo.x - actual.x) * 0.07,
        y: actual.y + (objetivo.y - actual.y) * 0.07,
      }
      el.style.setProperty('--mx', actual.x.toFixed(4))
      el.style.setProperty('--my', actual.y.toFixed(4))
      el.style.setProperty('--sy', bajada.toFixed(1))
      if (Math.abs(objetivo.x - actual.x) + Math.abs(objetivo.y - actual.y) > 0.002) pedir()
    }
    const pedir = () => {
      if (!cuadro && visible) cuadro = requestAnimationFrame(pintar)
    }
    const mover = (e) => {
      if (e.pointerType !== 'mouse') return
      const caja = el.getBoundingClientRect()
      objetivo = {
        x: Math.max(-1, Math.min(1, ((e.clientX - caja.left) / caja.width - 0.5) * 2)),
        y: Math.max(-1, Math.min(1, ((e.clientY - caja.top) / caja.height - 0.5) * 2)),
      }
      pedir()
    }
    const bajar = () => {
      bajada = Math.min(window.scrollY, el.offsetHeight)
      pedir()
    }
    const observador = new IntersectionObserver(([entrada]) => {
      visible = entrada.isIntersecting
      if (visible) pedir()
    })
    observador.observe(el)
    window.addEventListener('pointermove', mover, { passive: true })
    window.addEventListener('scroll', bajar, { passive: true })
    bajar()
    return () => {
      cancelAnimationFrame(cuadro)
      observador.disconnect()
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('scroll', bajar)
    }
  }, [ref])
}

function Capa({ nombre, p, orden, children }) {
  return (
    <div className={`capa capa--${nombre}`} style={{ '--p': p, '--orden': orden }}>
      <div className="capa__entrada">{children}</div>
    </div>
  )
}

export default function Frente({ compra, onPedir, ejemplo }) {
  const escena = useRef(null)
  useProfundidad(escena)

  return (
    <section className="frente" ref={escena}>
      <div className="frente__cielo" aria-hidden="true" />
      <div className="frente__vidrios" aria-hidden="true">
        {VIDRIOS.map((v) => (
          <Capa key={v.id} nombre={v.id} p={v.p} orden={v.orden}>
            <img className="vidrio" src={v.src} alt="" decoding="async" />
          </Capa>
        ))}
      </div>
      <div className="frente__texto">
        <h1>
          <span className="frente__linea">Tu tienda online,</span> <span className="frente__linea">con el cierre</span>{' '}
          <span className="frente__sello">
            <span className="sr-only">por WhatsApp</span>
            <svg viewBox="-25 -96 668 140" aria-hidden="true">
              <text>por WhatsApp</text>
            </svg>
          </span>
        </h1>
        <p>Elegís el estilo y los colores, cargás tus productos y cada compra te llega armada al chat.</p>
        <div className="frente__bandeja">
          <button type="button" className="cta" onClick={onPedir}>
            Pedir mi tienda
            <ArrowRightIcon size={20} weight="bold" />
          </button>
          {ejemplo}
        </div>
      </div>
      <div className="frente__fotos" aria-hidden="true">
        <Capa nombre="campera" p={0.7} orden={3}>
          <figure className="foto-vidrio">
            <img src={campera} width="480" height="496" alt="" fetchPriority="high" />
          </figure>
        </Capa>
        <Capa nombre="persona" p={0.6} orden={4}>
          <figure className="foto-vidrio">
            <img src={persona} width="480" height="496" alt="" fetchPriority="high" />
          </figure>
        </Capa>
        <Capa nombre="gorra" p={0.85} orden={5}>
          <figure className="foto-vidrio foto-vidrio--chica">
            <img src={gorra} width="260" height="268" alt="" />
          </figure>
        </Capa>
        <Capa nombre="stock" p={0.5} orden={7}>
          <div className="ficha ficha--stock">
            <SealCheckIcon size={22} weight="fill" />
            Stock reservado
          </div>
        </Capa>
        <Capa nombre="pedido" p={0.4} orden={8}>
          <div className="ficha ficha--pedido">
            <span className="ficha__icono">
              <WhatsappLogoIcon size={24} weight="fill" />
            </span>
            <span className="ficha__texto">
              <b>Pedido nuevo</b>
              {compra.comprador}, {compra.unidades} productos
            </span>
            <strong>{formatearPrecio(compra.total)}</strong>
          </div>
        </Capa>
      </div>
    </section>
  )
}
