import { WhatsappLogoIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useCart } from '../contexto/Carrito'
import { useAuth } from '../contexto/Sesion'
import { useTienda } from '../contexto/Tienda'
import { crearPedido, obtenerDatosEnvio } from '../servicios/tienda'
import { mensajeDeError } from '../utiles/errores'
import { urlWhatsapp } from '../utiles/whatsapp'
import { formatearPrecio } from '../../../compartido/precios.js'
import FormularioEntrega from './FormularioEntrega'
import { Resumen } from './PaginaCarrito'

function Gracias({ pedido }) {
  const { tienda, a } = useTienda()
  const { numero } = tienda.whatsapp
  return (
    <main className="pagina pagina--angosta gracias">
      <h1 className="titulo">Pedido {pedido.id}</h1>
      <p className="gracias__total">{formatearPrecio(pedido.total)}</p>
      {numero ? (
        <>
          <p>Ya reservamos el stock. Mandanos el pedido por WhatsApp para coordinar el pago y la entrega.</p>
          <a
            className="boton boton--grande boton--whatsapp"
            href={urlWhatsapp(numero, pedido.mensaje)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsappLogoIcon size={24} weight="fill" />
            Enviar pedido por WhatsApp
          </a>
        </>
      ) : (
        <p>Ya reservamos el stock. Guardá el número: te vamos a escribir al teléfono que dejaste.</p>
      )}
      {tienda.pagos && <p className="nota">Formas de pago: {tienda.pagos}</p>}
      <Link to={a()}>Seguir mirando</Link>
    </main>
  )
}

export default function Finalizar() {
  const { tienda, a } = useTienda()
  const { user, loading } = useAuth()
  const { lines, subtotal, discount, totalPrice, clear } = useCart()
  const { pathname } = useLocation()
  const [guardados, setGuardados] = useState(undefined)
  const [estado, setEstado] = useState({ ocupado: false, error: '', pedido: null })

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

  if (estado.pedido) return <Gracias pedido={estado.pedido} />
  if (lines.length === 0) return <Navigate to={a('/carrito')} replace />
  if (!loading && !user && tienda.compra.cuenta === 'obligatoria') {
    return (
      <Navigate to={a('/ingresar')} replace state={{ desde: pathname, aviso: 'Ingresá para finalizar tu compra.' }} />
    )
  }

  const confirmar = async (comprador) => {
    setEstado({ ocupado: true, error: '', pedido: null })
    try {
      const pedido = await crearPedido({
        tiendaId: tienda.id,
        comprador,
        items: lines.map(({ id, quantity, selection }) => ({ id, quantity, selection })),
      })
      clear()
      setEstado({ ocupado: false, error: '', pedido })
    } catch (e) {
      setEstado({ ocupado: false, error: mensajeDeError(e), pedido: null })
    }
  }

  return (
    <main className="pagina">
      <h1 className="titulo">Finalizar compra</h1>
      <div className="dos-columnas">
        <section>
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
              retiro={tienda.direccion}
              textoBoton="Confirmar pedido"
              textoOcupado="Confirmando…"
              onEnviar={confirmar}
              ocupado={estado.ocupado}
              error={estado.error}
            />
          )}
        </section>
        <Resumen subtotal={subtotal} discount={discount} totalPrice={totalPrice}>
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
