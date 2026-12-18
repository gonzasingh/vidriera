import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { cotizarEnvio } from '../servicios/tienda'
import { mensajeDeError } from '../utiles/errores'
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

const MARGEN_VENCIMIENTO = 10 * 60000

const leerEnvio = (clave) => {
  try {
    const guardado = JSON.parse(localStorage.getItem(clave))
    return typeof guardado?.cp === 'string' && Array.isArray(guardado.opciones) ? guardado : null
  } catch {
    return null
  }
}

const guardarEnvio = (clave, envio) => {
  try {
    if (envio) localStorage.setItem(clave, JSON.stringify(envio))
    else localStorage.removeItem(clave)
  } catch {
    return
  }
}

const vencido = (envio, unidades) =>
  envio.unidades !== unidades || envio.opciones.some((o) => !(o.expira > Date.now() + MARGEN_VENCIMIENTO))

function useEnvio(tienda, cart, totalItems) {
  const activo = Boolean(tienda.envio?.activo)
  const clave = `vidriera:envio:${tienda.id}`
  const [guardado, setGuardado] = useState(() => (activo ? leerEnvio(clave) : null))
  const [estado, setEstado] = useState({ cargando: false, error: '' })
  const pedido = useRef(0)
  const automatico = useRef({})
  const carrito = useRef(cart)
  carrito.current = cart

  useEffect(() => {
    guardarEnvio(clave, guardado)
  }, [clave, guardado])

  const calcular = useCallback(
    async (cp, elegir) => {
      const n = ++pedido.current
      setEstado({ cargando: true, error: '' })
      const items = carrito.current.map(({ id, quantity, selection }) => ({ id, quantity, selection }))
      try {
        const r = await cotizarEnvio({ tiendaId: tienda.id, cp, items })
        if (n !== pedido.current) return
        const sigue = r.opciones.find((o) => o.id === elegir)
        setGuardado({
          cp: r.cp,
          unidades: items.reduce((suma, item) => suma + item.quantity, 0),
          opciones: r.opciones,
          fallidos: r.fallidos ?? [],
          elegida: sigue?.id ?? (r.opciones.length === 1 ? r.opciones[0].id : null),
        })
        setEstado({ cargando: false, error: '' })
      } catch (e) {
        if (n !== pedido.current) return
        setEstado({ cargando: false, error: mensajeDeError(e) })
      }
    },
    [tienda.id],
  )

  useEffect(() => {
    if (!activo || !guardado || totalItems === 0 || estado.cargando || estado.error) return
    if (!vencido(guardado, totalItems)) return
    const clave = `${guardado.cp}|${totalItems}`
    if (automatico.current.clave === clave && Date.now() - automatico.current.cuando < 60000) return
    automatico.current = { clave, cuando: Date.now() }
    calcular(guardado.cp, guardado.elegida)
  }, [activo, guardado, totalItems, estado.cargando, estado.error, calcular])

  const listo = activo && guardado && guardado.unidades === totalItems ? guardado : null
  const elegida = listo?.opciones.find((o) => o.id === listo.elegida) ?? null

  return {
    activo,
    cp: guardado?.cp ?? '',
    opciones: listo?.opciones ?? [],
    fallidos: listo?.fallidos ?? [],
    elegida,
    cargando: estado.cargando,
    error: estado.error,
    calcular: (cp) => calcular(cp, guardado?.elegida),
    elegir: (id) => setGuardado((g) => (g ? { ...g, elegida: id } : g)),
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
  const totalItems = cart.reduce((suma, p) => suma + p.quantity, 0)
  const precios = calcularPrecios(cart, tienda.compra.pack)
  const envio = useEnvio(tienda, cart, totalItems)
  const costoEnvio = envio.elegida?.precio ?? 0

  return (
    <CarritoContexto.Provider
      value={{
        cart,
        ...precios,
        envio,
        costoEnvio,
        totalConEnvio: precios.totalPrice + costoEnvio,
        totalItems,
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
