import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Marca from '../marca/Marca'
import { useLente } from './lente'
import './barra.css'

const SECCIONES = [
  ['panel', 'Panel'],
  ['agente', 'Agente'],
  ['planes', 'Planes'],
]

const PIEZAS = '.marca-propia, .home__secciones button, .home__ingresar, .cta, .home__menu-boton'

const ZONAS = [
  { donde: '.frente', tono: 'celeste', hasta: 0.13 },
  { donde: '.agente-home', tono: 'noche', hasta: 1 },
  { donde: '.plan--pro', tono: 'celeste', hasta: 1 },
  { donde: '.pedir', tono: 'celeste', hasta: 1 },
]

const CLARAS = '.agente-home__chat, .plan--pro .cta, .pedir form, .pedir__listo'

const caja = (el) => el.getBoundingClientRect()

const seccionALaVista = () => {
  const y = innerHeight * 0.45
  const cruza = ([id]) => {
    const el = document.getElementById(id)
    return el && caja(el).top <= y && caja(el).bottom >= y
  }
  return SECCIONES.find(cruza)?.[0] ?? ''
}

function useFondo(vidrio, alPasar) {
  useLayoutEffect(() => {
    let cuadro = 0
    const mirar = () => {
      cuadro = 0
      const nodo = vidrio.current
      if (!nodo) return
      const { top, height } = caja(nodo)
      const y = top + height / 2
      const debajo = (el, hasta = 1) => {
        const c = caja(el)
        return c.top <= y && c.top + c.height * hasta >= y ? c : null
      }
      const zonas = ZONAS.flatMap(({ donde, tono, hasta }) => {
        const el = document.querySelector(donde)
        const c = el && debajo(el, hasta)
        return c ? [{ tono, c }] : []
      })
      const claras = zonas.length ? [...document.querySelectorAll(CLARAS)].map((el) => debajo(el)).filter(Boolean) : []
      const tonos = [...nodo.querySelectorAll(PIEZAS)].map((pieza) => {
        const p = caja(pieza)
        const centro = p.left + p.width / 2
        const cubre = (c) => p.width > 0 && c.left <= centro && c.right >= centro
        const tono = claras.some(cubre) ? '' : (zonas.find(({ c }) => cubre(c))?.tono ?? '')
        pieza.toggleAttribute('data-claro', Boolean(tono))
        return tono
      })
      nodo.dataset.tono = tonos.find(Boolean) ?? ''
      alPasar(seccionALaVista())
    }
    const pedir = () => {
      cuadro ||= requestAnimationFrame(mirar)
    }
    mirar()
    const observador = new ResizeObserver(pedir)
    observador.observe(document.body)
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    return () => {
      cancelAnimationFrame(cuadro)
      observador.disconnect()
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
    }
  }, [vidrio, alPasar])
}

function Secciones({ actual, onBajar }) {
  const [tocada, setTocada] = useState('')
  const nav = useRef(null)
  const gota = useRef(null)
  const destino = tocada || actual

  useLayoutEffect(() => {
    const el = gota.current
    const ubicar = () => {
      const boton = nav.current.querySelector(`[data-seccion='${destino}']`)
      if (!boton?.offsetWidth) return el.removeAttribute('data-visible')
      const izq = boton.offsetLeft
      const antes = parseFloat(el.style.getPropertyValue('--izq')) || 0
      el.dataset.sentido = !el.hasAttribute('data-visible') ? 'quieta' : izq >= antes ? 'derecha' : 'izquierda'
      el.style.setProperty('--izq', `${izq}px`)
      el.style.setProperty('--der', `${nav.current.offsetWidth - izq - boton.offsetWidth}px`)
      return el.setAttribute('data-visible', '')
    }
    ubicar()
    const observador = new ResizeObserver(ubicar)
    observador.observe(nav.current)
    return () => observador.disconnect()
  }, [destino])

  return (
    <nav aria-label="Secciones" className="home__secciones" ref={nav} onPointerLeave={() => setTocada('')}>
      <span className="home__gota" ref={gota} aria-hidden="true" />
      {SECCIONES.map(([seccion, texto]) => (
        <button
          key={seccion}
          type="button"
          data-seccion={seccion}
          aria-current={seccion === actual || undefined}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setTocada(seccion)}
          onClick={() => onBajar(seccion)}
        >
          {texto}
        </button>
      ))}
    </nav>
  )
}

export default function Barra({ onBajar, onPedir }) {
  const [abierta, setAbierta] = useState(false)
  const [actual, setActual] = useState('')
  const id = useId()
  const raiz = useRef(null)
  const vidrio = useRef(null)
  const boton = useRef(null)
  useFondo(vidrio, setActual)
  useLente(vidrio)

  useEffect(() => {
    if (!abierta) return undefined
    const ancho = matchMedia('(min-width: 900px)')
    const tecla = (e) => {
      if (e.key !== 'Escape') return
      setAbierta(false)
      boton.current?.focus()
    }
    const fuera = (e) => !raiz.current?.contains(e.target) && setAbierta(false)
    const cambio = () => ancho.matches && setAbierta(false)
    document.addEventListener('keydown', tecla)
    document.addEventListener('pointerdown', fuera)
    ancho.addEventListener('change', cambio)
    return () => {
      document.removeEventListener('keydown', tecla)
      document.removeEventListener('pointerdown', fuera)
      ancho.removeEventListener('change', cambio)
    }
  }, [abierta])

  const ir = (accion) => () => {
    setAbierta(false)
    accion()
  }

  return (
    <header className="home__barra" ref={raiz}>
      <div className="home__vidrio" ref={vidrio}>
        <Marca tam={40} />
        <Secciones actual={actual} onBajar={onBajar} />
        <div className="home__barra-acciones">
          <Link to="/ingresar" className="home__ingresar">
            Ingresar
          </Link>
          <button type="button" className="cta cta--chica" onClick={onPedir}>
            Pedir mi tienda
          </button>
          <button
            ref={boton}
            type="button"
            className="home__menu-boton"
            aria-expanded={abierta}
            aria-controls={id}
            aria-label={abierta ? 'Cerrar el menú' : 'Abrir el menú'}
            onClick={() => setAbierta((a) => !a)}
          >
            <span />
            <span />
          </button>
        </div>
      </div>
      <div className="home__menu" id={id} data-abierto={abierta || undefined} inert={!abierta}>
        <nav aria-label="Menú">
          {SECCIONES.map(([seccion, texto]) => (
            <button key={seccion} type="button" onClick={ir(() => onBajar(seccion))}>
              {texto}
            </button>
          ))}
          <Link to="/ingresar" onClick={() => setAbierta(false)}>
            Ingresar
          </Link>
        </nav>
        <button type="button" className="cta" onClick={ir(onPedir)}>
          Pedir mi tienda
        </button>
      </div>
    </header>
  )
}
