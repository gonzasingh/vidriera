import { formatearPrecio } from './precios.js'
import { telefonoLegible } from './telefono.js'

export const STOCK_BAJO = 5

export const AJUSTES = { pedidos: true, chats: true, stock: true }
export const AJUSTE_DE = { pedido: 'pedidos', pago: 'pedidos', chat: 'chats', stock: 'stock' }

const recortar = (texto, max) => {
  const limpio = String(texto ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  return limpio.length > max ? `${limpio.slice(0, max - 1).trimEnd()}…` : limpio
}

export const quedaPoco = (antes, ahora) => (antes > 0 && ahora <= 0) || (antes > STOCK_BAJO && ahora <= STOCK_BAJO)

export const novedadDePedido = (id, venta) => ({
  tipo: 'pedido',
  id,
  nombre: venta.buyer?.name ?? '',
  telefono: venta.phoneKey ?? '',
  total: venta.total,
  items: (venta.items ?? []).map(({ name, quantity }) => ({ name, quantity })),
  chat: venta.source === 'whatsapp',
})

export const novedadDePago = (id, venta, monto) => ({
  tipo: 'pago',
  id,
  nombre: venta.buyer?.name ?? '',
  monto,
  cancelado: venta.status === 'cancelada',
})

const textoDePedido = ({ nombre, total, items, chat }) => ({
  titulo: `${recortar(nombre, 60) || 'Un cliente'} ${chat ? 'cerró un pedido por WhatsApp' : 'hizo un pedido'}`,
  detalle: recortar(`${formatearPrecio(total)}. ${items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}`, 140),
})

const textoDePago = ({ id, nombre, monto, cancelado }) => ({
  titulo: cancelado ? 'Pagaron un pedido cancelado' : `${recortar(nombre, 60) || 'Un cliente'} pagó con Mercado Pago`,
  detalle: cancelado
    ? `${formatearPrecio(monto)} por el pedido ${id}. Devolvé la plata desde tu cuenta de Mercado Pago.`
    : `${formatearPrecio(monto)} por el pedido ${id}.`,
})

const textoDeChat = ({ nombre, telefono, texto, motivo, nuevo }) => {
  const quien = recortar(nombre, 60) || telefonoLegible(telefono)
  if (motivo) return { titulo: `${quien} necesita que le contestes`, detalle: recortar(motivo, 140) }
  return { titulo: nuevo ? `Chat nuevo de ${quien}` : `${quien} te escribió`, detalle: recortar(texto, 140) }
}

const textoDeStock = ({ productos }) => {
  if (productos.length > 1) {
    const agotados = productos.every((p) => p.stock <= 0)
    return {
      titulo: agotados ? `Se agotaron ${productos.length} productos` : `Queda poco de ${productos.length} productos`,
      detalle: recortar(productos.map((p) => `${p.name}: ${Math.max(0, p.stock)}`).join(', '), 140),
    }
  }
  const [{ name, stock }] = productos
  if (stock <= 0) return { titulo: `Se agotó ${recortar(name, 60)}`, detalle: 'Ya no se puede comprar en la tienda.' }
  return {
    titulo: `Queda poco de ${recortar(name, 60)}`,
    detalle: stock === 1 ? 'Hay 1 unidad.' : `Hay ${stock} unidades.`,
  }
}

const TEXTOS = {
  pedido: textoDePedido,
  pago: textoDePago,
  chat: textoDeChat,
  stock: textoDeStock,
  prueba: () => ({ titulo: 'Los avisos funcionan', detalle: 'Así te va a llegar cada pedido y cada chat.' }),
}

export const textoDeNovedad = (novedad) => TEXTOS[novedad.tipo](novedad)

export const rutaDeNovedad = (tiendaId, { tipo, id, telefono }) => {
  const panel = `/${tiendaId}/panel`
  if (tipo === 'pedido' || tipo === 'pago') return `${panel}/ventas?pedido=${id}`
  if (tipo === 'chat') return `${panel}/oportunidades?chat=${telefono}`
  return tipo === 'stock' ? `${panel}/stock` : panel
}

export const etiquetaDeNovedad = ({ tipo, id, telefono }) => [tipo, id ?? telefono].filter(Boolean).join('-')
