import { collection, db, doc } from '../firebase/sdk'

let tiendaActual = ''

export const usarTienda = (id) => {
  tiendaActual = id
}
export const idTienda = () => tiendaActual
export const coleccion = (nombre) => collection(db, 'tiendas', tiendaActual, nombre)
export const documento = (...ruta) => doc(db, 'tiendas', tiendaActual, ...ruta)
