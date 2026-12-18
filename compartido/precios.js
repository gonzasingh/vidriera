import { PACK_BASE } from './tienda.js'

export const calcularPrecios = (carrito, pack = PACK_BASE) => {
  const lines = carrito.map((linea) => {
    const unidadesPack = linea.priceX10 ? Math.floor(linea.quantity / pack) * pack : 0
    const unidadesNormales = linea.quantity - unidadesPack
    const subtotalSinDescuento = linea.price * linea.quantity
    const subtotal = unidadesPack * (linea.priceX10 ?? 0) + unidadesNormales * linea.price
    return { ...linea, unidadesPack, unidadesNormales, subtotalSinDescuento, subtotal }
  })
  const subtotal = lines.reduce((total, linea) => total + linea.subtotalSinDescuento, 0)
  const totalPrice = lines.reduce((total, linea) => total + linea.subtotal, 0)
  return { lines, subtotal, discount: subtotal - totalPrice, totalPrice }
}

export const enPromo = (producto) =>
  Number.isFinite(producto?.promo) && producto.promo > 0 && producto.promo < producto.price

export const precioDeVenta = (producto) => (enPromo(producto) ? producto.promo : producto.price)

export const precioPorMayor = (producto) =>
  producto?.priceX10 > 0 && producto.priceX10 < precioDeVenta(producto) ? producto.priceX10 : null

export const descuentoPromo = (producto) =>
  enPromo(producto) ? Math.round((1 - producto.promo / producto.price) * 100) : 0

const FORMATO = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
export const formatearPrecio = (valor) => FORMATO.format(valor ?? 0).replace(/\u00a0/g, ' ')
