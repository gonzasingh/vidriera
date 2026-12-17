import { arrayUnion, db, doc, runTransaction, serverTimestamp, Timestamp, updateDoc } from '../firebase/sdk'
import { coleccion, documento } from './rutas'
import { cambiosDeStock } from '../utiles/ventas'

export class ErrorVisible extends Error {}

const prepararStock = async (transaccion, cambios) => {
  const ids = Object.keys(cambios)
  const referencias = ids.map((id) => documento('products', id))
  const productos = await Promise.all(referencias.map((ref) => transaccion.get(ref)))

  productos.forEach((producto, i) => {
    const cambio = cambios[ids[i]]
    if (!producto.exists()) {
      if (cambio > 0) throw new ErrorVisible('Uno de los productos de la venta ya no existe en el catálogo.')
      return
    }
    const { name, stock } = producto.data()
    if (stock - cambio < 0) {
      throw new ErrorVisible(`No hay stock suficiente de ${name}: quedan ${stock} y la venta necesita ${cambio}.`)
    }
  })

  return () =>
    productos.forEach((producto, i) => {
      if (producto.exists()) {
        transaccion.update(referencias[i], { stock: producto.data().stock - cambios[ids[i]] })
      }
    })
}

const pago = ({ amount, method }, por) => ({ amount: Number(amount), method, at: Date.now(), by: por })

export const confirmarPedido = async (id, { cobro, por }) => {
  const cambios = { status: 'confirmada', confirmedAt: serverTimestamp() }
  if (cobro?.amount > 0) cambios.payments = arrayUnion(pago(cobro, por))
  await updateDoc(documento('orders', id), cambios)
}

export const cancelarVenta = async (id) => {
  await runTransaction(db, async (transaccion) => {
    const referencia = documento('orders', id)
    const venta = await transaccion.get(referencia)
    if (!venta.exists()) throw new ErrorVisible('Esa venta ya no existe.')
    if (venta.data().status === 'cancelada') return

    const escribirStock = await prepararStock(
      transaccion,
      cambiosDeStock(venta.data(), { ...venta.data(), status: 'cancelada' }),
    )
    escribirStock()
    transaccion.update(referencia, { status: 'cancelada', cancelledAt: serverTimestamp() })
  })
}

export const registrarVenta = async ({ cliente, items, subtotal, discount, total, cobro, por }) => {
  const referencia = doc(coleccion('orders'))
  const venta = {
    source: 'local',
    status: 'confirmada',
    buyer: { name: cliente || 'Venta en persona' },
    items,
    subtotal,
    discount,
    total,
    payments: cobro?.amount > 0 ? [pago(cobro, por)] : [],
    createdBy: por,
    date: serverTimestamp(),
  }

  await runTransaction(db, async (transaccion) => {
    const escribirStock = await prepararStock(transaccion, cambiosDeStock(null, venta))
    escribirStock()
    transaccion.set(referencia, venta)
  })
  return referencia.id
}

export const agregarCobro = async (id, cobro, por) => {
  await updateDoc(documento('orders', id), { payments: arrayUnion(pago(cobro, por)) })
}

export const actualizarVenta = async (id, { cliente, fecha, status, items, subtotal, discount, total, payments }) => {
  await runTransaction(db, async (transaccion) => {
    const referencia = documento('orders', id)
    const guardada = await transaccion.get(referencia)
    if (!guardada.exists()) throw new ErrorVisible('Esa venta ya no existe.')
    const antes = guardada.data()

    const cambios = {
      buyer: { ...(antes.buyer ?? {}), name: cliente || antes.buyer?.name || 'Sin nombre' },
      status,
      items,
      subtotal,
      discount,
      total,
      payments,
      updatedAt: serverTimestamp(),
    }
    if (fecha) cambios.date = Timestamp.fromDate(fecha)

    const escribirStock = await prepararStock(transaccion, cambiosDeStock(antes, { ...antes, ...cambios }))
    escribirStock()
    transaccion.update(referencia, cambios)
  })
}

export const eliminarVenta = async (id) => {
  await runTransaction(db, async (transaccion) => {
    const referencia = documento('orders', id)
    const venta = await transaccion.get(referencia)
    if (!venta.exists()) return

    const escribirStock = await prepararStock(
      transaccion,
      cambiosDeStock(venta.data(), { ...venta.data(), status: 'cancelada' }),
    )
    escribirStock()
    transaccion.delete(referencia)
  })
}
