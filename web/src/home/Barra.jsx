import { ListIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Marca from '../marca/Marca'
import { irArriba } from '../utiles/arriba'

const SECCIONES = [
  ['panel', 'Panel'],
  ['agente', 'Agente'],
  ['planes', 'Planes'],
]

export default function Barra({ onBajar, onPedir }) {
  const [abierta, setAbierta] = useState(false)
  const id = useId()
  const raiz = useRef(null)
  const boton = useRef(null)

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
    <header className="home__barra" ref={raiz} data-abierta={abierta || undefined}>
      <a
        href="/"
        className="home__marca"
        onClick={(e) => {
          setAbierta(false)
          irArriba(e)
        }}
      >
        <Marca tam={40} />
      </a>
      <nav aria-label="Secciones" className="home__secciones">
        {SECCIONES.map(([seccion, texto]) => (
          <button key={seccion} type="button" onClick={() => onBajar(seccion)}>
            {texto}
          </button>
        ))}
      </nav>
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
          {abierta ? <XIcon size={24} weight="bold" /> : <ListIcon size={24} weight="bold" />}
        </button>
      </div>
      <div className="home__menu" id={id} hidden={!abierta}>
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
