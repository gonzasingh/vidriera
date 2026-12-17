import { calcularPrecios } from '../../../compartido/precios.js'

const redondear = (n) => Math.round(n * 100) / 100

export const cobrado = (venta) =>
  redondear((venta.payments ?? []).reduce((suma, pago) => suma + (Number(pago.amount) || 0), 0))

export const saldo = (venta) => redondear((venta.total ?? 0) - cobrado(venta))

export const estadoCobro = (venta) => {
  if (venta.status === 'cancelada') return 'cancelada'
  if (venta.status === 'generada') return 'generada'
  const pagado = cobrado(venta)
  if (pagado >= venta.total) return 'pagada'
  return pagado > 0 ? 'parcial' : 'debe'
}

const ORIGENES = { web: 'Pedido web', whatsapp: 'Chat de WhatsApp', local: 'Venta en persona' }
export const origenDe = (venta) => ORIGENES[venta.source ?? 'web'] ?? ORIGENES.web
export const esWeb = (venta) => venta.source !== 'local'

export const recalcularItems = (items, pack) => {
  const { lines, subtotal, discount, totalPrice } = calcularPrecios(
    items.map((item) => ({
      ...item,
      quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
      price: Math.max(0, Number(item.price) || 0),
    })),
    pack,
  )

  return {
    items: lines.map((linea) => ({
      id: linea.id,
      name: linea.name,
      selection: linea.selection ?? [],
      quantity: linea.quantity,
      price: linea.price,
      priceX10: linea.priceX10 ?? null,
      packUnits: linea.unidadesPack,
      subtotal: linea.subtotal,
    })),
    subtotal,
    discount,
    total: totalPrice,
  }
}

export const unidadesTomadas = (venta) => {
  if (!venta || venta.status === 'cancelada') return {}
  return (venta.items ?? []).reduce((acumulado, item) => {
    if (!item.id) return acumulado
    return { ...acumulado, [item.id]: (acumulado[item.id] ?? 0) + (Number(item.quantity) || 0) }
  }, {})
}

export const cambiosDeStock = (antes, despues) => {
  const a = unidadesTomadas(antes)
  const b = unidadesTomadas(despues)
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].reduce((cambios, id) => {
    const diferencia = (b[id] ?? 0) - (a[id] ?? 0)
    return diferencia === 0 ? cambios : { ...cambios, [id]: diferencia }
  }, {})
}

export const calcularCaja = ({ ventas, movimientos, inicial }) => {
  const saldos = { efectivo: Number(inicial?.efectivo) || 0, cuenta: Number(inicial?.cuenta) || 0 }
  const porDestino = {}

  ventas
    .filter((venta) => venta.status !== 'cancelada')
    .forEach((venta) =>
      (venta.payments ?? []).forEach((pago) => {
        const cuenta = pago.method === 'efectivo' ? 'efectivo' : 'cuenta'
        saldos[cuenta] += Number(pago.amount) || 0
      }),
    )

  movimientos.forEach((movimiento) => {
    const cuenta = movimiento.method === 'efectivo' ? 'efectivo' : 'cuenta'
    const monto = Number(movimiento.amount) || 0
    saldos[cuenta] += movimiento.type === 'ingreso' ? monto : -monto
    if (movimiento.type === 'egreso') {
      porDestino[movimiento.category] = (porDestino[movimiento.category] ?? 0) + monto
    }
  })

  return {
    saldos: { efectivo: redondear(saldos.efectivo), cuenta: redondear(saldos.cuenta) },
    porDestino,
  }
}

export const resumenItems = (venta) => (venta.items ?? []).map((item) => `${item.quantity} × ${item.name}`).join(', ')
