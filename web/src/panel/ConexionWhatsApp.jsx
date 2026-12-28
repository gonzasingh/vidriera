import { useEffect, useState } from 'react'
import { useTienda } from '../contexto/Tienda'
import { conectarMeta, pedirQr, usarWhatsAppWeb } from '../servicios/tienda'
import { useDocumento } from '../servicios/useFirestore'
import { mostrarNumero } from '../utiles/whatsapp'
import Gota from '../vidrio/Gota'
import { enMs } from '../../../compartido/planes.js'
import { Campo, Etiqueta, useAccion } from './ui'

const SIN_SENAL = 12 * 60000

const fecha = (ms) =>
  new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(ms)

export function problemaDeMeta(whatsapp, ahora = Date.now()) {
  if (whatsapp?.via !== 'meta' || !whatsapp.conectado) return null
  const { falla, tokenVence } = whatsapp
  if (falla?.codigo === 190 || (tokenVence > 0 && tokenVence < ahora)) {
    return {
      grave: true,
      texto:
        'El token de Meta venció o lo dieron de baja: el agente contesta en el panel, pero las respuestas no llegan a WhatsApp. Cargá un token permanente.',
    }
  }
  if (falla?.codigo === 131030) {
    return {
      grave: true,
      texto: 'Meta no deja escribirle a ese número. Con el número de prueba, agregalo como destinatario en Meta.',
    }
  }
  if (falla?.codigo === 131047) {
    return {
      grave: true,
      texto: 'Pasaron más de 24 horas desde el último mensaje del cliente y Meta no deja escribirle sin una plantilla.',
    }
  }
  if (falla) return { grave: true, texto: `Las respuestas del agente no llegan a WhatsApp. ${falla.mensaje}` }
  if (tokenVence > 0) {
    return {
      grave: false,
      texto: `El token que cargaste vence el ${fecha(tokenVence)}. Ahí el agente deja de llegar a WhatsApp: cargá uno permanente antes.`,
    }
  }
  return null
}
const QR_VIEJO = 5 * 60000

function PorWeb() {
  const { datos: estado, cargando } = useDocumento('privado', 'whatsapp')
  const { error, ejecutar } = useAccion()
  const [pedido, setPedido] = useState(0)
  const [ahora, setAhora] = useState(Date.now)

  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 5000)
    return () => clearInterval(reloj)
  }, [])

  if (cargando) return null
  const vivo = ahora - (enMs(estado?.latido) ?? 0) < SIN_SENAL
  const qrVigente =
    estado?.estado === 'esperando_qr' && estado.qr && ahora - (enMs(estado.actualizado) ?? ahora) < QR_VIEJO

  if (estado?.estado === 'conectado') {
    return (
      <>
        <Etiqueta tono={vivo ? 'ok' : 'error'}>
          {vivo ? `Conectado: ${mostrarNumero(estado.numero)}` : 'El servicio está apagado'}
        </Etiqueta>
        <p className="grupo__nota">
          {vivo
            ? 'Para desconectarlo: en el celular, WhatsApp, Dispositivos vinculados, Vidriera, Cerrar sesión.'
            : 'Los mensajes quedan sin contestar hasta que vuelva. Avisale a quien administra tu tienda.'}
        </p>
      </>
    )
  }
  if (qrVigente) {
    return (
      <div className="vincular">
        <img src={estado.qr} alt="Código QR para vincular WhatsApp" width="220" height="220" />
        <ol>
          <li>Abrí WhatsApp en el celular de la tienda.</li>
          <li>Tocá Dispositivos vinculados y Vincular un dispositivo.</li>
          <li>Apuntá la cámara a este código.</li>
        </ol>
      </div>
    )
  }
  const esperando = pedido && ahora - pedido < 30000
  return (
    <>
      <p className="grupo__nota">
        {pedido && !esperando
          ? 'El servicio de WhatsApp no respondió. Probá de nuevo o avisale a quien administra tu tienda.'
          : 'Tené a mano el celular de la tienda para escanear el código.'}
      </p>
      <button
        type="button"
        className="btn btn--suave btn--chico"
        disabled={Boolean(esperando)}
        onClick={() => {
          setPedido(Date.now())
          setAhora(Date.now())
          ejecutar(pedirQr)
        }}
      >
        {esperando ? 'Generando…' : 'Generar código QR'}
      </button>
      {error && <p className="aviso aviso--error">{error}</p>}
      <p className="grupo__nota">
        WhatsApp Web no es la vía oficial: Meta puede bloquear números que mandan muchos mensajes. Usá un número
        dedicado a la tienda.
      </p>
    </>
  )
}

function PorMeta() {
  const { tienda } = useTienda()
  const { ocupado, error, ejecutar } = useAccion()
  const [datos, setDatos] = useState({
    phoneNumberId: tienda.whatsapp.phoneNumberId ?? '',
    wabaId: tienda.whatsapp.wabaId ?? '',
    token: '',
  })
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }))
  const conectado = tienda.whatsapp.via === 'meta' && tienda.whatsapp.conectado
  const avisosA = tienda.whatsapp.avisosA ?? ''
  const avisosAca = avisosA.endsWith('/api/whatsapp')
  const problema = problemaDeMeta(tienda.whatsapp)

  return (
    <>
      {conectado && (
        <Etiqueta tono={problema?.grave ? 'error' : 'ok'}>
          {problema?.grave ? 'Conectado, pero no llegan los mensajes' : 'Conectado con la API oficial'}
        </Etiqueta>
      )}
      {problema && (
        <div className={`aviso ${problema.grave ? 'aviso--error' : 'aviso--atencion'}`} role="alert">
          <p>{problema.texto}</p>
          <p>
            Se genera en business.facebook.com, Configuración del negocio, Usuarios del sistema: creá uno con rol de
            administrador, asignale la app y la cuenta de WhatsApp, y tocá Generar token con vencimiento Nunca y los
            permisos whatsapp_business_messaging y whatsapp_business_management.
          </p>
        </div>
      )}
      {conectado && !tienda.whatsapp.wabaId && (
        <p className="aviso aviso--error">
          Volvé a conectar con el identificador de la cuenta de WhatsApp Business para que lleguen los mensajes.
        </p>
      )}
      {conectado && avisosA && !avisosAca && (
        <p className="aviso aviso--error">
          Meta manda los mensajes a {avisosA} y no a este sitio. En Meta, WhatsApp, Configuración, poné
          {` ${window.location.origin}/api/whatsapp `}como URL de devolución de llamada.
        </p>
      )}
      <div className="campos">
        <Campo etiqueta="Identificador del número" ayuda="En Meta for Developers, WhatsApp, Configuración de la API.">
          <input
            inputMode="numeric"
            autoComplete="off"
            value={datos.phoneNumberId}
            onChange={cambiar('phoneNumberId')}
          />
        </Campo>
        <Campo
          etiqueta="Identificador de la cuenta de WhatsApp Business"
          ayuda="En la misma pantalla, al lado del identificador del número."
        >
          <input inputMode="numeric" autoComplete="off" value={datos.wabaId} onChange={cambiar('wabaId')} />
        </Campo>
        <Campo etiqueta="Token permanente" ayuda="Se guarda cifrado. No se vuelve a mostrar.">
          <input type="password" autoComplete="off" value={datos.token} onChange={cambiar('token')} />
        </Campo>
      </div>
      <button
        type="button"
        className="btn btn--suave btn--chico"
        disabled={ocupado || !datos.token || !datos.phoneNumberId || !datos.wabaId}
        onClick={async () => {
          if (await ejecutar(() => conectarMeta({ tiendaId: tienda.id, ...datos })))
            setDatos((d) => ({ ...d, token: '' }))
        }}
      >
        {ocupado ? 'Comprobando…' : conectado ? 'Cambiar conexión' : 'Conectar'}
      </button>
      {error && <p className="aviso aviso--error">{error}</p>}
    </>
  )
}

export default function ConexionWhatsApp() {
  const { tienda } = useTienda()
  const [via, setVia] = useState(tienda.whatsapp.via ?? 'web')
  const { error, ejecutar } = useAccion()

  const elegir = (nueva) => {
    setVia(nueva)
    if (nueva === 'web' && tienda.whatsapp.via === 'meta') ejecutar(() => usarWhatsAppWeb({ tiendaId: tienda.id }))
  }

  return (
    <fieldset className="grupo">
      <legend className="grupo__titulo">WhatsApp</legend>
      <div className="segmentado" role="radiogroup" aria-label="Cómo se conecta">
        <Gota hacia="input:checked + span" clave={via} />
        {[
          ['web', 'Con código QR'],
          ['meta', 'API oficial de Meta'],
        ].map(([id, texto]) => (
          <label key={id} className="segmentado__opcion">
            <input type="radio" name="via" checked={via === id} onChange={() => elegir(id)} />
            <span>{texto}</span>
          </label>
        ))}
      </div>
      {via === 'web' ? <PorWeb /> : <PorMeta />}
      {error && <p className="aviso aviso--error">{error}</p>}
    </fieldset>
  )
}
