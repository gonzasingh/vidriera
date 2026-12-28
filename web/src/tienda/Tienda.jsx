import { useEffect, useLayoutEffect } from 'react'
import { Carrito } from '../contexto/Carrito'
import { Link, Outlet, useLocation, useParams } from 'react-router-dom'
import { ProveedorTienda, useCargarTienda } from '../contexto/Tienda'
import { tokensDe } from '../tema'
import Aviso from '../marca/Aviso'
import Cargando from '../marca/Cargando'
import Barra from './Barra'
import Marco from './Marco'
import Pie from './Pie'

const ICONO_VIDRIERA = '/favicon.svg'

const ponerIcono = (href, delCelular) => {
  document.querySelector('link[rel="icon"]')?.setAttribute('href', href)
  document.querySelector('link[rel="apple-touch-icon"]')?.remove()
  if (delCelular) {
    const enlace = document.createElement('link')
    enlace.rel = 'apple-touch-icon'
    enlace.href = delCelular
    document.head.append(enlace)
  }
}

const pintarNavegador = (tienda) => {
  const { fondo } = tokensDe(tienda.colores, tienda.estilo)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', fondo)
  document.documentElement.style.backgroundColor = fondo
  ponerIcono(tienda.icono || tienda.logo || ICONO_VIDRIERA, tienda.icono)
}

export function CargarTienda({ children }) {
  const { tiendaId } = useParams()
  const { cargando, noExiste, error, valor } = useCargarTienda(tiendaId)

  if (cargando) return <Cargando />
  if (noExiste) {
    return (
      <Aviso titulo="No encontramos esta tienda">
        Revisá que la dirección esté bien escrita. <Link to="/">Ir al inicio</Link>
      </Aviso>
    )
  }
  if (error) return <Aviso titulo="No pudimos abrir la tienda">Revisá tu conexión y volvé a cargar la página.</Aviso>
  return <ProveedorTienda valor={valor}>{children(valor)}</ProveedorTienda>
}

function Vidriera({ tienda }) {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    pintarNavegador(tienda)
    return () => {
      document.documentElement.style.backgroundColor = ''
      ponerIcono(ICONO_VIDRIERA)
    }
  }, [tienda])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    document.title = tienda.nombre
  }, [tienda.nombre, pathname])

  if (tienda.activo === false) {
    return (
      <Aviso titulo={`${tienda.nombre} está en pausa`}>
        La tienda no está tomando pedidos por ahora. Probá más adelante.
      </Aviso>
    )
  }

  return (
    <Carrito key={tienda.id}>
      <Marco tienda={tienda}>
        <Barra />
        <Outlet />
        <Pie />
      </Marco>
    </Carrito>
  )
}

export default function Tienda() {
  return <CargarTienda>{({ tienda }) => <Vidriera tienda={tienda} />}</CargarTienda>
}
