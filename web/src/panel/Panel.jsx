import {
  ArrowSquareOutIcon,
  BellIcon,
  CashRegisterIcon,
  ChatsCircleIcon,
  CreditCardIcon,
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
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexto/Sesion'
import { useTienda } from '../contexto/Tienda'
import { entrarComo } from '../firebase/sdk'
import Aviso from '../marca/Aviso'
import Cargando from '../marca/Cargando'
import { USA_MEMORIA } from '../modo'
import { tokensDe } from '../tema'
import { CargarTienda } from '../tienda/Tienda'
import Gota from '../vidrio/Gota'
import { useLente } from '../vidrio/lente'
import { rutaDeNovedad } from '../../../compartido/novedades.js'
import { permite, planDe } from '../../../compartido/planes.js'
import '../tienda'
import Ingresar from '../admin/Ingresar'
import Agente from './Agente'
import Apariencia from './Apariencia'
import Banners from './Banners'
import Caja from './Caja'
import Categorias from './Categorias'
import Cobros from './Cobros'
import { DatosPanelContext, useDatosPanel } from './datos'
import { problemaDeMeta } from './ConexionWhatsApp'
import Envios from './Envios'
import Isla from './Isla'
import MiTienda from './MiTienda'
import { useNotificaciones } from './notificaciones'
import { useNovedades } from './novedades'
import Novedades from './Novedades'
import Oportunidades from './Oportunidades'
import Stock from './Stock'
import { mensajeError } from './ui'
import Ventas from './Ventas'
import './panel.css'
import './propio.css'
import './nav.css'
import './avisos.css'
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
  { id: 'cobros', nombre: 'Cobros', icono: CreditCardIcon, pantalla: Cobros },
  { id: 'agente', nombre: 'Agente', icono: RobotIcon, pantalla: Agente, pro: true },
]
const EN_BARRA = 4
const EN_CELULAR = '(max-width: 959px)'

function Campana({ cuantas, onAbrir }) {
  return (
    <button
      type="button"
      className="campana"
      aria-label={cuantas > 0 ? `Notificaciones, ${cuantas} pendientes` : 'Notificaciones'}
      onClick={onAbrir}
    >
      <BellIcon size={22} weight={cuantas > 0 ? 'fill' : 'regular'} />
      {cuantas > 0 && <em key={cuantas}>{cuantas > 99 ? '99+' : cuantas}</em>}
    </button>
  )
}

function Mas({ abierta, extras, actual, onSalir }) {
  const { a } = useTienda()
  return (
    <div className="panel-mas" id="panel-mas" data-abierto={abierta || undefined} inert={!abierta}>
      <ul>
        {extras.map(({ id, nombre, icono: Dibujo }) => (
          <li key={id}>
            <Link to={a(`/panel/${id}`)} aria-current={id === actual?.id ? 'page' : undefined}>
              <Dibujo size={26} />
              {nombre}
            </Link>
          </li>
        ))}
        <li>
          <Link to={a()}>
            <ArrowSquareOutIcon size={26} />
            Ver la tienda
          </Link>
        </li>
        <li>
          <button type="button" onClick={onSalir}>
            <SignOutIcon size={26} />
            Salir
          </button>
        </li>
      </ul>
    </div>
  )
}

function Navegacion({ avisos, campana, onSalir }) {
  const { tienda, a } = useTienda()
  const [abierta, setAbierta] = useState(false)
  const { pathname } = useLocation()
  const raiz = useRef(null)
  const barra = useRef(null)
  const mas = useRef(null)
  const conAgente = permite(tienda, 'agente')
  const secciones = SECCIONES.filter((s) => !s.pro || conAgente || s.id === 'agente')
  const extras = secciones.slice(EN_BARRA)
  const actual = secciones.find((s) => pathname.startsWith(a(`/panel/${s.id}`)))
  const enMas = extras.includes(actual)
  const DibujoMas = abierta ? XIcon : enMas ? actual.icono : DotsThreeIcon
  useLente(barra, { desenfoque: 12, cuando: EN_CELULAR })

  useEffect(() => setAbierta(false), [pathname])
  useEffect(() => {
    if (!abierta) return undefined
    const tecla = (e) => {
      if (e.key !== 'Escape') return
      setAbierta(false)
      mas.current?.focus()
    }
    const fuera = (e) => !raiz.current?.contains(e.target) && setAbierta(false)
    document.addEventListener('keydown', tecla)
    document.addEventListener('pointerdown', fuera)
    return () => {
      document.removeEventListener('keydown', tecla)
      document.removeEventListener('pointerdown', fuera)
    }
  }, [abierta])

  return (
    <div className="panel-guia" ref={raiz}>
      <nav className="panel-nav" ref={barra} aria-label="Secciones del panel">
        <div className="panel-nav__cabeza">
          <Link className="panel-nav__marca" to={a()}>
            {tienda.icono || tienda.logo ? (
              <img src={tienda.icono || tienda.logo} alt="" />
            ) : (
              <span aria-hidden="true">{tienda.nombre[0]}</span>
            )}
            <b>{tienda.nombre}</b>
          </Link>
          {campana}
        </div>
        <ul>
          <Gota
            como="li"
            hacia={actual && `[data-destino='${actual.id}']${enMas ? ", [data-destino='mas']" : ''}`}
            clave={conAgente}
          />
          {secciones.map(({ id, nombre, icono: Dibujo, pro }, i) => (
            <li key={id} className={i < EN_BARRA ? '' : 'panel-nav__extra'}>
              <NavLink to={a(`/panel/${id}`)} data-destino={id}>
                <Dibujo size={24} weight={id === actual?.id ? 'fill' : 'regular'} />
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
            <button type="button" onClick={onSalir}>
              <SignOutIcon size={24} />
              <span>Salir</span>
            </button>
          </li>
          <li className="panel-nav__mas">
            <button
              ref={mas}
              type="button"
              className={enMas ? 'active' : undefined}
              data-destino="mas"
              aria-expanded={abierta}
              aria-controls="panel-mas"
              onClick={() => setAbierta(!abierta)}
            >
              <DibujoMas key={DibujoMas.displayName} size={24} weight={abierta || !enMas ? 'bold' : 'fill'} />
              <span>{enMas && !abierta ? actual.nombre : 'Más'}</span>
            </button>
          </li>
        </ul>
      </nav>
      <Mas abierta={abierta} extras={extras} actual={actual} onSalir={onSalir} />
    </div>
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
      {tienda.mercadopago?.falla && (
        <p className="cinta cinta--error" role="alert">
          Mercado Pago dejó de aceptar la conexión y el carrito no está cobrando.{' '}
          <Link to={a('/panel/cobros')}>Ir a Cobros</Link>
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
  const { tienda, a } = useTienda()
  const { logout } = useAuth()
  const datos = useDatosPanel()
  const navegar = useNavigate()
  const { search } = useLocation()
  const [viendo, setViendo] = useState(false)
  const avisos = useNotificaciones(tienda.id)
  const { cola, vaciar, sumar, pendientes, stock } = useNovedades({
    datos,
    ajustes: avisos.ajustes,
    chatAbierto: new URLSearchParams(search).get('chat'),
  })
  const { fondo, vars } = useMemo(() => tokensDe(tienda.colores, tienda.estilo), [tienda.colores, tienda.estilo])
  const colores = {
    '--t-fondo': fondo,
    '--t-principal': vars['--principal'],
    '--t-secundario': vars['--secundario'],
    '--t-acento': vars['--acento'],
  }
  const panel = a('/panel')
  const cuantas = pendientes.length

  useLayoutEffect(() => {
    document.title = `Panel de ${tienda.nombre}`
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#cfe9f5')
  }, [tienda.nombre])

  useEffect(() => {
    if (USA_MEMORIA) import('../demo/simular').then((m) => m.simularNovedades())
  }, [])

  useEffect(() => {
    if (cuantas > 0) navigator.setAppBadge?.(cuantas).catch(() => {})
    else navigator.clearAppBadge?.().catch(() => {})
  }, [cuantas])

  useEffect(() => {
    const trabajador = navigator.serviceWorker
    if (!trabajador) return undefined
    const ir = ({ data }) => {
      if (typeof data?.irA === 'string' && data.irA.startsWith(panel)) navegar(data.irA)
    }
    trabajador.addEventListener('message', ir)
    return () => trabajador.removeEventListener('message', ir)
  }, [panel, navegar])

  const ver = (novedad) => {
    setViendo(false)
    navegar(rutaDeNovedad(tienda.id, novedad))
  }
  const probar = async () => {
    if ((await avisos.probar()) && USA_MEMORIA) sumar([{ tipo: 'prueba', clave: `prueba-${Date.now()}` }])
  }
  const salir = () => avisos.alSalir().finally(logout)
  const campana = <Campana cuantas={cuantas} onAbrir={() => setViendo(true)} />

  return (
    <DatosPanelContext.Provider value={datos}>
      <div className="panel" style={colores}>
        <Navegacion
          avisos={{
            ventas: pendientes.filter((n) => n.tipo === 'pedido').length,
            oportunidades: pendientes.filter((n) => n.tipo === 'chat').length,
          }}
          campana={campana}
          onSalir={salir}
        />
        <div className="panel__principal">
          <AvisosDeCuenta />
          <div className="panel__campana">{campana}</div>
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
        {viendo && (
          <Novedades
            pendientes={pendientes}
            stock={stock}
            avisos={avisos}
            onVer={ver}
            onProbar={probar}
            onClose={() => setViendo(false)}
          />
        )}
        <Isla cola={cola} alVer={ver} alVerTodas={() => setViendo(true)} alVaciar={vaciar} />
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
  if (!user) return <Ingresar />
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
