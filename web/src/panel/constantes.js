export const MEDIOS_DE_PAGO = {
  efectivo: 'Efectivo',
  cuenta: 'Cuenta (transferencia o tarjeta)',
}

export const MEDIOS_DE_COBRO = { ...MEDIOS_DE_PAGO, mercadopago: 'Mercado Pago' }

export const DESTINOS_EGRESO = {
  reinversion: 'Reinversión',
  gastos: 'Gastos del negocio',
  retiro: 'Retiro personal',
}

export const ICONOS_NOVEDAD = { pedido: 'pedido', pago: 'pago', chat: 'charla', stock: 'caja', prueba: 'campana' }

export { STOCK_BAJO } from '../../../compartido/novedades.js'
export { MAX_CATEGORIAS } from '../../../compartido/tienda.js'
