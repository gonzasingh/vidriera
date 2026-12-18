import { CaretLeftIcon, CaretRightIcon, PauseIcon, PlayIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { esEnlaceSeguro } from '../servicios/banners'

const CADA = 6000

function Boton({ slide }) {
  const { a, muestra } = useTienda()
  if (!slide.buttonText || (!slide.link && !muestra)) return null
  if (muestra) return <span className="boton boton--banner">{slide.buttonText}</span>
  if (!esEnlaceSeguro(slide.link)) return null
  if (slide.link.startsWith('#')) {
    const bajar = () => document.querySelector(slide.link)?.scrollIntoView({ behavior: 'smooth' })
    return (
      <button type="button" className="boton boton--banner" onClick={bajar}>
        {slide.buttonText}
      </button>
    )
  }
  if (slide.link.startsWith('/')) {
    return (
      <Link className="boton boton--banner" to={a(slide.link)}>
        {slide.buttonText}
      </Link>
    )
  }
  return (
    <a className="boton boton--banner" href={slide.link} target="_blank" rel="noopener noreferrer">
      {slide.buttonText}
    </a>
  )
}

export function Lamina({ slide, titulo: Titulo = 'h2', prioridad }) {
  return (
    <article className={`lamina lamina--${slide.theme} ${slide.image ? `lamina--${slide.imageFit}` : 'lamina--sola'}`}>
      <div className="lamina__texto">
        <Titulo className="lamina__titulo">{slide.title}</Titulo>
        {slide.text && <p>{slide.text}</p>}
        <Boton slide={slide} />
      </div>
      {slide.image && (
        <div className="lamina__figura">
          <img
            src={slide.image}
            alt={slide.imageAlt}
            fetchPriority={prioridad}
            loading={prioridad === 'high' ? undefined : 'lazy'}
          />
        </div>
      )}
    </article>
  )
}

export default function Banner({ slides }) {
  const riel = useRef(null)
  const [actual, setActual] = useState(0)
  const [pausado, setPausado] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [encima, setEncima] = useState(false)
  const varios = slides.length > 1

  const ir = (n) => {
    const destino = (n + slides.length) % slides.length
    riel.current?.scrollTo({ left: riel.current.clientWidth * destino, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!varios || pausado || encima) return undefined
    const reloj = setTimeout(() => ir(actual + 1), CADA)
    return () => clearTimeout(reloj)
  })

  if (slides.length === 0) return null

  return (
    <section
      className="banner"
      aria-label="Novedades"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setEncima(true)}
      onPointerLeave={() => setEncima(false)}
      onFocus={() => setEncima(true)}
      onBlur={() => setEncima(false)}
    >
      <div
        className="banner__riel"
        ref={riel}
        onScroll={(e) => setActual(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') ir(actual + 1)
          if (e.key === 'ArrowLeft') ir(actual - 1)
        }}
      >
        {slides.map((slide, i) => (
          <div key={slide.id} className="banner__parada" inert={i !== actual}>
            <Lamina slide={slide} titulo={i === 0 ? 'h1' : 'h2'} prioridad={i === 0 ? 'high' : 'low'} />
          </div>
        ))}
      </div>
      {varios && (
        <div className="banner__controles">
          <button
            type="button"
            className="redondo redondo--chico"
            onClick={() => ir(actual - 1)}
            aria-label="Novedad anterior"
          >
            <CaretLeftIcon size={18} weight="bold" />
          </button>
          <div className="banner__puntos">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                aria-current={i === actual || undefined}
                aria-label={`Ver ${slide.title}`}
                onClick={() => ir(i)}
              />
            ))}
          </div>
          <button
            type="button"
            className="redondo redondo--chico"
            onClick={() => ir(actual + 1)}
            aria-label="Novedad siguiente"
          >
            <CaretRightIcon size={18} weight="bold" />
          </button>
          <button
            type="button"
            className="redondo redondo--chico"
            onClick={() => setPausado(!pausado)}
            aria-label={pausado ? 'Reanudar' : 'Pausar'}
          >
            {pausado ? <PlayIcon size={18} weight="fill" /> : <PauseIcon size={18} weight="fill" />}
          </button>
        </div>
      )}
    </section>
  )
}
