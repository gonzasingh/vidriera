import { createContext, useContext, useEffect, useState } from 'react'
import { calcularPrecios, precioDeVenta, precioPorMayor } from '../../../compartido/precios.js'
import { useTienda } from './Tienda'

const CarritoContexto = createContext(null)

export function useCart() {
  const contexto = useContext(CarritoContexto)
  if (contexto === null) throw new Error('useCart debe usarse dentro de Carrito')
  return contexto
}

const esLineaValida = (linea) =>
  typeof linea?.lineId === 'string' &&
  typeof linea.id === 'string' &&
  typeof linea.name === 'string' &&
  Number.isFinite(linea.price) &&
  Array.isArray(linea.selection) &&
  Number.isInteger(linea.quantity) &&
  linea.quantity > 0

const leer = (clave) => {
  try {
    const guardado = JSON.parse(localStorage.getItem(clave))
    return Array.isArray(guardado) ? guardado.filter(esLineaValida) : []
  } catch {
    return []
  }
}

const guardar = (clave, carrito) => {
  try {
    if (carrito.length === 0) localStorage.removeItem(clave)
    else localStorage.setItem(clave, JSON.stringify(carrito))
  } catch {
    return
  }
}

const crearLineId = (id, selection) => [id, ...selection.map(({ label, value }) => `${label}=${value}`)].join('|')

const contarUnidades = (lineas, id) =>
  lineas.reduce((total, linea) => (linea.id === id ? total + linea.quantity : total), 0)

export function Carrito({ children }) {
  const { tienda } = useTienda()
  const clave = `vidriera:carrito:${tienda.id}`
  const [cart, setCart] = useState(() => leer(clave))

  useEffect(() => {
    guardar(clave, cart)
  }, [clave, cart])

  const addItem = (item, quantity) => {
    if (quantity <= 0) return
    setCart((prev) => {
      const selection = item.selection ?? []
      const lineId = crearLineId(item.id, selection)
      const sumar = Math.min(quantity, (item.stock ?? Infinity) - contarUnidades(prev, item.id))
      if (sumar <= 0) return prev
      if (prev.some((p) => p.lineId === lineId)) {
        return prev.map((p) => (p.lineId === lineId ? { ...p, quantity: p.quantity + sumar } : p))
      }
      const { id, name, img, category, stock } = item
      const [price, priceX10] = [precioDeVenta(item), precioPorMayor(item)]
      return [...prev, { lineId, id, name, price, priceX10, img, category, stock, selection, quantity: sumar }]
    })
  }

  const cambiarCantidad = (lineId, quantity) =>
    setCart((prev) =>
      prev.map((p) => {
        if (p.lineId !== lineId) return p
        const otras = contarUnidades(prev, p.id) - p.quantity
        return { ...p, quantity: Math.max(1, Math.min(quantity, (p.stock ?? Infinity) - otras)) }
      }),
    )

  const removeItem = (lineId) => setCart((prev) => prev.filter((p) => p.lineId !== lineId))

  return (
    <CarritoContexto.Provider
      value={{
        cart,
        ...calcularPrecios(cart, tienda.compra.pack),
        totalItems: cart.reduce((suma, p) => suma + p.quantity, 0),
        getQuantity: (id) => contarUnidades(cart, id),
        addItem,
        cambiarCantidad,
        removeItem,
        clear: () => setCart([]),
      }}
    >
      {children}
    </CarritoContexto.Provider>
  )
}
