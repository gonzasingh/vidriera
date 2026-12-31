import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useCart } from '../contexto/Carrito'
import { useAuth } from '../contexto/Sesion'
import { useTienda } from '../contexto/Tienda'
import { crearPedido, obtenerDatosEnvio } from '../servicios/tienda'
import { mensajeDeError } from '../utiles/errores'
import { POR_MERCADOPAGO, cobraOnline } from '../../../compartido/pagos.js'
import { formatearPrecio } from '../../../compartido/precios.js'
import CalcularEnvio from './CalcularEnvio'
import ElegirPago from './ElegirPago'
import FormularioEntrega from './FormularioEntrega'
import Gracias from './Gracias'
import { Resumen } from './PaginaCarrito'
import { recordarPedido } from './pedidoReciente'

const ES_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Finalizar() {
  const { tienda, a } = useTienda()
  const { user, loading } = useAuth()
  const { lines, subtotal, discount, totalPrice, clear, envio } = useCart()
  const { pathname } = useLocation()
  const [guardados, setGuardados] = useState(undefined)
  const [estado, setEstado] = useState({ ocupado: false, error: '', pedido: null, destino: '' })
  const [faltaEnvio, setFaltaEnvio] = useState(false)
  const [quiereOnline, setQuiereOnline] = useState(true)
  const [correo, setCorreo] = useState({ texto: null, error: '' })
  const elegida = envio.activo ? envio.elegida : null
  const conMercadoPago = cobraOnline(tienda)
  const online = conMercadoPago && quiereOnline
  const email = correo.texto ?? user?.email ?? ''

  const uid = user?.uid
  useEffect(() => {
    if (loading) return undefined
    let sigue = true
    const listo = (datos) => sigue && setGuardados(datos)
    if (uid) obtenerDatosEnvio(uid).then(listo, () => listo(null))
    else listo(null)
    return () => {
      sigue = false
    }
  }, [uid, loading])

  if (estado.pedido?.online) {
    return <Navigate to={a(`/pedido/${estado.pedido.id}`)} replace state={{ pagar: true }} />
  }
  if (estado.pedido) return <Gracias pedido={estado.pedido} destino={estado.destino} />
  if (lines.length === 0) return <Navigate to={a('/carrito')} replace />
  if (!loading && !user && tienda.compra.cuenta === 'obligatoria') {
    return (
      <Navigate to={a('/ingresar')} replace state={{ desde: pathname, aviso: 'Ingresá para finalizar tu compra.' }} />
    )
  }

  const confirmar = async (comprador) => {
    if (envio.activo && !elegida) {
      setFaltaEnvio(true)
      document.getElementById('entrega')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (online && !ES_EMAIL.test(email.trim())) {
      return setCorreo({ texto: email, error: 'Escribí un email válido, por ejemplo nombre@gmail.com.' })
    }
    setEstado({ ocupado: true, error: '', pedido: null, destino: '' })
    try {
      const pedido = await crearPedido({
        tiendaId: tienda.id,
        comprador: online ? { ...comprador, email: email.trim() } : comprador,
        items: lines.map(({ id, quantity, selection }) => ({ id, quantity, selection })),
        ...(online && { pago: POR_MERCADOPAGO }),
        ...(elegida && {
          envio: { id: elegida.id, cp: envio.cp, precio: elegida.precio, expira: elegida.expira, firma: elegida.firma },
        }),
      })
      const destino = [comprador.address, comprador.city].filter(Boolean).join(', ')
      if (pedido.online) recordarPedido(tienda.id, { ...pedido, destino })
      clear()
      setEstado({ ocupado: false, error: '', pedido, destino })
    } catch (e) {
      const mensaje = mensajeDeError(e)
      setEstado({ ocupado: false, error: mensaje, pedido: null, destino: '' })
      if (elegida && /envío/i.test(mensaje)) envio.calcular(envio.cp)
    }
  }

  const sinDireccion =
    elegida && !elegida.direccion
      ? elegida.id === 'retiro'
        ? 'Retira por el local'
        : `Retira en sucursal (${elegida.nombre}, CP ${envio.cp})`
      : null

  return (
    <main className="pagina">
      <h1 className="titulo">Finalizar compra</h1>
      <div className="dos-columnas">
        <section>
          {envio.activo && (
            <div id="entrega" className="finalizar__envio">
              <CalcularEnvio
                error={
                  faltaEnvio && !elegida
                    ? 'Elegí cómo te llega el pedido: escribí tu código postal y tocá Calcular.'
                    : ''
                }
              />
            </div>
          )}
          {!user && !loading && (
            <p className="nota">
              ¿Tenés cuenta?{' '}
              <Link to={a('/ingresar')} state={{ desde: pathname }}>
                Ingresá
              </Link>{' '}
              y completamos tus datos.
            </p>
          )}
          {guardados === undefined ? (
            <div className="formulario-tienda formulario-tienda--espera" aria-busy="true" />
          ) : (
            <FormularioEntrega
              key={uid ?? 'invitado'}
              iniciales={guardados}
              retiro={envio.activo ? null : tienda.direccion}
              sinDireccion={sinDireccion}
              textoBoton={online ? 'Ir a pagar' : 'Confirmar pedido'}
              textoOcupado={online ? 'Preparando el pago…' : 'Confirmando…'}
              onEnviar={confirmar}
              ocupado={estado.ocupado}
              error={estado.error}
            >
              {conMercadoPago && (
                <ElegirPago
                  online={quiereOnline}
                  onCambiar={setQuiereOnline}
                  email={email}
                  onEmail={(texto) => setCorreo({ texto, error: '' })}
                  error={correo.error}
                />
              )}
            </FormularioEntrega>
          )}
        </section>
        <Resumen subtotal={subtotal} discount={discount} totalPrice={totalPrice} envio={elegida}>
          <ul className="resumen__lineas">
            {lines.map((l) => (
              <li key={l.lineId}>
                <span>
                  {l.quantity} × {l.name}
                  {l.selection.length > 0 && <small>{l.selection.map((s) => s.value).join(', ')}</small>}
                </span>
                <span>{formatearPrecio(l.subtotal)}</span>
              </li>
            ))}
          </ul>
        </Resumen>
      </div>
    </main>
  )
}
