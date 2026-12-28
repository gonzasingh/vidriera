import {
  ArrowSquareOutIcon,
  CashRegisterIcon,
  ChatsCircleIcon,
  DotsThreeIcon,
  ImagesSquareIcon,
  PackageIcon,
  PaletteIcon,
  ReceiptIcon,
  RobotIcon,
  SignOutIcon,
  StorefrontIcon,
  TagIcon,
  TruckIcon,
  XIcon,
} from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '../contexto/Sesion'
import { useTienda } from '../contexto/Tienda'
import { entrarComo } from '../firebase/sdk'
import Aviso from '../marca/Aviso'
import Cargando from '../marca/Cargando'
import { USA_MEMORIA } from '../modo'
import { tokensDe } from '../tema'
import { CargarTienda } from '../tienda/Tienda'
import { permite, planDe } from '../../../compartido/planes.js'
import '../tienda'
import Agente from './Agente'
import Apariencia from './Apariencia'
import Banners from './Banners'
import Caja from './Caja'
import Categorias from './Categorias'
import { DatosPanelContext, useDatosPanel } from './datos'
import { problemaDeMeta } from './ConexionWhatsApp'
import Envios from './Envios'
import MiTienda from './MiTienda'
import Oportunidades from './Oportunidades'
import Stock from './Stock'
import { mensajeError } from './ui'
import Ventas from './Ventas'
import './panel.css'
import './propio.css'
import './tema.css'

const SECCIONES = [
  { id: 'ventas', nombre: 'Ventas', icono: ReceiptIcon, pantalla: Ventas },
  { id: 'oportunidades', nombre: 'Chats', icono: ChatsCircleIcon, pantalla: Oportunidades, pro: true },
  { id: 'stock', nombre: 'Stock', icono: PackageIcon, pantalla: Stock },
  { id: 'caja', nombre: 'Caja', icono: CashRegisterIcon, pantalla: Caja },
  { id: 'banners', nombre: 'Banners', icono: ImagesSquareIcon, pantalla: Banners },
  { id: 'categorias', nombre: 'Categorías', icono: TagIcon, pantalla: Categorias },
  { id: 'apariencia', nombre: 'Apariencia', icono: PaletteIcon, pantalla: Apariencia },
  { id: 'tienda', nombre: 'Mi tienda', icono: StorefrontIcon, pantalla: MiTienda },
  { id: 'envios', nombre: 'Envíos', icono: TruckIcon, pantalla: Envios },
  { id: 'agente', nombre: 'Agente', icono: RobotIcon, pantalla: Agente, pro: true },
]
const EN_BARRA = 4

function Navegacion({ avisos }) {
  const { tienda, a } = useTienda()
  const { logout } = useAuth()
  const [abierta, setAbierta] = useState(false)
  const { pathname } = useLocation()
  const conAgente = permite(tienda, 'agente')
  const secciones = SECCIONES.filter((s) => !s.pro || conAgente || s.id === 'agente')

  useEffect(() => setAbierta(false), [pathname])

  return (
    <nav className="panel-nav" aria-label="Secciones del panel" data-abierta={abierta || undefined}>
      <Link className="panel-nav__marca" to={a()}>
        {tienda.icono || tienda.logo ? (
          <img src={tienda.icono || tienda.logo} alt="" />
        ) : (
          <span aria-hidden="true">{tienda.nombre[0]}</span>
        )}
        <b>{tienda.nombre}</b>
      </Link>
      <ul>
        {secciones.map(({ id, nombre, icono: Dibujo, pro }, i) => (
          <li key={id} className={i < EN_BARRA ? '' : 'panel-nav__extra'}>
            <NavLink to={a(`/panel/${id}`)}>
              <Dibujo size={24} />
              <span>{nombre}</span>
              {avisos[id] > 0 && <em aria-label={`${avisos[id]} pendientes`}>{avisos[id]}</em>}
              {pro && !conAgente && <small>Pro</small>}
            </NavLink>
          </li>
        ))}
        <li className="panel-nav__extra panel-nav__fin">
          <Link to={a()}>
            <ArrowSquareOutIcon size={24} />
            <span>Ver la tienda</span>
          </Link>
        </li>
        <li className="panel-nav__extra">
          <button type="button" onClick={logout}>
            <SignOutIcon size={24} />
            <span>Salir</span>
          </button>
        </li>
        <li className="panel-nav__mas">
          <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
            {abierta ? <XIcon size={24} /> : <DotsThreeIcon size={24} weight="bold" />}
            <span>Más</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}

function AvisosDeCuenta() {
  const { tienda, a } = useTienda()
  const { esMaestra } = useAuth()
  const plan = planDe(tienda)
  const meta = permite(tienda, 'agente') ? problemaDeMeta(tienda.whatsapp) : null
  return (
    <>
      {meta?.grave && (
        <p className="cinta cinta--error" role="alert">
          {meta.texto} <Link to={a('/panel/agente')}>Ir a Agente</Link>
        </p>
      )}
      {esMaestra && (
        <p className="cinta cinta--maestra">
          Estás en el panel de {tienda.nombre} con tu cuenta maestra. <Link to="/admin">Volver a mis tiendas</Link>
        </p>
      )}
      {tienda.activo === false && (
        <p className="cinta">La tienda está en pausa: no se ve ni toma pedidos. Tus datos siguen acá.</p>
      )}
      {plan.prueba && (
        <p className="cinta">
          {plan.vencida
            ? 'Terminó la prueba. Elegí un plan para seguir con todo.'
            : `Estás en la prueba con todo lo del plan Pro${plan.dias === null ? '.' : `: ${plan.dias === 1 ? 'queda 1 día' : `quedan ${plan.dias} días`}.`}`}
        </p>
      )}
    </>
  )
}

function Contenido() {
  const { tienda } = useTienda()
  const datos = useDatosPanel()
  const { fondo, vars } = useMemo(() => tokensDe(tienda.colores, tienda.estilo), [tienda.colores, tienda.estilo])
  const colores = {
    '--t-fondo': fondo,
    '--t-principal': vars['--principal'],
    '--t-secundario': vars['--secundario'],
    '--t-acento': vars['--acento'],
  }

  useLayoutEffect(() => {
    document.title = `Panel de ${tienda.nombre}`
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#f3f4fa')
  }, [tienda.nombre])

  return (
    <DatosPanelContext.Provider value={datos}>
      <div className="panel" style={colores}>
        <Navegacion
          avisos={{
            ventas: datos.ventas.filter((v) => v.status === 'generada').length,
            oportunidades: datos.conversaciones.filter((c) => c.atiende === 'persona' && c.sinLeer > 0).length,
          }}
        />
        <div className="panel__principal">
          <AvisosDeCuenta />
          {datos.error ? (
            <main className="panel__contenido">
              <p className="aviso aviso--error" role="alert">
                No se pudieron leer los datos. {mensajeError(datos.error)}
              </p>
            </main>
          ) : datos.cargando ? (
            <Cargando mensaje="Cargando el panel" />
          ) : (
            <Routes>
              {SECCIONES.map(({ id, pantalla: Pantalla }) => (
                <Route key={id} path={id} element={<Pantalla />} />
              ))}
              <Route path="*" element={<Navigate to="ventas" replace />} />
            </Routes>
          )}
        </div>
      </div>
    </DatosPanelContext.Provider>
  )
}

function Acceso({ tienda }) {
  const { user, loading, administra, logout } = useAuth()
  const entra = administra(tienda.id)
  const solo = USA_MEMORIA && !loading && !entra

  useEffect(() => {
    if (solo) entrarComo('dueño')
  }, [solo])

  if (loading || solo) return <Cargando mensaje="Verificando tu sesión" />
  if (!user) return <Navigate to="/ingresar" replace />
  if (!entra) {
    return (
      <Aviso titulo="Esta cuenta no administra la tienda">
        Entraste como {user.nombre}.{' '}
        <Link to="/ingresar" onClick={logout}>
          Entrar con otra cuenta
        </Link>
      </Aviso>
    )
  }
  return <Contenido />
}

export default function Panel() {
  return <CargarTienda>{({ tienda }) => <Acceso tienda={tienda} />}</CargarTienda>
}
