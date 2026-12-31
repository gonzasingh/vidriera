import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexto/Sesion'
import { MEDIOS_DE_COBRO } from './constantes'
import { agregarCobro, cancelarVenta, confirmarPedido } from '../servicios/ventas'
import { useTienda } from '../contexto/Tienda'
import { guardarTienda } from '../servicios/tienda'
import { claveSemana, formatearFecha, formatearHora, rangoSemana } from '../utiles/fechas'
import { urlUber } from '../../../compartido/envios.js'
import { estadoOnline } from '../../../compartido/pagos.js'
import { formatearPrecio } from '../../../compartido/precios.js'
import { cobrado, estadoCobro, origenDe, resumenItems, saldo } from '../utiles/ventas'
import { esNumeroWhatsapp, limpiarNumero, mostrarNumero, urlWhatsapp } from '../utiles/whatsapp'
import { useDatos } from './datos'
import { cobroDe, COBRO_INICIAL, describirSeleccion, ElegirCobro } from './LineasVenta'
import { NuevaVenta, VentaEditor } from './VentaEditor'
import { Campo, Cifras, Confirmar, Etiqueta, ESTADOS_COBRO, Icono, useAccion } from './ui'

const FILTROS = {
  todas: 'Todas',
  saldo: 'Con saldo por cobrar',
  pagadas: 'Pagadas',
  canceladas: 'Canceladas',
}

const pasaFiltro = (venta, filtro) => {
  const estado = estadoCobro(venta)
  if (filtro === 'saldo') return estado === 'debe' || estado === 'parcial'
  if (filtro === 'pagadas') return estado === 'pagada'
  if (filtro === 'canceladas') return estado === 'cancelada'
  return true
}

const normalizar = (texto = '') =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const coincide = (venta, busqueda) =>
  !busqueda ||
  normalizar(`${venta.buyer?.name ?? ''} ${resumenItems(venta)} ${venta.id}`).includes(normalizar(busqueda))

function Ventas() {
  const { ventas } = useDatos()
  const [editando, setEditando] = useState(null)
  const [nueva, setNueva] = useState(false)
  const [filtro, setFiltro] = useState('todas')
  const [busqueda, setBusqueda] = useState('')
  const [parametros, setParametros] = useSearchParams()
  const [senalado, setSenalado] = useState('')
  const buscado = parametros.get('pedido')

  useEffect(() => {
    const venta = buscado && ventas.find((v) => v.id === buscado)
    if (!venta) return
    if (venta.status === 'generada') setSenalado(buscado)
    else setEditando(buscado)
    setParametros({}, { replace: true })
  }, [buscado, ventas, setParametros])

  const pendientes = ventas.filter((v) => v.status === 'generada')
  const registradas = ventas.filter((v) => v.status !== 'generada')
  const confirmadas = registradas.filter((v) => v.status === 'confirmada')

  const estaSemana = claveSemana(new Date())
  const deLaSemana = confirmadas.filter((v) => claveSemana(v.fecha) === estaSemana)
  const cobradoSemana = ventas
    .filter((v) => v.status !== 'cancelada')
    .flatMap((v) => v.payments ?? [])
    .filter((p) => p.at && claveSemana(p.at) === estaSemana)
    .reduce((suma, p) => suma + (Number(p.amount) || 0), 0)
  const conSaldo = confirmadas.filter((v) => saldo(v) > 0)
  const porCobrar = conSaldo.reduce((suma, v) => suma + saldo(v), 0)

  const visibles = registradas.filter((v) => pasaFiltro(v, filtro) && coincide(v, busqueda.trim()))
  const semanas = [...new Set(visibles.map((v) => claveSemana(v.fecha)))].sort((a, b) => b - a)
  const ventaEditada = editando && ventas.find((v) => v.id === editando)

  return (
    <main className="panel__contenido">
      <header className="panel__encabezado">
        <div>
          <h1 className="panel__titulo">Ventas</h1>
          <p className="panel__bajada">
            Pedidos de la tienda, del chat y ventas en persona, por semana de lunes a domingo.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => setNueva(true)}>
          <Icono nombre="mas" />
          Registrar venta
        </button>
      </header>

      <Cifras
        items={[
          {
            rotulo: 'Pedidos por confirmar',
            valor: pendientes.length,
            tono: pendientes.length > 0 ? 'generada' : undefined,
          },
          {
            rotulo: 'Vendido esta semana',
            valor: formatearPrecio(deLaSemana.reduce((s, v) => s + v.total, 0)),
            detalle: `${deLaSemana.length} ${deLaSemana.length === 1 ? 'venta' : 'ventas'}`,
          },
          { rotulo: 'Cobrado esta semana', valor: formatearPrecio(cobradoSemana) },
          {
            rotulo: 'Por cobrar',
            valor: formatearPrecio(porCobrar),
            detalle: `${conSaldo.length} ${conSaldo.length === 1 ? 'venta con saldo' : 'ventas con saldo'}`,
            tono: porCobrar > 0 ? 'error' : undefined,
          },
        ]}
      />

      <NumeroWhatsapp />

      {pendientes.length > 0 && (
        <section className="seccion" aria-labelledby="titulo-pendientes">
          <h2 className="seccion__titulo" id="titulo-pendientes">
            Pedidos por confirmar
          </h2>
          <p className="seccion__texto">
            Llegan desde la tienda o desde el chat de WhatsApp. El stock ya está reservado: si cancelás, vuelve.
          </p>
          <ul className="lista">
            {pendientes.map((venta) => (
              <PedidoPendiente
                key={venta.id}
                venta={venta}
                senalado={venta.id === senalado}
                onEditar={() => setEditando(venta.id)}
              />
            ))}
          </ul>
        </section>
      )}

      <section className="seccion" aria-labelledby="titulo-registro">
        <div className="seccion__cabecera">
          <h2 className="seccion__titulo" id="titulo-registro">
            Registro de ventas
          </h2>
          <div className="filtros">
            <Campo etiqueta="Buscar">
              <input
                type="search"
                placeholder="Cliente o producto"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </Campo>
            <Campo etiqueta="Mostrar">
              <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
                {Object.entries(FILTROS).map(([id, texto]) => (
                  <option key={id} value={id}>
                    {texto}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
        </div>

        {registradas.length === 0 ? (
          <div className="vacio">
            <p className="vacio__titulo">Todavía no hay ventas registradas</p>
            <p>Cuando confirmes un pedido web o registres una venta en persona, aparece acá.</p>
          </div>
        ) : visibles.length === 0 ? (
          <div className="vacio">
            <p className="vacio__titulo">Ninguna venta coincide</p>
            <button
              type="button"
              className="btn btn--suave btn--chico"
              onClick={() => {
                setBusqueda('')
                setFiltro('todas')
              }}
            >
              Ver todas
            </button>
          </div>
        ) : (
          semanas.map((semana) => {
            const lista = visibles.filter((v) => claveSemana(v.fecha) === semana)
            const total = lista.filter((v) => v.status !== 'cancelada').reduce((s, v) => s + v.total, 0)
            return (
              <section key={semana} className="semana" aria-label={rangoSemana(semana)}>
                <h3 className="semana__titulo">
                  {rangoSemana(semana)}
                  <span>{formatearPrecio(total)}</span>
                </h3>
                <ul className="lista">
                  {lista.map((venta) => (
                    <VentaFila key={venta.id} venta={venta} onEditar={() => setEditando(venta.id)} />
                  ))}
                </ul>
              </section>
            )
          })
        )}
      </section>

      {ventaEditada && <VentaEditor venta={ventaEditada} onClose={() => setEditando(null)} />}
      {nueva && <NuevaVenta onClose={() => setNueva(false)} />}
    </main>
  )
}

function NumeroWhatsapp() {
  const { tienda } = useTienda()
  const whatsapp = tienda.whatsapp.numero
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const { ocupado, error, ejecutar, setError } = useAccion()

  const guardar = async (evento) => {
    evento.preventDefault()
    const numero = limpiarNumero(texto)
    if (!esNumeroWhatsapp(numero)) {
      setError('Escribí el número con código de país y de área, por ejemplo 54 381 568 6010.')
      return
    }
    if (await ejecutar(() => guardarTienda({ 'whatsapp.numero': numero }))) setEditando(false)
  }

  return (
    <div className="whatsapp">
      <Icono nombre="chat" className="whatsapp__icono" />
      {editando ? (
        <form className="whatsapp__formulario" onSubmit={guardar}>
          <Campo etiqueta="WhatsApp que recibe los pedidos" ayuda="Con código de país y de área, sin el 0 ni el 15.">
            <input
              inputMode="tel"
              autoComplete="off"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              autoFocus
            />
          </Campo>
          <div className="acciones">
            <button type="button" className="btn btn--suave btn--chico" onClick={() => setEditando(false)}>
              Cancelar
            </button>
            <button className="btn btn--chico" disabled={ocupado}>
              {ocupado ? 'Guardando…' : 'Guardar número'}
            </button>
          </div>
          {error && (
            <p className="aviso aviso--error" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        <>
          <p className="whatsapp__texto">
            {whatsapp
              ? 'Los pedidos llegan por WhatsApp a '
              : 'Todavía no cargaste el WhatsApp que recibe los pedidos.'}
            {whatsapp && (
              <a href={urlWhatsapp(whatsapp)} target="_blank" rel="noopener noreferrer">
                {mostrarNumero(whatsapp)}
              </a>
            )}
          </p>
          <button
            type="button"
            className="btn btn--suave btn--chico"
            onClick={() => {
              setTexto(whatsapp)
              setError('')
              setEditando(true)
            }}
          >
            {whatsapp ? 'Cambiar número' : 'Cargar número'}
          </button>
        </>
      )}
    </div>
  )
}

function EnvioDelPedido({ venta }) {
  const { tienda } = useTienda()
  const envio = venta.shipping
  if (!envio) return null
  const comprador = venta.buyer ?? {}
  const telefono = limpiarNumero(comprador.phone)
  const uber = tienda.envio?.uber ?? {}
  const aviso =
    envio.id === 'uber' && esNumeroWhatsapp(telefono)
      ? `Hola ${String(comprador.name ?? '').split(' ')[0]}! Tu pedido ${venta.id} de ${tienda.nombre} ya está listo. Pedí el Uber Moto desde este link, ya tiene cargados el retiro y tu dirección: ${urlUber(
          { direccion: tienda.direccion, lat: uber.lat, lng: uber.lng, nombre: tienda.nombre },
          [comprador.address, comprador.city].filter(Boolean).join(', '),
        )}`
      : ''
  return (
    <div className="pedido__envio">
      <p>
        <b>{envio.nombre}</b>
        {envio.precio > 0 && ` · ${formatearPrecio(envio.precio)}`}
        {envio.cp && ` · CP ${envio.cp}`}
      </p>
      {aviso && (
        <a
          className="btn btn--suave btn--chico"
          href={urlWhatsapp(telefono, aviso)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icono nombre="chat" />
          Avisar que está listo
        </a>
      )}
    </div>
  )
}

const ESTADOS_ONLINE = {
  aprobado: ['ok', 'Pagado con Mercado Pago'],
  'en-proceso': ['parcial', 'Pago en proceso en Mercado Pago'],
  pendiente: ['apagado', 'Eligió Mercado Pago, todavía no pagó'],
  rechazado: ['error', 'Mercado Pago rechazó el pago'],
  devuelto: ['apagado', 'Pago devuelto en Mercado Pago'],
}

function PagoOnline({ venta }) {
  const estado = estadoOnline(venta)
  if (!estado) return null
  const [tono, texto] = ESTADOS_ONLINE[estado]
  return (
    <div>
      <Etiqueta tono={tono}>{texto}</Etiqueta>
    </div>
  )
}

function PedidoPendiente({ venta, senalado, onEditar }) {
  const { user } = useAuth()
  const { ocupado, error, ejecutar } = useAccion()
  const [accion, setAccion] = useState(null)
  const [cobro, setCobro] = useState(COBRO_INICIAL)
  const fila = useRef(null)

  useEffect(() => {
    if (!senalado) return
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
    fila.current.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'center' })
  }, [senalado])

  const comprador = venta.buyer ?? {}
  const debe = Math.max(0, saldo(venta))
  const pagoOnline = (venta.payments ?? []).some((p) => p.mp)

  const confirmar = (evento) => {
    evento.preventDefault()
    ejecutar(() => confirmarPedido(venta.id, { cobro: cobroDe(cobro, debe), por: user.nombre }))
  }

  return (
    <li className="pedido" ref={fila} data-senalado={senalado || undefined}>
      <div className="pedido__cabecera">
        <div>
          <p className="pedido__cliente">{comprador.name}</p>
          <p className="pedido__meta">
            {formatearFecha(venta.fecha)} {formatearHora(venta.fecha)} · {venta.id.slice(0, 6)}
          </p>
        </div>
        <p className="pedido__total">{formatearPrecio(venta.total)}</p>
      </div>

      <ul className="pedido__items">
        {(venta.items ?? []).map((item, i) => (
          <li key={i}>
            {item.quantity} × {item.name}
            {item.selection?.length > 0 && <span> · {describirSeleccion(item.selection)}</span>}
          </li>
        ))}
      </ul>

      <p className="pedido__entrega">
        {[comprador.address, comprador.city].filter(Boolean).join(', ')}
        {comprador.phone && (
          <>
            {' · '}
            <a href={`tel:${comprador.phone.replace(/[^\d+]/g, '')}`}>{comprador.phone}</a>
          </>
        )}
        {comprador.notes && <span className="pedido__notas">“{comprador.notes}”</span>}
      </p>
      <EnvioDelPedido venta={venta} />
      <PagoOnline venta={venta} />

      {accion === 'confirmar' ? (
        <form className="pedido__confirmar" onSubmit={confirmar}>
          <ElegirCobro valor={cobro} onChange={setCobro} total={debe} idBase={`pedido-${venta.id}`} />
          <div className="acciones">
            <button type="button" className="btn btn--suave btn--chico" onClick={() => setAccion(null)}>
              Volver
            </button>
            <button className="btn btn--chico" disabled={ocupado}>
              {ocupado ? 'Confirmando…' : 'Confirmar venta'}
            </button>
          </div>
        </form>
      ) : accion === 'cancelar' ? (
        <Confirmar
          textoSi="Sí, cancelar pedido"
          onSi={() => ejecutar(() => cancelarVenta(venta.id))}
          onNo={() => setAccion(null)}
          ocupado={ocupado}
        >
          <p>
            <b>¿Cancelar el pedido de {comprador.name}?</b> Las unidades vuelven al stock y el pedido queda en el
            registro como cancelado.
            {pagoOnline && ' Ya está pagado: la plata la devolvés desde tu cuenta de Mercado Pago.'}
          </p>
        </Confirmar>
      ) : (
        <div className="acciones">
          <button
            type="button"
            className="btn btn--chico"
            disabled={ocupado}
            onClick={(e) => (debe > 0 ? setAccion('confirmar') : confirmar(e))}
          >
            <Icono nombre="check" />
            {ocupado ? 'Confirmando…' : 'Confirmar venta'}
          </button>
          <button type="button" className="btn btn--suave btn--chico" onClick={onEditar}>
            <Icono nombre="lapiz" />
            Corregir
          </button>
          <button type="button" className="btn btn--peligro-suave btn--chico" onClick={() => setAccion('cancelar')}>
            Cancelar pedido
          </button>
        </div>
      )}

      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

function VentaFila({ venta, onEditar }) {
  const { user } = useAuth()
  const { ocupado, error, ejecutar } = useAccion()
  const [cobrando, setCobrando] = useState(false)
  const [monto, setMonto] = useState('')
  const [medio, setMedio] = useState('efectivo')

  const estado = estadoCobro(venta)
  const [tono, texto] = ESTADOS_COBRO[estado]
  const debe = saldo(venta)
  const pagado = cobrado(venta)
  const tieneQueDevolver = estado === 'cancelada' && (venta.payments ?? []).some((p) => p.mp)
  const avance = venta.total > 0 ? Math.min(1, pagado / venta.total) : 0

  const cobrar = async (evento) => {
    evento.preventDefault()
    const valor = Math.min(Number(monto) || 0, debe)
    if (!(valor > 0)) return
    if (await ejecutar(() => agregarCobro(venta.id, { amount: valor, method: medio }, user.nombre))) {
      setCobrando(false)
      setMonto('')
    }
  }

  return (
    <li className={`venta${estado === 'cancelada' ? ' venta--cancelada' : ''}`}>
      <button type="button" className="venta__abrir" onClick={onEditar}>
        <span className="venta__cliente">{venta.buyer?.name || 'Sin nombre'}</span>
        <span className="venta__items">{resumenItems(venta)}</span>
        <span className="venta__meta">
          {formatearFecha(venta.fecha)} · {origenDe(venta)}
        </span>
        <span className="sr-only">. Tocá para corregir.</span>
      </button>

      <div className="venta__cobro">
        <p className="venta__montos">
          <b>{formatearPrecio(pagado)}</b> de {formatearPrecio(venta.total)}
        </p>
        <span className="avance" aria-hidden="true">
          <span className="avance__relleno" style={{ '--avance': avance }} />
        </span>
      </div>

      <Etiqueta tono={tieneQueDevolver ? 'error' : tono}>
        {tieneQueDevolver ? 'Cancelada, falta devolver el pago' : texto}
      </Etiqueta>

      <div className="venta__acciones">
        {debe > 0 && estado !== 'cancelada' && !cobrando && (
          <button
            type="button"
            className="btn btn--suave btn--chico"
            onClick={() => {
              setMonto(String(debe))
              setCobrando(true)
            }}
          >
            Cobrar {formatearPrecio(debe)}
          </button>
        )}
        <button type="button" className="icono-boton" onClick={onEditar} aria-label="Corregir venta">
          <Icono nombre="lapiz" />
        </button>
      </div>

      {cobrando && (
        <form className="venta__cobrar" onSubmit={cobrar}>
          <Campo etiqueta="Monto">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max={debe}
              step="1"
              required
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              autoFocus
            />
          </Campo>
          <Campo etiqueta="Medio">
            <select value={medio} onChange={(e) => setMedio(e.target.value)}>
              {Object.entries(MEDIOS_DE_COBRO).map(([id, nombre]) => (
                <option key={id} value={id}>
                  {nombre}
                </option>
              ))}
            </select>
          </Campo>
          <div className="acciones">
            <button type="button" className="btn btn--suave btn--chico" onClick={() => setCobrando(false)}>
              Volver
            </button>
            <button className="btn btn--chico" disabled={ocupado}>
              {ocupado ? 'Guardando…' : 'Registrar cobro'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="aviso aviso--error venta__error" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

export default Ventas
