import { MotorcycleIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { urlWhatsapp } from '../utiles/whatsapp'
import { urlUber } from '../../../compartido/envios.js'
import { formatearPrecio } from '../../../compartido/precios.js'

export function PedirUber({ pedido, destino }) {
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

export default function Gracias({ pedido, destino }) {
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
