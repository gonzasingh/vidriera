import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { escucharCategorias } from '../servicios/categorias'
import { usarTienda } from '../servicios/rutas'
import { escucharTienda } from '../servicios/tienda'
import { COLORES_BASE, PACK_BASE, coloresValidos, ESTILOS } from '../../../compartido/tienda.js'

const TiendaContexto = createContext(null)

export function useTienda() {
  const contexto = useContext(TiendaContexto)
  if (contexto === null) throw new Error('useTienda debe usarse dentro de una tienda')
  return contexto
}

export const useCategorias = () => useTienda().menu

export const completarTienda = (ficha) => ({
  ...ficha,
  estilo: ficha.estilo in ESTILOS ? ficha.estilo : 'material',
  colores: coloresValidos(ficha.colores) ? ficha.colores : COLORES_BASE,
  compra: { cuenta: 'opcional', pack: PACK_BASE, ...ficha.compra },
  whatsapp: { numero: '', via: 'web', conectado: false, ...ficha.whatsapp },
})

const armarMenu = (lista) => ({
  categorias: lista ?? [],
  guardadas: lista !== null,
  nombreDe: (id) => lista?.find((c) => c.id === id)?.nombre ?? '',
})

export function ProveedorTienda({ valor, children }) {
  return <TiendaContexto.Provider value={valor}>{children}</TiendaContexto.Provider>
}

export const contextoDeMuestra = (tienda, categorias) => ({
  tienda: completarTienda(tienda),
  menu: armarMenu(categorias),
  a: () => '#',
  muestra: true,
})

export function useCargarTienda(id) {
  const [estado, setEstado] = useState({ id: null, ficha: null, categorias: undefined, error: null })
  usarTienda(id)

  useEffect(() => {
    const dejar = [
      escucharTienda(
        id,
        (ficha) => setEstado((e) => ({ ...(e.id === id ? e : { categorias: undefined }), id, ficha, error: null })),
        (error) => setEstado({ id, ficha: null, categorias: null, error }),
      ),
      escucharCategorias((categorias) =>
        setEstado((e) => ({ ...(e.id === id ? e : { ficha: undefined }), id, categorias, error: null })),
      ),
    ]
    return () => dejar.forEach((parar) => parar())
  }, [id])

  return useMemo(() => {
    if (estado.id !== id || estado.ficha === undefined || (estado.ficha && estado.categorias === undefined))
      return { cargando: true }
    if (estado.error || !estado.ficha) return { error: estado.error, noExiste: !estado.error }
    return {
      valor: {
        tienda: completarTienda(estado.ficha),
        menu: armarMenu(estado.categorias),
        a: (ruta = '') => `/${id}${ruta}`,
        muestra: false,
      },
    }
  }, [estado, id])
}
