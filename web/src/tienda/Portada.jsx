import { MagnifyingGlassIcon, PackageIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useCart } from '../contexto/Carrito'
import { useTienda } from '../contexto/Tienda'
import { getBanners } from '../servicios/banners'
import { getProducts } from '../servicios/products'
import { filtrarYOrdenar, ORDENES } from '../utiles/filtrarProductos'
import { urlWhatsapp } from '../utiles/whatsapp'
import Banner from './Banner'
import NoEncontrado from './NoEncontrado'
import TarjetaProducto from './TarjetaProducto'

function Esqueleto() {
  return (
    <div className="grilla" role="status" aria-label="Cargando productos">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="producto producto--esqueleto" />
      ))}
    </div>
  )
}

const bajarAlCatalogo = () => document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' })

function EnlaceWhatsapp({ tienda, className }) {
  if (!tienda.whatsapp.numero) return null
  return (
    <a
      className={className}
      href={urlWhatsapp(tienda.whatsapp.numero, `Hola, ${tienda.nombre}.`)}
      target="_blank"
      rel="noopener noreferrer"
    >
      <WhatsappLogoIcon size={20} />
      Escribinos por WhatsApp
    </a>
  )
}

function Presentacion({ tienda }) {
  return (
    <header className="lamina lamina--sola presentacion">
      <div className="lamina__texto">
        <h1 className="lamina__titulo">{tienda.nombre}</h1>
        {tienda.descripcion && <p>{tienda.descripcion}</p>}
        <div className="presentacion__acciones">
          <button type="button" className="boton boton--banner" onClick={bajarAlCatalogo}>
            Ver productos
          </button>
          <EnlaceWhatsapp tienda={tienda} className="boton boton--segundo" />
        </div>
      </div>
      <div className="presentacion__sello" aria-hidden="true">
        {tienda.logo ? <img src={tienda.logo} alt="" /> : <span>{tienda.nombre.trim().charAt(0)}</span>}
      </div>
    </header>
  )
}

export default function Portada() {
  const { id: categoria } = useParams()
  const { tienda, menu, a } = useTienda()
  const { addItem } = useCart()
  const [productos, setProductos] = useState(null)
  const [banners, setBanners] = useState(null)
  const [error, setError] = useState(false)
  const [texto, setTexto] = useState('')
  const [orden, setOrden] = useState('lista')

  useEffect(() => {
    let sigue = true
    setError(false)
    getProducts().then(
      (lista) => sigue && setProductos(lista),
      (e) => {
        console.error(e)
        if (sigue) setError(true)
      },
    )
    getBanners().then(
      (lista) => sigue && setBanners(lista),
      () => sigue && setBanners([]),
    )
    return () => {
      sigue = false
    }
  }, [tienda.id])

  const visibles = useMemo(
    () =>
      filtrarYOrdenar(
        (productos ?? []).filter((p) => !categoria || p.category === categoria),
        { texto, orden },
      ),
    [productos, categoria, texto, orden],
  )

  const nombre = categoria && menu.nombreDe(categoria)
  if (categoria && !nombre) return <NoEncontrado />

  const enPortada = !categoria
  const sinBanner = banners?.length === 0

  return (
    <main className="pagina">
      {enPortada && (banners === null ? <div className="banner banner--espera" /> : <Banner slides={banners} />)}
      {enPortada && sinBanner && <Presentacion tienda={tienda} />}

      <section className="catalogo" id="catalogo">
        <div className="catalogo__cabeza">
          {enPortada ? <h2 className="titulo">Productos</h2> : <h1 className="titulo">{nombre}</h1>}
          <div className="buscador">
            <label className="buscador__campo">
              <MagnifyingGlassIcon size={20} />
              <input
                type="search"
                placeholder="Buscar"
                aria-label="Buscar productos"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
            </label>
            <select aria-label="Ordenar" value={orden} onChange={(e) => setOrden(e.target.value)}>
              {ORDENES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <nav className="fichas" aria-label="Filtrar por categoría">
          <Link to={a()} aria-current={enPortada ? 'page' : undefined}>
            Todo
          </Link>
          {menu.categorias.map((c) => (
            <Link key={c.id} to={a(`/categoria/${c.id}`)} aria-current={c.id === categoria ? 'page' : undefined}>
              {c.nombre}
            </Link>
          ))}
        </nav>

        {error ? (
          <div className="vacio" role="alert">
            <p>No pudimos cargar los productos. Revisá tu conexión y volvé a cargar la página.</p>
          </div>
        ) : productos === null ? (
          <Esqueleto />
        ) : visibles.length === 0 ? (
          <div className="vacio">
            {!texto && (
              <span className="vacio__icono">
                <PackageIcon size={40} />
              </span>
            )}
            <p>{texto ? `No hay resultados para “${texto}”.` : 'Todavía no hay productos acá.'}</p>
            {texto ? (
              <button type="button" className="boton boton--segundo" onClick={() => setTexto('')}>
                Limpiar búsqueda
              </button>
            ) : (
              !(enPortada && sinBanner) && <EnlaceWhatsapp tienda={tienda} className="boton boton--segundo" />
            )}
          </div>
        ) : (
          <div className="grilla">
            {visibles.map((p, i) => (
              <TarjetaProducto key={p.id} producto={p} indice={i} alSumar={(x) => addItem(x, 1)} />
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
