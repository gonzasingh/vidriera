export const POR_MERCADOPAGO = 'mercadopago'

const redondear = (n) => Math.round(n * 100) / 100

export const cobrado = (venta) =>
  redondear((venta.payments ?? []).reduce((suma, pago) => suma + (Number(pago.amount) || 0), 0))

export const saldo = (venta) => redondear((venta.total ?? 0) - cobrado(venta))

export const cobraOnline = (tienda) => {
  const { conectado, activo, falla } = tienda?.mercadopago ?? {}
  return Boolean(conectado && activo && !falla)
}

const EN_PROCESO = ['processing', 'action_required']
const DEVUELTO = ['refunded', 'charged_back']

export const sigueAbierta = (estado) => estado === 'created' || EN_PROCESO.includes(estado)

export const puedeCambiar = (estado) => estado === 'failed' || sigueAbierta(estado)

export const montoAcreditado = ({ estado, monto, devuelto = 0 }) =>
  estado === 'processed' ? Math.max(0, redondear(monto - devuelto)) : 0

export const estadoOnline = (venta) => {
  if (!venta?.mercadopago) return null
  if ((venta.payments ?? []).some((p) => p.mp)) return 'aprobado'
  const intentos = Object.values(venta.mercadopago.ordenes ?? {})
  if (intentos.some((e) => EN_PROCESO.includes(e))) return 'en-proceso'
  if (intentos.some((e) => DEVUELTO.includes(e))) return 'devuelto'
  return intentos.includes('failed') && !intentos.includes('created') ? 'rechazado' : 'pendiente'
}

export const anotarPago = (pagos = [], pago) => {
  const monto = montoAcreditado(pago)
  const previo = pagos.find((p) => p.mp === pago.id)
  if (!previo && monto === 0) return pagos
  if (monto === 0) return pagos.filter((p) => p !== previo)
  if (previo) return pagos.map((p) => (p === previo ? { ...p, amount: monto } : p))
  return [...pagos, { amount: monto, method: POR_MERCADOPAGO, at: pago.cuando, by: 'Mercado Pago', mp: pago.id }]
}

export const itemsACobrar = (id, venta) => {
  const falta = saldo(venta)
  const envio = venta.shipping?.precio ?? 0
  const detalle = [
    ...(venta.items ?? []).map((item) => ({
      titulo: `${item.quantity} × ${item.name}${item.selection?.length ? ` (${item.selection.map((s) => s.value).join(', ')})` : ''}`,
      monto: item.subtotal,
    })),
    ...(envio > 0 ? [{ titulo: `Envío: ${venta.shipping.nombre}`, monto: envio }] : []),
  ].filter((item) => item.monto > 0)
  const suma = redondear(detalle.reduce((total, item) => total + item.monto, 0))
  return suma === falta ? detalle : [{ titulo: `Pedido ${id}`, monto: falta }]
}
