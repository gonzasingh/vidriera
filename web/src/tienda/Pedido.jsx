import { CheckCircleIcon, ClockIcon, CreditCardIcon, WhatsappLogoIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { USA_MEMORIA } from '../modo'
import { estadoDePago, pagarPedido } from '../servicios/tienda'
import { mensajeDeError } from '../utiles/errores'
import { urlWhatsapp } from '../utiles/whatsapp'
import { cobraOnline } from '../../../compartido/pagos.js'
import { formatearPrecio } from '../../../compartido/precios.js'
import { PedirUber } from './Gracias'
import { leerPedido } from './pedidoReciente'

const TEXTOS = {
  aprobado: 'Pago recibido',
  'en-proceso': 'Tu pago está en proceso',
  pendiente: 'Falta el pago',
  rechazado: 'El pago no salió',
  devuelto: 'Te devolvieron el pago',
}

const DETALLES = {
  aprobado: 'Mandale el pedido a la tienda por WhatsApp para coordinar la entrega.',
  'en-proceso':
    'El pedido queda reservado. Si elegiste Rapipago o Pago Fácil, pagalo con el cupón que te dio Mercado Pago. Apenas se acredite le avisamos a la tienda.',
  pendiente: 'Ya reservamos el stock. Pagalo ahora o coordiná el pago por WhatsApp.',
  rechazado: 'No se cobró nada. Probá con otra tarjeta u otro medio, o coordiná el pago por WhatsApp.',
  devuelto: 'Si todavía querés el pedido, podés pagarlo de nuevo o escribirle a la tienda.',
}

const ICONOS = { aprobado: CheckCircleIcon, 'en-proceso': ClockIcon }

export default function Pedido() {
  const { id } = useParams()
  const { tienda, a } = useTienda()
  const { state, pathname } = useLocation()
  const [parametros] = useSearchParams()
  const navegar = useNavigate()
  const [estado, setEstado] = useState({ datos: null, error: '' })
  const [yendo, setYendo] = useState(Boolean(state?.pagar))
  const empezo = useRef(false)
  const pago = parametros.get('payment_id')
  const reciente = leerPedido(tienda.id, id)

  const consultar = useCallback(
    () =>
      estadoDePago({ tiendaId: tienda.id, pedido: id, pago }).then(
        (datos) => setEstado((e) => ({ datos, error: e.error })),
        (e) => setEstado({ datos: null, error: mensajeDeError(e) }),
      ),
    [tienda.id, id, pago],
  )

  const pagar = useCallback(async () => {
    setYendo(true)
    setEstado((e) => ({ ...e, error: '' }))
    try {
      const { url } = await pagarPedido({ tiendaId: tienda.id, pedido: id })
      if (url.startsWith('/')) navegar(url, { replace: true })
      else return window.location.assign(url)
    } catch (e) {
      setEstado((x) => ({ ...x, error: mensajeDeError(e) }))
      consultar()
    }
    return setYendo(false)
  }, [tienda.id, id, navegar, consultar])

  useEffect(() => {
    if (state?.pagar) {
      if (empezo.current) return
      empezo.current = true
      navegar(pathname, { replace: true, state: null })
      pagar()
    } else if (!empezo.current || pago) consultar()
  }, [state, pathname, pago, navegar, pagar, consultar])

  useEffect(() => {
    const alVolver = (e) => {
      if (!e.persisted) return
      setYendo(false)
      consultar()
    }
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [consultar])

  if (yendo) {
    return (
      <main className="pagina pagina--angosta gracias" aria-busy="true">
        <h1 className="titulo">Pedido {id}</h1>
        <p role="status">Te llevamos a Mercado Pago…</p>
      </main>
    )
  }

  const { datos, error } = estado
  if (!datos) {
    return (
      <main className="pagina pagina--angosta gracias" aria-busy={!error || undefined}>
        <h1 className="titulo">Pedido {id}</h1>
        {error ? (
          <>
            <p className="nota nota--error" role="alert">
              {error}
            </p>
            <Link to={a()}>Volver a la tienda</Link>
          </>
        ) : (
          <p role="status">Consultando el pago…</p>
        )}
      </main>
    )
  }

  const Dibujo = ICONOS[datos.estado]
  const { numero } = tienda.whatsapp
  const pagado = datos.estado === 'aprobado'
  const puedePagar = !pagado && datos.estado !== 'en-proceso' && !datos.cancelado && cobraOnline(tienda)
  const mensaje = [
    reciente?.mensaje ?? `¡Hola, ${tienda.nombre}! Te escribo por mi pedido ${id}.`,
    ...(pagado ? [`*Pago:* ya lo pagué con Mercado Pago (${formatearPrecio(datos.total)}).`] : []),
  ].join('\n\n')

  return (
    <main className="pagina pagina--angosta gracias">
      <h1 className="titulo gracias__estado">
        {!datos.cancelado && Dibujo && <Dibujo size={40} weight="fill" aria-hidden="true" />}
        {datos.cancelado ? 'Este pedido se canceló' : TEXTOS[datos.estado]}
      </h1>
      <p className="gracias__total">{formatearPrecio(pagado ? datos.total : datos.falta)}</p>
      <p className="nota">Pedido {id}</p>
      <p>
        {datos.cancelado ? 'Si ya lo pagaste, escribile a la tienda para que te lo devuelva.' : DETALLES[datos.estado]}
      </p>
      {USA_MEMORIA && pagado && <p className="nota">En la tienda de ejemplo el pago se simula.</p>}
      {error && (
        <p className="nota nota--error" role="alert">
          {error}
        </p>
      )}
      {puedePagar && (
        <button type="button" className="boton boton--grande" onClick={pagar}>
          <CreditCardIcon size={24} weight="fill" />
          Pagar con Mercado Pago
        </button>
      )}
      {numero && (
        <a
          className={`boton boton--grande ${puedePagar ? 'boton--segundo' : 'boton--whatsapp'}`}
          href={urlWhatsapp(numero, mensaje)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsappLogoIcon size={24} weight="fill" />
          {pagado ? 'Enviar pedido por WhatsApp' : puedePagar ? 'Coordinar por WhatsApp' : 'Escribir por WhatsApp'}
        </a>
      )}
      {pagado && reciente?.envio?.id === 'uber' && <PedirUber pedido={{ id }} destino={reciente.destino} />}
      <Link to={a()}>Seguir mirando</Link>
    </main>
  )
}
