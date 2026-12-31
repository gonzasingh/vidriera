const espera = () => new Promise((r) => setTimeout(r, 500))
const ordenes = new Map()

export const mercadopagoSimulado = {
  conPermiso: false,
  cuenta: async (token) => {
    await espera()
    return { nombre: 'ALGARROBO.EJEMPLO', prueba: token.startsWith('TEST-') }
  },
  crearLink: async (_, { referencia, items }) => {
    await espera()
    const id = `ORD${Date.now()}`
    ordenes.set(id, {
      id,
      estado: 'processed',
      referencia,
      moneda: 'ARS',
      monto: items.reduce((suma, item) => suma + item.monto, 0),
      devuelto: 0,
      cuando: Date.now(),
    })
    return { id, url: `/${referencia.replace('_', '/pedido/')}` }
  },
  orden: async (_, id) => ordenes.get(id) ?? null,
}
