import { HandbagIcon, ListIcon, UserIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useCart } from '../contexto/Carrito'
import { useAuth } from '../contexto/Sesion'
import { useTienda } from '../contexto/Tienda'
import { subirArriba } from '../utiles/arriba'
import Gota from '../vidrio/Gota'
import { useLente } from '../vidrio/lente'

export function Marca({ tienda }) {
  return tienda.logo ? (
    <img className="marca__logo" src={tienda.logo} alt={tienda.nombre} />
  ) : (
    <span className="marca__nombre">{tienda.nombre}</span>
  )
}

export function AlInicio({ className, alTocar, children }) {
  const { a } = useTienda()
  const { pathname } = useLocation()
  const inicio = a()
  return (
    <Link
      className={className}
      to={inicio}
      onClick={(e) => {
        alTocar?.()
        if (pathname.replace(/\/$/, '') !== inicio) return
        e.preventDefault()
        subirArriba()
      }}
    >
      {children}
    </Link>
  )
}

function MenuCuenta() {
  const { tienda, a } = useTienda()
  const { user, logout, administra } = useAuth()
  const [abierto, setAbierto] = useState(false)
  const caja = useRef(null)
  const { pathname } = useLocation()

  useEffect(() => setAbierto(false), [pathname])
  useEffect(() => {
    if (!abierto) return undefined
    const cerrar = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !caja.current?.contains(e.target)) setAbierto(false)
    }
    document.addEventListener('pointerdown', cerrar)
    document.addEventListener('keydown', cerrar)
    return () => {
      document.removeEventListener('pointerdown', cerrar)
      document.removeEventListener('keydown', cerrar)
    }
  }, [abierto])

  if (!user) {
    return (
      <Link className="redondo" to={a('/ingresar')} aria-label="Ingresar a tu cuenta">
        <UserIcon size={22} />
      </Link>
    )
  }
  return (
    <div className="cuenta" ref={caja}>
      <button
        type="button"
        className="redondo redondo--inicial"
        aria-expanded={abierto}
        aria-label="Tu cuenta"
        onClick={() => setAbierto(!abierto)}
      >
        {user.nombre[0].toUpperCase()}
      </button>
      {abierto && (
        <div className="cuenta__menu">
          <p>{user.email?.endsWith('.local') ? user.nombre : user.email}</p>
          {administra(tienda.id) && <Link to={a('/panel')}>Panel de la tienda</Link>}
          <Link to={a('/cuenta/envio')}>Datos de envío</Link>
          <Link to={a('/cuenta/clave')}>Cambiar contraseña</Link>
          <button type="button" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  )
}

function Bolsa() {
  const { a } = useTienda()
  const { totalItems } = useCart()
  return (
    <Link
      className="redondo bolsa"
      to={a('/carrito')}
      aria-label={`Ver carrito, ${totalItems === 1 ? '1 unidad' : `${totalItems} unidades`}`}
    >
      <HandbagIcon size={22} weight={totalItems > 0 ? 'fill' : 'regular'} />
      {totalItems > 0 && (
        <span className="bolsa__cantidad" key={totalItems}>
          {totalItems}
        </span>
      )}
    </Link>
  )
}

function Vidrio() {
  const vidrio = useRef(null)
  useLente(vidrio, { desenfoque: 11 })
  return <span className="barra__vidrio" ref={vidrio} aria-hidden="true" />
}

export default function Barra() {
  const { tienda, menu, a } = useTienda()
  const [abierta, setAbierta] = useState(false)
  const [tocada, setTocada] = useState('')
  const raiz = useRef(null)
  const { pathname } = useLocation()
  const deVidrio = tienda.estilo === 'vidrio'

  useEffect(() => setAbierta(false), [pathname])
  useEffect(() => {
    if (!abierta) return undefined
    const cerrar = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !raiz.current?.contains(e.target)) setAbierta(false)
    }
    document.addEventListener('pointerdown', cerrar)
    document.addEventListener('keydown', cerrar)
    return () => {
      document.removeEventListener('pointerdown', cerrar)
      document.removeEventListener('keydown', cerrar)
    }
  }, [abierta])

  return (
    <header className="barra-lugar" ref={raiz}>
      <div className="barra" data-abierta={abierta || undefined}>
        {deVidrio && <Vidrio />}
        <AlInicio className="marca" alTocar={() => setAbierta(false)}>
          <Marca tienda={tienda} />
        </AlInicio>
        <nav
          className="barra__categorias"
          id="menu-categorias"
          aria-label="Categorías"
          onPointerLeave={() => setTocada('')}
        >
          {deVidrio && (
            <Gota
              hacia={tocada ? `[data-categoria='${tocada}']` : '.active'}
              clave={`${pathname} ${menu.categorias.length}`}
            />
          )}
          {menu.categorias.map((c) => (
            <NavLink
              key={c.id}
              to={a(`/categoria/${c.id}`)}
              data-categoria={c.id}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setTocada(c.id)}
            >
              {c.nombre}
            </NavLink>
          ))}
        </nav>
        <div className="barra__acciones">
          <MenuCuenta />
          <Bolsa />
          {menu.categorias.length > 0 && (
            <button
              type="button"
              className="redondo barra__abrir"
              aria-expanded={abierta}
              aria-controls="menu-categorias"
              aria-label={abierta ? 'Cerrar menú' : 'Abrir menú'}
              onClick={() => setAbierta(!abierta)}
            >
              {deVidrio ? (
                <span className="barra__lineas">
                  <i />
                  <i />
                </span>
              ) : abierta ? (
                <XIcon size={22} />
              ) : (
                <ListIcon size={22} />
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
