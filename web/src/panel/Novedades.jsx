import { esApple, instalada, useInstalar } from '../instalar'
import { USA_MEMORIA } from '../modo'
import { formatearFechaCorta } from '../utiles/fechas'
import { textoDeNovedad } from '../../../compartido/novedades.js'
import { ICONOS_NOVEDAD } from './constantes'
import { SOPORTE } from './notificaciones'
import { Dialogo, Icono, useDialogo } from './ui'

const TIPOS = [
  ['pedidos', 'Pedidos', 'Los que llegan de la tienda o cierra el agente, y cuando te los pagan online'],
  ['chats', 'Chats', 'Cuando escribe alguien nuevo o hace falta que contestes vos'],
  ['stock', 'Stock', 'Cuando un pedido agota un producto o deja pocas unidades'],
]

const MINUTO = 60000
const enCelular = () => matchMedia('(pointer: coarse)').matches

const haceCuanto = (fecha) => {
  if (!fecha) return ''
  const minutos = Math.round((Date.now() - fecha.getTime()) / MINUTO)
  if (minutos < 1) return 'Recién'
  if (minutos < 60) return `${minutos} min`
  if (minutos < 24 * 60) return `${Math.round(minutos / 60)} h`
  return formatearFechaCorta(fecha)
}

function Ajuste({ titulo, detalle, marcado, onCambiar, disabled }) {
  return (
    <div className="ajuste">
      <div>
        <b>{titulo}</b>
        <p>{detalle}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={marcado}
        aria-label={titulo}
        className="llave"
        disabled={disabled}
        onClick={() => onCambiar(!marcado)}
      >
        <i />
      </button>
    </div>
  )
}

function Instalar() {
  const instalar = useInstalar()
  if (USA_MEMORIA || instalada()) return null
  const pasos = esApple
    ? 'En Safari, tocá Compartir y después «Agregar a inicio».'
    : enCelular()
      ? 'En Chrome, abrí el menú de los tres puntos y elegí «Agregar a la pantalla principal».'
      : 'En Chrome o Edge, tocá el ícono de instalar que aparece en la barra de direcciones.'
  return (
    <section className="novedades__caja novedades__instalar">
      <div>
        <h3>Instalá el panel como app</h3>
        <p>{instalar ? 'Queda con el logo de tu tienda y abre directo en tu panel.' : pasos}</p>
      </div>
      {instalar && (
        <button type="button" className="btn btn--chico" onClick={instalar}>
          Instalar
        </button>
      )}
    </section>
  )
}

function Fila({ tipo, titulo, detalle, cuando, onVer }) {
  const { cerrar } = useDialogo()
  return (
    <li>
      <button
        type="button"
        className="novedades__fila"
        onClick={() => {
          onVer()
          cerrar()
        }}
      >
        <span className={`novedades__icono novedad--${tipo}`}>
          <Icono nombre={ICONOS_NOVEDAD[tipo]} />
        </span>
        <span className="novedades__texto">
          <b>{titulo}</b>
          <span>{detalle}</span>
        </span>
        {cuando && <time>{cuando}</time>}
      </button>
    </li>
  )
}

const resumenDeStock = ({ agotados, justos }) =>
  [
    agotados > 0 && (agotados === 1 ? '1 producto agotado' : `${agotados} productos agotados`),
    justos > 0 && (justos === 1 ? '1 con pocas unidades' : `${justos} con pocas unidades`),
  ]
    .filter(Boolean)
    .join(' y ')

export default function Novedades({ pendientes, stock, avisos, onVer, onProbar, onClose }) {
  const donde = enCelular() ? 'este celular' : 'esta computadora'
  const bloqueados = SOPORTE === 'si' && !USA_MEMORIA && avisos.permiso === 'denied'
  const enStock = resumenDeStock(stock)

  const detalle = USA_MEMORIA
    ? 'En el ejemplo no salen de esta pantalla. En tu panel llegan aunque lo tengas cerrado.'
    : SOPORTE === 'instalar'
      ? 'En iPhone y iPad funcionan con el panel instalado. Los pasos están más abajo.'
      : SOPORTE === 'no'
        ? 'Este navegador no los permite. Probá con Chrome, Edge, Firefox o Safari al día.'
        : bloqueados
          ? 'Están bloqueados en el navegador. Tocá el candado al lado de la dirección, permití las notificaciones y volvé a prenderlos.'
          : 'Llegan aunque el panel esté cerrado.'

  return (
    <Dialogo
      titulo="Notificaciones"
      subtitulo={pendientes.length > 0 ? 'Lo que espera una respuesta tuya' : 'Estás al día'}
      onClose={onClose}
    >
      <div className="novedades">
        {(pendientes.length > 0 || enStock) && (
          <ul className="novedades__lista">
            {pendientes.map((n) => {
              const { titulo, detalle: que } = textoDeNovedad(n)
              return (
                <Fila
                  key={n.clave}
                  tipo={n.tipo}
                  titulo={titulo}
                  detalle={que}
                  cuando={haceCuanto(n.fecha)}
                  onVer={() => onVer(n)}
                />
              )
            })}
            {enStock && (
              <Fila tipo="stock" titulo="Revisá el stock" detalle={enStock} onVer={() => onVer({ tipo: 'stock' })} />
            )}
          </ul>
        )}

        <section className="novedades__caja">
          <Ajuste
            titulo={`Avisos en ${donde}`}
            detalle={detalle}
            marcado={avisos.activo}
            disabled={avisos.ocupado || SOPORTE !== 'si' || bloqueados}
            onCambiar={(si) => (si ? avisos.prender() : avisos.apagar())}
          />
          {avisos.error && (
            <p className="aviso aviso--error" role="alert">
              {avisos.error}
            </p>
          )}
          {avisos.activo && (
            <button type="button" className="btn btn--suave btn--chico" disabled={avisos.ocupado} onClick={onProbar}>
              Mandar una prueba
            </button>
          )}
        </section>

        <section className="novedades__caja">
          <h3>Qué te avisamos</h3>
          {TIPOS.map(([id, titulo, que]) => (
            <Ajuste
              key={id}
              titulo={titulo}
              detalle={que}
              marcado={avisos.ajustes[id]}
              onCambiar={(si) => avisos.ajustar(id, si)}
            />
          ))}
        </section>

        <Instalar />
      </div>
    </Dialogo>
  )
}
