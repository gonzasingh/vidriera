const espera = () => new Promise((r) => setTimeout(r, 500))
const pagos = new Map()

export const mercadopagoSimulado = {
  conPermiso: false,
  cuenta: async (token) => {
    await espera()
    return { nombre: 'ALGARROBO.EJEMPLO', prueba: token.startsWith('TEST-') }
  },
  crearLink: async (_, { referencia, items }) => {
    await espera()
    const id = String(Date.now())
    const [tienda, pedido] = referencia.split('_')
    pagos.set(id, {
      id,
      estado: 'approved',
      referencia,
      moneda: 'ARS',
      monto: items.reduce((suma, item) => suma + item.monto, 0),
      devuelto: 0,
      cuando: Date.now(),
    })
    return `/${tienda}/pedido/${pedido}?payment_id=${id}`
  },
  pago: async (_, id) => pagos.get(id) ?? null,
}
