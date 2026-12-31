import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Sesion } from './contexto/Sesion'
import { hacerInstalable } from './instalar'
import { ES_DEMO, USA_MEMORIA, modoCorrecto } from './modo'
import Cargando from './marca/Cargando'

const perezoso = (cargar, nombre = 'default') => lazy(() => cargar().then((m) => ({ default: m[nombre] })))
const tienda = () => import('./tienda')

const Home = perezoso(() => import('./home/Home'))
const Ingresar = perezoso(() => import('./admin/Ingresar'))
const Admin = perezoso(() => import('./admin/Admin'))
const Legal = perezoso(() => import('./legal/Legal'))
const Panel = perezoso(() => import('./panel/Panel'))
const BarraDemo = perezoso(() => import('./demo/BarraDemo'))
const Tienda = perezoso(tienda, 'Tienda')
const Portada = perezoso(tienda, 'Portada')
const Detalle = perezoso(tienda, 'Detalle')
const PaginaCarrito = perezoso(tienda, 'PaginaCarrito')
const Finalizar = perezoso(tienda, 'Finalizar')
const Pedido = perezoso(tienda, 'Pedido')
const Ingreso = perezoso(tienda, 'Ingreso')
const DatosEnvio = perezoso(tienda, 'DatosEnvio')
const CambiarClave = perezoso(tienda, 'CambiarClave')
const Arrepentimiento = perezoso(tienda, 'Arrepentimiento')
const NoEncontrado = perezoso(tienda, 'NoEncontrado')

const Navegador = ES_DEMO ? MemoryRouter : BrowserRouter

function Frontera() {
  const { pathname } = useLocation()
  useEffect(() => {
    if (!modoCorrecto()) location.reload()
    hacerInstalable(pathname)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <Navegador>
      <Sesion>
        <Suspense fallback={<Cargando />}>
          <Frontera />
          {USA_MEMORIA && <BarraDemo />}
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/ingresar" element={<Ingresar />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/terminos" element={<Legal doc="terminos" />} />
            <Route path="/privacidad" element={<Legal doc="privacidad" />} />
            <Route path="/:tiendaId/panel/*" element={<Panel />} />
            <Route path="/:tiendaId" element={<Tienda />}>
              <Route index element={<Portada />} />
              <Route path="categoria/:id" element={<Portada />} />
              <Route path="producto/:id" element={<Detalle />} />
              <Route path="carrito" element={<PaginaCarrito />} />
              <Route path="finalizar" element={<Finalizar />} />
              <Route path="pedido/:id" element={<Pedido />} />
              <Route path="ingresar" element={<Ingreso />} />
              <Route path="registro" element={<Ingreso registro />} />
              <Route path="cuenta/envio" element={<DatosEnvio />} />
              <Route path="cuenta/clave" element={<CambiarClave />} />
              <Route path="arrepentimiento" element={<Arrepentimiento />} />
              <Route path="*" element={<NoEncontrado />} />
            </Route>
          </Routes>
        </Suspense>
      </Sesion>
    </Navegador>
  )
}
