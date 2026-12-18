import { ArrowRightIcon, CheckIcon, SealCheckIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import { muestra } from '../demo/datos'
import Marca from '../marca/Marca'
import { CONTACTO, MARCA } from '../marca/contacto'
import { ES_DEMO, ID_EJEMPLO } from '../modo'
import { mensajeDeError } from '../utiles/errores'
import { pedirTienda } from '../servicios/tienda'
import '../tienda'
import Muestra from '../tienda/Muestra'
import { mensajePedido } from '../../../compartido/pedidos.js'
import { DIAS_PRUEBA, PLANES, precioTexto } from '../../../compartido/planes.js'
import { calcularPrecios, formatearPrecio } from '../../../compartido/precios.js'
import { linkWhatsApp } from '../../../compartido/telefono.js'
import { ESTILOS, PALETAS, RUBROS } from '../../../compartido/tienda.js'
import caja from './capturas/caja.webp'
import cajaCelular from './capturas/caja-celular.webp'
import stock from './capturas/stock.webp'
import stockCelular from './capturas/stock-celular.webp'
import ventas from './capturas/ventas.webp'
import ventasCelular from './capturas/ventas-celular.webp'
import buzo from '../demo/fotos/buzo-verde.webp'
import campera from '../demo/fotos/campera-oversize.webp'
import gorra from '../demo/fotos/gorra.webp'
import Charlas from './Charlas'
import './home.css'

const ORDEN = { ejemplo: { nombre: 'Algarrobo', colores: muestra.tienda.colores }, ...PALETAS }

function Salto({ a, children, ...resto }) {
  return ES_DEMO ? (
    <Link to={a} {...resto}>
      {children}
    </Link>
  ) : (
    <a href={a} {...resto}>
      {children}
    </a>
  )
}

const bajar = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

function Escala({ ancho, className, children }) {
  const caja = useRef(null)
  useLayoutEffect(() => {
    const el = caja.current
    const ajustar = () => el.clientWidth && el.style.setProperty('--escala', el.clientWidth / ancho)
    ajustar()
    const observador = new ResizeObserver(ajustar)
    observador.observe(el)
    return () => observador.disconnect()
  }, [ancho])
  return (
    <div className={`escala ${className}`} ref={caja} style={{ '--ancho': `${ancho}px` }}>
      {children}
    </div>
  )
}

function Probador() {
  const [estilo, setEstilo] = useState('material')
  const [paleta, setPaleta] = useState('ejemplo')
  const tienda = { ...muestra.tienda, estilo, colores: ORDEN[paleta].colores }
  const vista = { tienda, categorias: muestra.categorias, productos: muestra.productos, banner: muestra.banners[0] }
  const escena = useRef(null)
  const cambiar = (accion) => {
    const el = escena.current
    if (!el?.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return accion()
    el.startViewTransition(() => flushSync(accion)).ready.catch(() => {})
  }
  return (
    <div className="probador">
      <div className="probador__controles">
        <fieldset className="probador__estilos">
          <legend>Estilo</legend>
          <div className="probador__opciones">
            {Object.entries(ESTILOS).map(([id, e]) => (
              <label key={id}>
                <input
                  type="radio"
                  name="estilo-home"
                  value={id}
                  checked={estilo === id}
                  onChange={() => cambiar(() => setEstilo(id))}
                />
                <b>{e.nombre.replace(' Expressive', '')}</b>
                <span>{e.detalle}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="probador__paletas">
          <legend>Colores</legend>
          <div className="probador__opciones">
            {Object.entries(ORDEN).map(([id, p]) => (
              <label key={id}>
                <input
                  type="radio"
                  name="paleta-home"
                  value={id}
                  checked={paleta === id}
                  onChange={() => cambiar(() => setPaleta(id))}
                />
                <span
                  aria-hidden="true"
                  style={{
                    background: `conic-gradient(from 225deg, ${p.colores.principal} 0 50%, ${p.colores.secundario} 0 75%, ${p.colores.acento} 0)`,
                  }}
                />
                {p.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        <Salto a={`/${ID_EJEMPLO}`} className="probador__abrir">
          Abrir la tienda de ejemplo
          <ArrowRightIcon size={18} weight="bold" />
        </Salto>
      </div>
      <div className="probador__escena" ref={escena}>
        <div className="navegador">
          <div className="navegador__barra" aria-hidden="true">
            <span className="navegador__puntos" />
            <span className="navegador__url">
              {window.location.host}/{ID_EJEMPLO}
            </span>
          </div>
          <Escala ancho={1200} className="navegador__vista">
            <Muestra {...vista} cantidad={8} />
          </Escala>
        </div>
        <div className="probador__celular" aria-hidden="true">
          <Escala ancho={375} className="probador__celular-pantalla">
            <Muestra {...vista} />
          </Escala>
        </div>
      </div>
    </div>
  )
}

const COMPRA = (() => {
  const [campera, medias] = [muestra.productos[0], muestra.productos[11]]
  const { lines, subtotal, discount, totalPrice } = calcularPrecios([
    { ...campera, quantity: 1, selection: [{ label: 'Talle', value: 'M' }] },
    { ...medias, quantity: 2, selection: [] },
  ])
  const comprador = {
    name: 'Rocío Albornoz',
    phone: '383 455-2190',
    address: 'San Martín 742',
    city: 'Catamarca',
    notes: '',
  }
  return {
    comprador: comprador.name,
    unidades: lines.reduce((n, l) => n + l.quantity, 0),
    total: totalPrice,
    texto: mensajePedido({
      tienda: muestra.tienda,
      id: 'K7QF2M',
      comprador,
      lineas: lines,
      subtotal,
      descuento: discount,
      total: totalPrice,
    }),
  }
})()

function ConNegritas({ texto }) {
  return texto.split(/\*([^*]+)\*/).map((parte, i) => (i % 2 ? <b key={i}>{parte}</b> : parte))
}

function Vitrina() {
  return (
    <section className="vitrina" id="estilos">
      <header className="vitrina__cabeza">
        <h2>Probala antes de pedirla</h2>
        <p>Elegí un estilo y unos colores, y mirá cómo cambia la tienda de ejemplo.</p>
      </header>
      <div className="vitrina__grilla">
        <div className="baldosa baldosa--probador">
          <Probador />
        </div>
        <div className="baldosa baldosa--pedido">
          <div className="baldosa__texto">
            <h3>El pedido te llega escrito</h3>
            <p>
              Tu cliente elige, carga sus datos y toca un botón. A tu WhatsApp llega esto, con el stock ya reservado.
              Vos coordinás el pago y el envío.
            </p>
            <ul>
              {[
                'Se puede comprar sin crear una cuenta',
                'El total se calcula con tus precios, no se puede alterar',
                'Si se agota, no se vende de más',
                'Precio por mayor desde la cantidad que vos pongas',
              ].map((x) => (
                <li key={x}>
                  <CheckIcon size={18} weight="bold" />
                  {x}
                </li>
              ))}
            </ul>
          </div>
          <div className="baldosa__chat">
            <p>
              <ConNegritas texto={COMPRA.texto} />
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

const PANTALLAS = [
  {
    id: 'ventas',
    nombre: 'Ventas',
    compu: ventas,
    celular: ventasCelular,
    detalle: 'Confirmás pedidos, cobrás en partes y ves quién te debe.',
  },
  {
    id: 'stock',
    nombre: 'Stock',
    compu: stock,
    celular: stockCelular,
    detalle: 'Precio, costo y unidades en una tabla. Cambiás un número y ya se ve en la tienda.',
  },
  {
    id: 'caja',
    nombre: 'Caja',
    compu: caja,
    celular: cajaCelular,
    detalle: 'Lo que debería haber en efectivo y en la cuenta contra lo que hay de verdad.',
  },
]

function PanelHome() {
  const [actual, setActual] = useState('ventas')
  const pantalla = PANTALLAS.find((p) => p.id === actual)
  return (
    <section className="panel-home" id="panel">
      <div className="panel-home__cabeza">
        <h2>Lo manejás desde el celular</h2>
        <p>Fotos, precios, banners, categorías, logo y colores. Sin llamar a nadie para cambiar un precio.</p>
        <div className="panel-home__botones" role="tablist" aria-label="Pantallas del panel">
          {PANTALLAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={actual === p.id}
              aria-controls="pantalla-panel"
              onClick={() => setActual(p.id)}
            >
              {p.nombre}
            </button>
          ))}
        </div>
      </div>
      <figure id="pantalla-panel" role="tabpanel">
        <figcaption>
          {pantalla.detalle}{' '}
          <Salto a={`/${ID_EJEMPLO}/panel`}>
            Probar el panel
            <ArrowRightIcon size={18} weight="bold" />
          </Salto>
        </figcaption>
        <div className="panel-home__escena" key={actual}>
          <img className="panel-home__compu" src={pantalla.compu} width="1600" height="1025" loading="lazy" alt="" />
          <img
            className="panel-home__celular"
            src={pantalla.celular}
            width="780"
            height="1500"
            loading="lazy"
            alt={`Pantalla de ${pantalla.nombre.toLowerCase()} del panel en el celular`}
          />
        </div>
      </figure>
    </section>
  )
}

const LISTAS = {
  basico: [
    'Tienda con tu link y tu logo',
    'Los tres estilos y tus cuatro colores',
    'Productos, fotos y banners sin tope',
    'Pedidos cerrados por WhatsApp',
    'Ventas, stock y caja',
    'Te ayudamos desde adentro del panel',
  ],
  pro: [
    'Todo lo del Básico',
    'Agente con Gemini en tu WhatsApp',
    'Responde con tu catálogo y tu stock',
    'Entiende fotos y audios',
    'Seguimiento automático',
    'Pasa a una persona con el resumen',
    'Tablero de oportunidades',
  ],
}

function Planes({ onElegir }) {
  return (
    <section className="planes-home" id="planes">
      <h2>Dos planes y {DIAS_PRUEBA} días para probar</h2>
      <p className="planes-home__nota">La prueba trae todo lo del Pro. Al terminar elegís, o la dejás.</p>
      <div className="planes-home__lista">
        {Object.entries(PLANES).map(([id, plan]) => (
          <article key={id} className={`plan plan--${id}`}>
            <h3>{plan.nombre}</h3>
            <p className="plan__precio">
              {precioTexto(plan.precio)}
              {plan.precio && <small> por mes</small>}
            </p>
            <ul>
              {LISTAS[id].map((x) => (
                <li key={x}>
                  <CheckIcon size={20} weight="bold" />
                  {x}
                </li>
              ))}
            </ul>
            <button type="button" className="cta" onClick={() => onElegir(id)}>
              Quiero el {plan.nombre}
            </button>
          </article>
        ))}
      </div>
    </section>
  )
}

const PREGUNTAS = [
  [
    '¿Cobran los pagos por la página?',
    'No. El cliente confirma el pedido y te escribe por WhatsApp. Vos le pasás el alias, el link de pago o lo que uses siempre. La plata nunca pasa por nosotros.',
  ],
  [
    '¿Qué necesito para el agente?',
    'Una clave de Gemini, que se saca gratis en Google AI Studio, y el WhatsApp de la tienda. El nivel gratuito de Gemini tiene límites de uso. Si tu tienda recibe muchos mensajes, Google cobra lo que pase de ahí, directo en tu cuenta.',
  ],
  [
    '¿El agente puede inventar un precio?',
    'Responde con lo que cargaste. Antes de mandar un mensaje comprueba que cada precio exista en tu catálogo. Si no lo encuentra, te pasa la conversación.',
  ],
  [
    '¿Puedo contestar yo?',
    'Sí. Apenas respondés desde el panel, el agente se corre de esa charla hasta que se la devolvés.',
  ],
  [
    '¿WhatsApp me puede bloquear el número?',
    'Conectado con código QR, puede pasar: no es la vía oficial y Meta bloquea números que mandan muchos mensajes. Conviene un número dedicado. También se puede usar la API oficial, que Meta cobra aparte.',
  ],
  [
    '¿Quién ve mis datos?',
    'Vos con tu usuario, y nosotros para darte asistencia. Ningún otro cliente puede entrar a tu tienda.',
  ],
]

function Preguntas() {
  return (
    <section className="preguntas-home">
      <h2>Lo que suelen preguntar</h2>
      <div>
        {PREGUNTAS.map(([p, r]) => (
          <details key={p} name="preguntas">
            <summary>{p}</summary>
            <p>{r}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

const VACIO = { nombre: '', negocio: '', telefono: '', rubro: 'indumentaria', mensaje: '', sitio: '' }

function Pedir({ plan, setPlan }) {
  const [datos, setDatos] = useState(VACIO)
  const [estado, setEstado] = useState({ ocupado: false, error: '', listo: false })
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }))

  const enviar = async (e) => {
    e.preventDefault()
    setEstado({ ocupado: true, error: '', listo: false })
    try {
      await pedirTienda({ ...datos, plan })
      setEstado({ ocupado: false, error: '', listo: true })
      setDatos(VACIO)
    } catch (err) {
      setEstado({ ocupado: false, error: mensajeDeError(err), listo: false })
    }
  }

  return (
    <section className="pedir" id="pedir">
      <div className="pedir__texto">
        <h2>Contanos qué vendés</h2>
        <p>Te escribimos por WhatsApp, armamos la tienda con las categorías de tu rubro y te pasamos el acceso.</p>
        {CONTACTO.whatsapp && (
          <a
            href={linkWhatsApp(CONTACTO.whatsapp, `Hola, quiero una tienda en ${MARCA}.`)}
            target="_blank"
            rel="noopener noreferrer"
          >
            O escribinos directo
          </a>
        )}
      </div>
      {estado.listo ? (
        <div className="pedir__listo" role="status">
          <h3>Recibimos tu pedido</h3>
          <p>Te escribimos al WhatsApp que dejaste.</p>
          <Salto a={`/${ID_EJEMPLO}`} className="cta">
            Mirar la tienda de ejemplo
          </Salto>
        </div>
      ) : (
        <form onSubmit={enviar}>
          <label>
            Tu nombre
            <input required maxLength={80} autoComplete="name" value={datos.nombre} onChange={cambiar('nombre')} />
          </label>
          <label>
            Tu negocio
            <input
              required
              maxLength={80}
              autoComplete="organization"
              value={datos.negocio}
              onChange={cambiar('negocio')}
            />
          </label>
          <label>
            WhatsApp, con código de área
            <input
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={30}
              value={datos.telefono}
              onChange={cambiar('telefono')}
            />
          </label>
          <label>
            Rubro
            <select value={datos.rubro} onChange={cambiar('rubro')}>
              {Object.entries(RUBROS).map(([id, r]) => (
                <option key={id} value={id}>
                  {r.titulo}
                </option>
              ))}
            </select>
          </label>
          <label>
            Plan
            <select value={plan} onChange={(e) => setPlan(e.target.value)}>
              <option value="">Todavía no sé</option>
              {Object.entries(PLANES).map(([id, p]) => (
                <option key={id} value={id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="pedir__ancho">
            Algo más (opcional)
            <textarea rows={3} maxLength={300} value={datos.mensaje} onChange={cambiar('mensaje')} />
          </label>
          <input
            className="sr-only"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={datos.sitio}
            onChange={cambiar('sitio')}
          />
          {estado.error && (
            <p className="pedir__error" role="alert">
              {estado.error}
            </p>
          )}
          <button className="cta" disabled={estado.ocupado}>
            {estado.ocupado ? 'Enviando…' : 'Pedir mi tienda'}
          </button>
        </form>
      )}
    </section>
  )
}

export default function Home() {
  const [plan, setPlan] = useState('')
  const raiz = useRef(null)

  useLayoutEffect(() => {
    document.title = `${MARCA}: tu tienda online con cierre por WhatsApp`
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#1d3fbb')
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const elegir = (id) => {
    setPlan(id)
    bajar('pedir')
  }

  return (
    <div className="home" ref={raiz}>
      <header className="home__barra">
        <Marca tam={36} />
        <nav aria-label="Secciones">
          <button type="button" onClick={() => bajar('panel')}>
            Panel
          </button>
          <button type="button" onClick={() => bajar('agente')}>
            Agente
          </button>
          <button type="button" onClick={() => bajar('planes')}>
            Planes
          </button>
        </nav>
        <div className="home__barra-acciones">
          <Link to="/ingresar">Ingresar</Link>
          <button type="button" className="cta cta--chica" onClick={() => elegir('')}>
            Pedir mi tienda
          </button>
        </div>
      </header>
      <main>
        <section className="frente">
          <div className="frente__texto">
            <h1>
              Tu tienda online, con el cierre por <span className="frente__sello">WhatsApp</span>
            </h1>
            <p>Elegís el estilo y los colores, cargás tus productos y cada compra te llega armada al chat.</p>
            <div className="frente__bandeja">
              <button type="button" className="cta" onClick={() => elegir('')}>
                Pedir mi tienda
                <ArrowRightIcon size={18} weight="bold" />
              </button>
              <Salto a={`/${ID_EJEMPLO}`} className="cta cta--suave">
                Ver el ejemplo
              </Salto>
            </div>
          </div>
          <div className="frente__lado frente__lado--izq" aria-hidden="true">
            <figure className="frente__foto">
              <img src={campera} width="560" height="560" alt="" fetchPriority="high" />
            </figure>
            <div className="ficha ficha--pedido">
              <span className="ficha__icono">
                <WhatsappLogoIcon size={22} weight="fill" />
              </span>
              <span>
                <b>Pedido nuevo</b>
                {COMPRA.comprador}, {COMPRA.unidades} productos
              </span>
              <strong>{formatearPrecio(COMPRA.total)}</strong>
            </div>
          </div>
          <div className="frente__lado frente__lado--der" aria-hidden="true">
            <figure className="frente__foto">
              <img src={buzo} width="560" height="560" alt="" fetchPriority="high" />
            </figure>
            <figure className="frente__foto frente__foto--chica">
              <img src={gorra} width="560" height="560" alt="" />
            </figure>
            <div className="ficha ficha--stock">
              <SealCheckIcon size={20} weight="fill" />
              Stock reservado
            </div>
          </div>
        </section>
        <Vitrina />
        <PanelHome />
        <Charlas />
        <Planes onElegir={elegir} />
        <Preguntas />
        <Pedir plan={plan} setPlan={setPlan} />
      </main>
      <footer className="home__pie">
        <Marca tam={34} />
        <nav aria-label="Legales">
          <Link to="/terminos">Términos</Link>
          <Link to="/privacidad">Privacidad</Link>
          <Link to="/ingresar">Ingresar</Link>
          {CONTACTO.email && <a href={`mailto:${CONTACTO.email}`}>{CONTACTO.email}</a>}
        </nav>
      </footer>
    </div>
  )
}
