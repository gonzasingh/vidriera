import { createContext, useContext, useMemo } from 'react'
import { limit, orderBy, query } from '../firebase/sdk'
import { coleccion } from '../servicios/rutas'
import { useColeccion, useConsulta, useDocumento } from '../servicios/useFirestore'
import { adaptarProducto } from '../servicios/products'
import { useTienda } from '../contexto/Tienda'
import { aFecha } from '../utiles/fechas'

export const DatosPanelContext = createContext(null)
export const useDatos = () => useContext(DatosPanelContext)

const porFechaDescendente = (a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0)

export function useDatosPanel() {
  const productos = useColeccion('products')
  const costos = useColeccion('costs')
  const ventas = useColeccion('orders')
  const movimientos = useColeccion('movements')
  const caja = useDocumento('config', 'caja')
  const agente = useDocumento('config', 'agente')
  const { tienda } = useTienda()
  const { pack } = tienda.compra
  const conversaciones = useConsulta(
    () => query(coleccion('conversaciones'), orderBy('actualizado', 'desc'), limit(300)),
    [tienda.id],
  )

  return useMemo(() => {
    const costoDe = Object.fromEntries(costos.datos.map((c) => [c.id, Number(c.cost) || 0]))

    return {
      productos: productos.datos
        .map((datos) => ({
          ...adaptarProducto(datos.id, datos),
          cost: costoDe[datos.id] ?? 0,
        }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      ventas: ventas.datos.map((v) => ({ ...v, fecha: aFecha(v.date) })).sort(porFechaDescendente),
      movimientos: movimientos.datos.map((m) => ({ ...m, fecha: aFecha(m.date) })).sort(porFechaDescendente),
      caja: {
        inicial: { efectivo: 0, cuenta: 0, ...caja.datos?.initial },
        real: { efectivo: null, cuenta: null, ...caja.datos?.counted },
      },
      pack,
      conversaciones: conversaciones.datos.filter((c) => !c.prueba),
      cargandoChats: conversaciones.cargando || agente.cargando,
      contesta: Boolean(agente.datos?.activo),
      cargando: productos.cargando || costos.cargando || ventas.cargando || movimientos.cargando || caja.cargando,
      error: productos.error || costos.error || ventas.error || movimientos.error || caja.error,
    }
  }, [productos, costos, ventas, movimientos, caja, agente, conversaciones, pack])
}
