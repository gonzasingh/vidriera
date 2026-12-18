import { ArrowLeftIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { useEffect, useId, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useCart } from '../contexto/Carrito'
import { useTienda } from '../contexto/Tienda'
import { getFotos, getProductById } from '../servicios/products'
import { urlWhatsapp } from '../utiles/whatsapp'
import { enPromo, formatearPrecio, precioDeVenta, precioPorMayor } from '../../../compartido/precios.js'
import Contador from './Contador'
import NoEncontrado from './NoEncontrado'
import { Foto } from './TarjetaProducto'

function Galeria({ producto }) {
  const [fotos, setFotos] = useState([])
  const [elegida, setElegida] = useState(0)

  useEffect(() => {
    let sigue = true
    setElegida(0)
    setFotos([])
    if (producto.fotos > 0)
      getFotos(producto.id).then(
        (lista) => sigue && setFotos(lista),
        () => {},
      )
    return () => {
      sigue = false
    }
  }, [producto.id, producto.fotos])

  const actual = fotos[elegida] ?? producto.img
  return (
    <div className="galeria">
      <div className="galeria__grande">
        {actual ? <img src={actual} alt={producto.name} /> : <Foto producto={producto} />}
      </div>
      {fotos.length > 1 && (
        <div className="galeria__chicas">
          {fotos.map((foto, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === elegida}
              aria-label={`Ver foto ${i + 1}`}
              onClick={() => setElegida(i)}
            >
              <img src={foto} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Opcion({ opcion, valor, onElegir }) {
  const nombre = useId()
  return (
    <fieldset className="opcion" data-opcion={opcion.id}>
      <legend>{opcion.label}</legend>
      <div className="opcion__valores">
        {opcion.choices.map((c) => (
          <label key={c}>
            <input type="radio" name={nombre} value={c} checked={valor === c} onChange={() => onElegir(c)} />
            <span>{c}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Ficha({ producto }) {
  const { tienda, menu, a } = useTienda()
  const { addItem, getQuantity } = useCart()
  const [elecciones, setElecciones] = useState({})
  const [cantidad, setCantidad] = useState(1)
  const [agregado, setAgregado] = useState(null)
  const [intento, setIntento] = useState(false)

  const enCarrito = getQuantity(producto.id)
  const disponible = producto.stock - enCarrito
  const faltan = producto.options.filter((o) => !elecciones[o.id])
  const unidades = Math.min(cantidad, Math.max(1, disponible))

  const agregar = () => {
    if (faltan.length > 0) {
      setIntento(true)
      const primera = document.querySelector(`[data-opcion="${CSS.escape(faltan[0].id)}"]`)
      const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
      primera?.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'center' })
      primera?.querySelector('input')?.focus({ preventScroll: true })
      return
    }
    const selection = producto.options.map((o) => ({ label: o.label, value: elecciones[o.id] }))
    addItem({ ...producto, selection }, unidades)
    setAgregado({ cantidad: unidades, detalle: selection.map((s) => s.value).join(', ') })
    setCantidad(1)
    setIntento(false)
  }

  const consulta = `Hola, ${tienda.nombre}. Quería consultar por ${producto.name}.`

  return (
    <div className="detalle__datos">
      <Link className="volver" to={a(menu.nombreDe(producto.category) ? `/categoria/${producto.category}` : '')}>
        <ArrowLeftIcon size={18} />
        {menu.nombreDe(producto.category) || 'Productos'}
      </Link>
      <h1>{producto.name}</h1>
      <p className="detalle__precio">
        {formatearPrecio(precioDeVenta(producto))}
        {enPromo(producto) && (
          <del>
            <span className="oculto">Antes: </span>
            {formatearPrecio(producto.price)}
          </del>
        )}
      </p>
      {enPromo(producto) && (
        <p className="detalle__ahorro">Ahorrás {formatearPrecio(producto.price - producto.promo)}</p>
      )}
      {precioPorMayor(producto) && (
        <p className="detalle__mayor">
          {formatearPrecio(precioPorMayor(producto))} cada una llevando {tienda.compra.pack} iguales
        </p>
      )}
      {producto.description && <p className="detalle__descripcion">{producto.description}</p>}

      {producto.stock <= 0 ? (
        <p className="nota nota--fuerte">Sin stock por ahora.</p>
      ) : agregado ? (
        <div className="agregado" role="status">
          <p>
            Agregaste {agregado.cantidad} {agregado.cantidad === 1 ? 'unidad' : 'unidades'}
            {agregado.detalle && ` (${agregado.detalle})`}.
          </p>
          <div className="fila">
            <Link className="boton" to={a('/carrito')}>
              Ver carrito
            </Link>
            <button type="button" className="boton boton--segundo" onClick={() => setAgregado(null)}>
              Agregar otra
            </button>
          </div>
        </div>
      ) : disponible <= 0 ? (
        <p className="nota">
          Ya tenés todo el stock en tu carrito. <Link to={a('/carrito')}>Ver carrito</Link>
        </p>
      ) : (
        <>
          {producto.options.map((o) => (
            <Opcion
              key={o.id}
              opcion={o}
              valor={elecciones[o.id]}
              onElegir={(v) => setElecciones((e) => ({ ...e, [o.id]: v }))}
            />
          ))}
          {intento && faltan.length > 0 && (
            <p className="nota nota--error" role="alert">
              Falta elegir {faltan.map((f) => f.label.toLowerCase()).join(' y ')}.
            </p>
          )}
          <div className="detalle__compra">
            <Contador valor={unidades} maximo={disponible} onCambiar={setCantidad} nombre={producto.name} />
            <button type="button" className="boton boton--grande" onClick={agregar}>
              Agregar al carrito
            </button>
          </div>
          <p className="nota">
            {producto.stock <= 5 ? `Quedan ${producto.stock}.` : `Hay ${producto.stock} en stock.`}
            {enCarrito > 0 && ` Tenés ${enCarrito} en el carrito.`}
          </p>
        </>
      )}

      {(producto.presentation || producto.container || producto.features.length > 0) && (
        <section className="caracteristicas">
          <h2>Características</h2>
          <ul>
            {producto.presentation && <li>Presentación: {producto.presentation}</li>}
            {producto.container && <li>Envase: {producto.container}</li>}
            {producto.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      )}

      {tienda.whatsapp.numero && (
        <a
          className="enlace-whatsapp"
          href={urlWhatsapp(tienda.whatsapp.numero, consulta)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsappLogoIcon size={20} weight="fill" />
          Consultar por WhatsApp
        </a>
      )}
    </div>
  )
}

export default function Detalle() {
  const { id } = useParams()
  const [estado, setEstado] = useState({ producto: null, error: null })

  useEffect(() => {
    let sigue = true
    setEstado({ producto: null, error: null })
    getProductById(id).then(
      (producto) => sigue && setEstado({ producto, error: null }),
      (error) => sigue && setEstado({ producto: null, error }),
    )
    return () => {
      sigue = false
    }
  }, [id])

  if (estado.error?.code === 'app/producto-inexistente') return <NoEncontrado titulo="Ese producto ya no está" />
  if (estado.error) return <NoEncontrado titulo="No pudimos cargar el producto" />
  if (!estado.producto) return <main className="pagina detalle detalle--espera" aria-busy="true" />

  return (
    <main className="pagina detalle">
      <Galeria producto={estado.producto} />
      <Ficha key={id} producto={estado.producto} />
    </main>
  )
}
