import { useEffect, useRef, useState } from 'react'
import { muestra } from '../demo/datos'
import { formatearPrecio } from '../../../compartido/precios.js'

const producto = (id) => muestra.productos.find((p) => p.id === id)
const ficha = (id) => ({
  de: 'agente',
  foto: producto(id).img,
  texto: `${producto(id).name}: ${formatearPrecio(producto(id).price)}`,
})

const CASOS = [
  {
    id: 'entiende',
    titulo: 'Entiende lo que le escriben',
    detalle: 'Contesta sin menús, con el precio, los talles y el stock que tenés cargados.',
    etapa: 'Interesado',
    charla: [
      { de: 'cliente', texto: '¿Tienen camperas oversize?' },
      { de: 'agente', texto: 'Sí, en camel con cuello de corderito. Sale $ 89.000 y hay de S a XL. ¿Qué talle usás?' },
      ficha('1'),
    ],
  },
  {
    id: 'foto',
    titulo: 'Mira las fotos que le mandan',
    detalle: 'Describe lo que ve y busca lo más parecido en tu catálogo.',
    etapa: 'Interesado',
    charla: [
      { de: 'cliente', foto: producto('3').img, texto: '¿Tienen algo parecido?' },
      { de: 'agente', texto: 'Tenemos una muy parecida, la running con vivos reflectivos. Quedan 3.' },
      ficha('3'),
    ],
  },
  {
    id: 'sigue',
    titulo: 'Vuelve a escribir',
    detalle: 'A quien lo está pensando le escribe después, en el horario y las veces que vos digas.',
    etapa: 'Seguimiento',
    charla: [
      { de: 'cliente', texto: 'Lo voy a pensar' },
      { de: 'agente', texto: 'Dale, sin apuro. Te la dejo anotada.' },
      { tiempo: 'Al otro día' },
      { de: 'agente', texto: 'Hola Agustina, ¿pudiste pensar lo de la campera? En M todavía hay.' },
    ],
  },
  {
    id: 'deriva',
    titulo: 'Te pasa la venta grande',
    detalle: 'Reconoce cuándo hace falta una persona y te manda el resumen, así no vuelve a preguntar.',
    etapa: 'Necesita una persona',
    charla: [
      { de: 'cliente', texto: 'Necesito 200 remeras con nuestro logo para el 20' },
      { de: 'agente', texto: 'Para esa cantidad te paso con alguien del equipo que arma precios especiales.' },
      { aviso: 'Estudio Pucará necesita una persona. 200 remeras con logo, talles M y L, para el 20.' },
    ],
  },
]

const CADA = 1100

export default function Charlas() {
  const [actual, setActual] = useState('entiende')
  const [vistos, setVistos] = useState(0)
  const [aLaVista, setALaVista] = useState(false)
  const caja = useRef(null)
  const caso = CASOS.find((c) => c.id === actual)

  useEffect(() => {
    const observador = new IntersectionObserver(([e]) => e.isIntersecting && setALaVista(true), { threshold: 0.35 })
    observador.observe(caja.current)
    return () => observador.disconnect()
  }, [])

  useEffect(() => {
    if (!aLaVista) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVistos(caso.charla.length)
      return undefined
    }
    if (vistos >= caso.charla.length) return undefined
    const reloj = setTimeout(() => setVistos((v) => v + 1), vistos === 0 ? 250 : CADA)
    return () => clearTimeout(reloj)
  }, [aLaVista, vistos, caso])

  const elegir = (id) => {
    setActual(id)
    setVistos(0)
    caja.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  return (
    <section className="agente-home" id="agente">
      <div className="agente-home__texto">
        <h2>Con el Pro, alguien contesta siempre</h2>
        <p>
          Conectás tu Gemini y tu WhatsApp. El agente atiende, ordena las oportunidades y cierra pedidos con tu
          catálogo.
        </p>
        <div className="casos" role="tablist" aria-label="Qué hace el agente">
          {CASOS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === actual}
              aria-controls="charla-home"
              onClick={() => elegir(c.id)}
            >
              <b>{c.titulo}</b>
              <span>{c.detalle}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="agente-home__chat" id="charla-home" role="tabpanel" ref={caja}>
        <p className="agente-home__etapa" data-lista={vistos >= caso.charla.length || undefined}>
          {caso.etapa}
        </p>
        {caso.charla.map((m, i) => {
          const visible = i < vistos || undefined
          if (m.tiempo) {
            return (
              <p key={`${actual}-${i}`} className="globo-tiempo" data-visible={visible}>
                {m.tiempo}
              </p>
            )
          }
          if (m.aviso) {
            return (
              <p key={`${actual}-${i}`} className="globo-aviso" data-visible={visible}>
                {m.aviso}
              </p>
            )
          }
          return (
            <div key={`${actual}-${i}`} className={`globo globo--${m.de}`} data-visible={visible}>
              {m.foto && <img src={m.foto} alt="" />}
              <p>{m.texto}</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}
