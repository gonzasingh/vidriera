import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { conectarMercadoPago, desconectarMercadoPago, enlaceMercadoPago, guardarCobros } from '../servicios/tienda'
import { useDocumento } from '../servicios/useFirestore'
import { cobraOnline } from '../../../compartido/pagos.js'
import { Campo, Confirmar, Etiqueta, useAccion } from './ui'

const CLAVE_NONCE = 'vidriera:mercadopago'
const CREDENCIALES = 'https://www.mercadopago.com.ar/developers/panel/app'

function useEnlace(tiendaId) {
  const [url, setUrl] = useState(undefined)
  useEffect(() => {
    let sigue = true
    const nonce = crypto.randomUUID()
    enlaceMercadoPago({ tiendaId, nonce }).then(
      (r) => {
        if (!sigue) return
        if (r.url) sessionStorage.setItem(CLAVE_NONCE, nonce)
        setUrl(r.url)
      },
      () => sigue && setUrl(null),
    )
    return () => {
      sigue = false
    }
  }, [tiendaId])
  return url
}

function ConToken({ alTerminar }) {
  const { tienda } = useTienda()
  const [token, setToken] = useState('')
  const { ocupado, error, ejecutar } = useAccion()

  const conectar = async (e) => {
    e.preventDefault()
    if (await ejecutar(() => conectarMercadoPago({ tiendaId: tienda.id, token }))) alTerminar()
  }

  return (
    <form className="conexion-mp__token" onSubmit={conectar}>
      <ol className="pasos">
        <li>
          Entrá a{' '}
          <a href={CREDENCIALES} target="_blank" rel="noopener noreferrer">
            Tus integraciones
          </a>{' '}
          con la cuenta donde querés recibir la plata.
        </li>
        <li>Creá una aplicación con Checkout Pro y la API de Orders, y activá producción.</li>
        <li>
          En Configuración de webhooks, Producción, poné <b>{`${window.location.origin}/api/mercadopago`}</b> y marcá
          Order (Mercado Pago).
        </li>
        <li>En Credenciales, Producción, copiá el Access Token y pegalo acá.</li>
      </ol>
      <Campo etiqueta="Access Token" ayuda="Se guarda cifrado y no se vuelve a mostrar.">
        <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} autoFocus />
      </Campo>
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}
      <div className="acciones">
        <button className="btn btn--chico" disabled={ocupado || !token.trim()}>
          {ocupado ? 'Comprobando…' : 'Conectar'}
        </button>
        <button type="button" className="btn btn--suave btn--chico" onClick={alTerminar}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

export default function Cobros() {
  const { tienda } = useTienda()
  const { datos: cuenta } = useDocumento('config', 'mercadopago')
  const [parametros, setParametros] = useSearchParams()
  const [conToken, setConToken] = useState(false)
  const [desconectando, setDesconectando] = useState(false)
  const enlace = useEnlace(tienda.id)
  const llave = useAccion()
  const conexion = useAccion()
  const usado = useRef('')
  const { conectado = false, activo = false, falla = false } = tienda.mercadopago ?? {}
  const cobrando = cobraOnline(tienda)

  const { ejecutar, setError } = conexion
  const estado = parametros.get('estado')
  const codigo = parametros.get('codigo')
  useEffect(() => {
    if (!estado || usado.current === estado) return
    usado.current = estado
    const propio = `${tienda.id}.${sessionStorage.getItem(CLAVE_NONCE)}` === estado
    setParametros({}, { replace: true })
    if (!codigo) setError('No se conectó: Mercado Pago no dio el permiso.')
    else if (!propio) setError('Esa conexión ya no vale. Volvé a tocar Conectar con Mercado Pago.')
    else ejecutar(() => conectarMercadoPago({ tiendaId: tienda.id, codigo }))
  }, [estado, codigo, tienda.id, setParametros, ejecutar, setError])

  const encender = () => llave.ejecutar(() => guardarCobros({ tiendaId: tienda.id, activo: !activo }))
  const desconectar = async () => {
    if (await ejecutar(() => desconectarMercadoPago({ tiendaId: tienda.id }))) setDesconectando(false)
  }

  const resumen = cobrando
    ? 'Al finalizar la compra se puede pagar con Mercado Pago o coordinar por WhatsApp.'
    : falla
      ? 'Mercado Pago dejó de aceptar la conexión. Mientras tanto, el pago se coordina por WhatsApp.'
      : conectado
        ? 'Está apagado: el pago se coordina por WhatsApp.'
        : 'Conectá tu cuenta para encenderlo. Mientras tanto, el pago se coordina por WhatsApp.'

  return (
    <main className="panel__contenido panel__contenido--angosto">
      <header>
        <h1 className="panel__titulo">Cobros</h1>
        <p className="panel__bajada">
          Tus clientes pagan al terminar la compra y la plata entra directo en tu cuenta de Mercado Pago.
        </p>
      </header>

      <div className="encendido" data-activo={cobrando || undefined}>
        <div>
          <b>{cobrando ? 'El carrito cobra con Mercado Pago' : 'Pago online apagado'}</b>
          <p>{resumen}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={cobrando}
          aria-label="Cobrar con Mercado Pago en el carrito"
          className="llave"
          disabled={llave.ocupado || !conectado || falla}
          onClick={encender}
        >
          <i />
        </button>
      </div>
      {llave.error && (
        <p className="aviso aviso--error" role="alert">
          {llave.error}
        </p>
      )}

      <section className="conexion-mp" aria-labelledby="titulo-mercadopago">
        <div className="conexion-mp__cabeza">
          <h2 id="titulo-mercadopago">Mercado Pago</h2>
          <Etiqueta tono={falla ? 'error' : conectado ? 'ok' : 'apagado'}>
            {falla ? 'Hay que volver a conectar' : conectado ? 'Conectado' : 'Sin conectar'}
          </Etiqueta>
        </div>

        {conectado && !falla && (
          <p className="grupo__nota">
            {cuenta?.cuenta && (
              <>
                Los pagos entran en la cuenta <b>{cuenta.cuenta}</b>.{' '}
              </>
            )}
            Se puede pagar con tarjeta, dinero en cuenta, Rapipago y Pago Fácil. Mercado Pago te descuenta su comisión
            de cada cobro: cuanto más tarde elegís recibir la plata, menos cobra.
          </p>
        )}
        {conectado && cuenta?.prueba && (
          <p className="aviso aviso--atencion">
            Es una cuenta de prueba: los pagos no son reales. Antes de vender, conectá la tuya.
          </p>
        )}

        {conexion.error && (
          <p className="aviso aviso--error" role="alert">
            {conexion.error}
          </p>
        )}

        {conexion.ocupado && !desconectando ? (
          <p className="grupo__nota" role="status">
            Conectando tu cuenta…
          </p>
        ) : conToken ? (
          <ConToken alTerminar={() => setConToken(false)} />
        ) : desconectando ? (
          <Confirmar
            textoSi="Sí, desconectar"
            onSi={desconectar}
            onNo={() => setDesconectando(false)}
            ocupado={conexion.ocupado}
          >
            <p>
              <b>¿Desconectar Mercado Pago?</b> Se borra la conexión y el pago vuelve a coordinarse por WhatsApp. Si
              alguien paga con un link que ya abrió, no se va a anotar solo en Ventas.
            </p>
          </Confirmar>
        ) : (
          <div className="acciones">
            {enlace && (
              <a className={`btn btn--chico${conectado && !falla ? ' btn--suave' : ''}`} href={enlace}>
                {conectado && !falla ? 'Cambiar de cuenta' : 'Conectar con Mercado Pago'}
              </a>
            )}
            {enlace === null && (
              <button
                type="button"
                className={`btn btn--chico${conectado && !falla ? ' btn--suave' : ''}`}
                onClick={() => {
                  setError('')
                  setConToken(true)
                }}
              >
                {conectado && !falla ? 'Cambiar de cuenta' : 'Conectar mi cuenta'}
              </button>
            )}
            {conectado && (
              <button
                type="button"
                className="btn btn--peligro-suave btn--chico"
                onClick={() => setDesconectando(true)}
              >
                Desconectar
              </button>
            )}
          </div>
        )}
      </section>

      <section className="seccion" aria-labelledby="titulo-como-llega">
        <h2 className="seccion__titulo" id="titulo-como-llega">
          Cómo te llega
        </h2>
        <ul className="como-llega">
          <li>El pedido entra en Ventas como siempre, con el stock reservado y el estado del pago.</li>
          <li>Cuando se acredita, te avisamos y el cobro queda anotado en Ventas y en Caja.</li>
          <li>Con Rapipago o Pago Fácil, el pedido queda «en proceso» hasta que paguen el cupón.</li>
          <li>Las devoluciones se hacen desde tu cuenta de Mercado Pago y acá se descuentan solas.</li>
        </ul>
      </section>
    </main>
  )
}
