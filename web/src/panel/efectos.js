import { formatearPrecio } from '../../../compartido/precios.js'

export const conSigno = (valor) => (valor < 0 ? `− ${formatearPrecio(-valor)}` : formatearPrecio(valor))

const unidades = (n) => `${n} ${n === 1 ? 'unidad' : 'unidades'}`

export const filasStock = (cambios, productos) =>
  Object.entries(cambios).flatMap(([id, cambio]) => {
    const producto = productos.find((p) => p.id === id)
    if (!producto) return []
    return [
      {
        etiqueta: `Stock · ${producto.name}`,
        antes: unidades(producto.stock),
        despues: unidades(producto.stock - cambio),
        negativo: producto.stock - cambio < 0,
      },
    ]
  })

export const filasCaja = (antes, despues) =>
  [
    ['efectivo', 'Efectivo'],
    ['cuenta', 'Cuenta'],
  ].map(([cuenta, nombre]) => ({
    etiqueta: `Caja · ${nombre}`,
    antes: conSigno(antes[cuenta]),
    despues: conSigno(despues[cuenta]),
  }))
