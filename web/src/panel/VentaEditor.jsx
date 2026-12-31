import { useRef, useState } from 'react'
import { useAuth } from '../contexto/Sesion'
import { MEDIOS_DE_COBRO } from './constantes'
import { actualizarVenta, eliminarVenta, registrarVenta } from '../servicios/ventas'
import { aInputFecha, desdeInputFecha, formatearFecha, formatearHora } from '../utiles/fechas'
import { formatearPrecio } from '../../../compartido/precios.js'
import { calcularCaja, cambiosDeStock, cobrado, esWeb, origenDe, estadoCobro, recalcularItems } from '../utiles/ventas'
import { useDatos } from './datos'
import { filasCaja, filasStock } from './efectos'
import LineasVenta, { claveLinea, cobroDe, COBRO_INICIAL, ElegirCobro } from './LineasVenta'
import { Campo, Confirmar, Dialogo, Efecto, Etiqueta, ESTADOS_COBRO, Icono, useAccion, useDialogo } from './ui'

const aLineas = (items = []) =>
  items.map((item) => ({
    ...item,
    clave: claveLinea(item),
    quantity: String(item.quantity),
    price: String(item.price),
  }))

function FormularioVenta({ venta }) {
  const { user } = useAuth()
  const { productos, ventas, movimientos, caja, pack } = useDatos()
  const { cerrar } = useDialogo()
  const { ocupado, error, ejecutar } = useAccion()
  const [confirmando, setConfirmando] = useState(false)
  const siguiente = useRef(0)

  const [cliente, setCliente] = useState(venta.buyer?.name ?? '')
  const [fecha, setFecha] = useState(aInputFecha(venta.fecha))
  const [status, setStatus] = useState(venta.status)
  const [lineas, setLineas] = useState(() => aLineas(venta.items))
  const [pagos, setPagos] = useState(() =>
    (venta.payments ?? []).map((p) => ({ ...p, amount: String(p.amount), clave: siguiente.current++ })),
  )

  const envio = venta.shipping?.precio ?? 0
  const productosYPrecio = recalcularItems(lineas, pack)
  const calculo = { ...productosYPrecio, total: productosYPrecio.total + envio }
  const pagosValidos = pagos
    .map((p) => ({
      amount: Number(p.amount) || 0,
      method: p.method,
      at: p.at ?? null,
      by: p.by ?? '',
      ...(p.mp && { mp: p.mp }),
    }))
    .filter((p) => p.amount > 0)
  const borrador = { ...venta, status, ...calculo, payments: pagosValidos }
  const pagado = cobrado(borrador)
  const diferencia = Math.round((calculo.total - pagado) * 100) / 100
  const excedido = diferencia < 0

  const cambios = cambiosDeStock(venta, borrador)
  const stock = filasStock(cambios, productos)
  const sinStock = stock.some((fila) => fila.negativo)
  const cajaAntes = calcularCaja({ ventas, movimientos, inicial: caja.inicial }).saldos
  const cajaDespues = calcularCaja({
    ventas: ventas.map((v) => (v.id === venta.id ? borrador : v)),
    movimientos,
    inicial: caja.inicial,
  }).saldos
  const cajaSinVenta = calcularCaja({
    ventas: ventas.filter((v) => v.id !== venta.id),
    movimientos,
    inicial: caja.inicial,
  }).saldos
  const vuelven = filasStock(cambiosDeStock(venta, { ...venta, status: 'cancelada' }), productos)

  const cambiarPago = (clave, campo) => (evento) =>
    setPagos((lista) => lista.map((p) => (p.clave === clave ? { ...p, [campo]: evento.target.value } : p)))

  const agregarPago = () =>
    setPagos((lista) => [
      ...lista,
      {
        clave: siguiente.current++,
        amount: diferencia > 0 ? String(diferencia) : '',
        method: 'efectivo',
        at: Date.now(),
        by: user.nombre,
      },
    ])

  const guardar = async (evento) => {
    evento.preventDefault()
    if (excedido || sinStock || lineas.length === 0) return
    const cambioFecha = fecha !== aInputFecha(venta.fecha)
    const ok = await ejecutar(() =>
      actualizarVenta(venta.id, {
        cliente: cliente.trim(),
        fecha: cambioFecha ? desdeInputFecha(fecha) : null,
        status,
        ...calculo,
        payments: pagosValidos.map((p) => ({ ...p, at: p.at ?? Date.now(), by: p.by ?? user.nombre })),
      }),
    )
    if (ok) cerrar()
  }

  const eliminar = async () => {
    if (await ejecutar(() => eliminarVenta(venta.id))) cerrar()
  }

  const [tono, texto] = ESTADOS_COBRO[estadoCobro(borrador)]
  const comprador = venta.buyer ?? {}

  return (
    <form className="formulario" onSubmit={guardar}>
      {esWeb(venta) && (
        <div className="datos-entrega">
          <p className="datos-entrega__titulo">Datos de entrega</p>
          <p>
            {[comprador.address, comprador.city].filter(Boolean).join(', ')}
            {comprador.phone && ` · Tel. ${comprador.phone}`}
          </p>
          {venta.shipping && (
            <p>
              {venta.shipping.nombre}
              {envio > 0 && `: ${formatearPrecio(envio)}`}
            </p>
          )}
          {comprador.notes && <p>Notas: {comprador.notes}</p>}
          {(comprador.email || venta.userEmail) && <p>{comprador.email || venta.userEmail}</p>}
        </div>
      )}

      <fieldset className="grupo">
        <legend className="grupo__titulo">Datos</legend>
        <div className="campos">
          <Campo etiqueta="Cliente">
            <input value={cliente} maxLength={120} onChange={(e) => setCliente(e.target.value)} />
          </Campo>
          <Campo etiqueta="Fecha de la venta">
            <input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Campo>
          <Campo etiqueta="Estado" ayuda={status === 'cancelada' ? 'Las unidades vuelven al stock.' : undefined}>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {venta.status === 'generada' && <option value="generada">Por confirmar (pedido web)</option>}
              <option value="confirmada">Confirmada</option>
              <option value="cancelada">Cancelada</option>
            </select>
          </Campo>
        </div>
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Productos</legend>
        <LineasVenta lineas={lineas} onChange={setLineas} productos={productos} minimo={1} />
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Cobros</legend>
        {pagos.length === 0 && <p className="grupo__nota">Todavía no hay cobros registrados.</p>}
        <ul className="lineas">
          {pagos.map((p, i) => (
            <li key={p.clave} className="cobro">
              <Campo etiqueta={`Cobro ${i + 1}`}>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={p.amount}
                  onChange={cambiarPago(p.clave, 'amount')}
                />
              </Campo>
              <Campo etiqueta="Medio">
                <select value={p.method} onChange={cambiarPago(p.clave, 'method')}>
                  {Object.entries(MEDIOS_DE_COBRO).map(([id, nombre]) => (
                    <option key={id} value={id}>
                      {nombre}
                    </option>
                  ))}
                </select>
              </Campo>
              <p className="cobro__fecha">{p.at ? `${formatearFecha(p.at)} ${formatearHora(p.at)}` : ''}</p>
              <button
                type="button"
                className="icono-boton icono-boton--peligro"
                onClick={() => setPagos((lista) => lista.filter((x) => x.clave !== p.clave))}
                aria-label={`Quitar el cobro ${i + 1}`}
              >
                <Icono nombre="papelera" />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn--suave btn--chico" onClick={agregarPago}>
          <Icono nombre="mas" />
          Agregar cobro
        </button>
      </fieldset>

      <div className="balance">
        <div>
          <span className="balance__rotulo">{envio > 0 ? 'Total con envío' : 'Total'}</span>
          <b>{formatearPrecio(calculo.total)}</b>
        </div>
        <div>
          <span className="balance__rotulo">Cobrado</span>
          <b>{formatearPrecio(pagado)}</b>
        </div>
        <div>
          <span className="balance__rotulo">{excedido ? 'Cobrado de más' : 'Saldo'}</span>
          <b>{formatearPrecio(Math.abs(diferencia))}</b>
        </div>
        <Etiqueta tono={tono}>{texto}</Etiqueta>
      </div>

      {excedido && (
        <p className="aviso aviso--error" role="alert">
          Los cobros suman {formatearPrecio(pagado)} y la venta vale {formatearPrecio(calculo.total)}. Corregí un monto
          antes de guardar.
        </p>
      )}
      {sinStock && (
        <p className="aviso aviso--error" role="alert">
          No alcanza el stock para ese cambio. Revisá las cantidades.
        </p>
      )}

      <Efecto titulo="Al guardar, así quedan" filas={[...stock, ...filasCaja(cajaAntes, cajaDespues)]} />

      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}

      {confirmando ? (
        <Confirmar textoSi="Sí, eliminar venta" onSi={eliminar} onNo={() => setConfirmando(false)} ocupado={ocupado}>
          <p>
            <b>¿Eliminar esta venta?</b> Se borra del registro y no se puede deshacer.
            {vuelven.length > 0 && ' Sus unidades vuelven al stock.'}
          </p>
          <Efecto titulo="Así quedan" filas={[...vuelven, ...filasCaja(cajaAntes, cajaSinVenta)]} />
        </Confirmar>
      ) : (
        <div className="acciones acciones--pie">
          <button
            type="button"
            className="btn btn--peligro-suave"
            onClick={() => setConfirmando(true)}
            disabled={ocupado}
          >
            <Icono nombre="papelera" />
            Eliminar venta
          </button>
          <span className="acciones__relleno" />
          <button type="button" className="btn btn--suave" onClick={cerrar} disabled={ocupado}>
            Cancelar
          </button>
          <button className="btn" disabled={ocupado || excedido || sinStock || lineas.length === 0}>
            {ocupado ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      )}
    </form>
  )
}

export function VentaEditor({ venta, onClose }) {
  const origen = origenDe(venta)
  return (
    <Dialogo
      titulo="Corregir venta"
      subtitulo={`${origen} · ${formatearFecha(venta.fecha)} ${formatearHora(venta.fecha)} · ${venta.id.slice(0, 6)}`}
      onClose={onClose}
      ancho
    >
      <FormularioVenta venta={venta} />
    </Dialogo>
  )
}

function FormularioNuevaVenta() {
  const { user } = useAuth()
  const { productos, ventas, movimientos, caja, pack } = useDatos()
  const { cerrar } = useDialogo()
  const { ocupado, error, ejecutar } = useAccion()
  const [cliente, setCliente] = useState('')
  const [lineas, setLineas] = useState([])
  const [cobro, setCobro] = useState(COBRO_INICIAL)

  const calculo = recalcularItems(lineas, pack)
  const pago = cobroDe(cobro, calculo.total)
  const borrador = { status: 'confirmada', ...calculo, payments: pago ? [pago] : [] }
  const stock = filasStock(cambiosDeStock(null, borrador), productos)
  const sinStock = stock.some((fila) => fila.negativo)
  const cajaAntes = calcularCaja({ ventas, movimientos, inicial: caja.inicial }).saldos
  const cajaDespues = calcularCaja({ ventas: [...ventas, borrador], movimientos, inicial: caja.inicial }).saldos

  const guardar = async (evento) => {
    evento.preventDefault()
    if (lineas.length === 0 || sinStock) return
    const ok = await ejecutar(() =>
      registrarVenta({ cliente: cliente.trim(), ...calculo, cobro: pago, por: user.nombre }),
    )
    if (ok) cerrar()
  }

  return (
    <form className="formulario" onSubmit={guardar}>
      <fieldset className="grupo">
        <legend className="grupo__titulo">Productos</legend>
        {lineas.length === 0 && <p className="grupo__nota">Elegí el primer producto de la venta.</p>}
        <LineasVenta lineas={lineas} onChange={setLineas} productos={productos} />
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Cliente</legend>
        <Campo etiqueta="Nombre (opcional)">
          <input value={cliente} maxLength={120} onChange={(e) => setCliente(e.target.value)} />
        </Campo>
      </fieldset>

      {lineas.length > 0 && (
        <ElegirCobro valor={cobro} onChange={setCobro} total={calculo.total} idBase="nueva-venta" />
      )}

      {sinStock && (
        <p className="aviso aviso--error" role="alert">
          No alcanza el stock para esa cantidad.
        </p>
      )}

      <Efecto titulo="Al registrarla, así quedan" filas={[...stock, ...filasCaja(cajaAntes, cajaDespues)]} />

      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}

      <div className="acciones acciones--pie">
        <span className="acciones__relleno" />
        <button type="button" className="btn btn--suave" onClick={cerrar} disabled={ocupado}>
          Cancelar
        </button>
        <button className="btn" disabled={ocupado || lineas.length === 0 || sinStock}>
          {ocupado ? 'Registrando…' : `Registrar venta${lineas.length ? ` de ${formatearPrecio(calculo.total)}` : ''}`}
        </button>
      </div>
    </form>
  )
}

export function NuevaVenta({ onClose }) {
  return (
    <Dialogo
      titulo="Registrar venta"
      subtitulo="Para ventas en persona o por mensaje. Descuenta el stock al guardarla."
      onClose={onClose}
      ancho
    >
      <FormularioNuevaVenta />
    </Dialogo>
  )
}
