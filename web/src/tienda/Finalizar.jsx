import { MotorcycleIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useCart } from '../contexto/Carrito'
import { useAuth } from '../contexto/Sesion'
import { useTienda } from '../contexto/Tienda'
import { crearPedido, obtenerDatosEnvio } from '../servicios/tienda'
import { mensajeDeError } from '../utiles/errores'
import { urlWhatsapp } from '../utiles/whatsapp'
import { urlUber } from '../../../compartido/envios.js'
import { formatearPrecio } from '../../../compartido/precios.js'
import CalcularEnvio from './CalcularEnvio'
import FormularioEntrega from './FormularioEntrega'
import { Resumen } from './PaginaCarrito'

function PedirUber({ pedido, destino }) {
  const { tienda } = useTienda()
  const uber = tienda.envio?.uber ?? {}
  return (
    <div className="gracias__uber">
      <MotorcycleIcon size={28} aria-hidden="true" />
      <div>
        <b>Lo llevás con Uber Moto</b>
        <p>
          Esperá a que {tienda.nombre} te avise por WhatsApp que el pedido {pedido.id} está listo. Ahí pedí la moto
          desde la app de Uber: ya va con el retiro en el local y tu dirección cargados. El viaje lo pagás en Uber.
        </p>
        <a
          className="boton boton--segundo"
          href={urlUber({ direccion: tienda.direccion, lat: uber.lat, lng: uber.lng, nombre: tienda.nombre }, destino)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir Uber
        </a>
      </div>
    </div>
  )
}

function Gracias({ pedido, destino }) {
  const { tienda, a } = useTienda()
  const { numero } = tienda.whatsapp
  return (
    <main className="pagina pagina--angosta gracias">
      <h1 className="titulo">Pedido {pedido.id}</h1>
      <p className="gracias__total">{formatearPrecio(pedido.total)}</p>
      {pedido.envio && pedido.envio.precio > 0 && (
        <p className="nota">
          Incluye {pedido.envio.nombre}: {formatearPrecio(pedido.envio.precio)}
        </p>
      )}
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
      {pedido.envio?.id === 'uber' && <PedirUber pedido={pedido} destino={destino} />}
      {tienda.pagos && <p className="nota">Formas de pago: {tienda.pagos}</p>}
      <Link to={a()}>Seguir mirando</Link>
    </main>
  )
}

export default function Finalizar() {
  const { tienda, a } = useTienda()
  const { user, loading } = useAuth()
  const { lines, subtotal, discount, totalPrice, clear, envio } = useCart()
  const { pathname } = useLocation()
  const [guardados, setGuardados] = useState(undefined)
  const [estado, setEstado] = useState({ ocupado: false, error: '', pedido: null, destino: '' })
  const [faltaEnvio, setFaltaEnvio] = useState(false)
  const elegida = envio.activo ? envio.elegida : null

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
    setEstado({ ocupado: true, error: '', pedido: null, destino: '' })
    try {
      const pedido = await crearPedido({
        tiendaId: tienda.id,
        comprador,
        items: lines.map(({ id, quantity, selection }) => ({ id, quantity, selection })),
        ...(elegida && {
          envio: { id: elegida.id, cp: envio.cp, precio: elegida.precio, expira: elegida.expira, firma: elegida.firma },
        }),
      })
      clear()
      const destino = [comprador.address, comprador.city].filter(Boolean).join(', ')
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
              textoBoton="Confirmar pedido"
              textoOcupado="Confirmando…"
              onEnviar={confirmar}
              ocupado={estado.ocupado}
              error={estado.error}
            />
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
