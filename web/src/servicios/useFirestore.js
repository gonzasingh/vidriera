import { useEffect, useState } from 'react'
import { onSnapshot } from '../firebase/sdk'
import { coleccion, documento } from './rutas'

const conId = (d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })

export function useConsulta(armar, dependencias) {
  const [estado, setEstado] = useState({ datos: [], cargando: true, error: null })

  useEffect(
    () =>
      onSnapshot(
        armar(),
        (respuesta) => setEstado({ datos: respuesta.docs.map(conId), cargando: false, error: null }),
        (error) => setEstado({ datos: [], cargando: false, error }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    dependencias,
  )

  return estado
}

export const useColeccion = (nombre) => useConsulta(() => coleccion(nombre), [nombre])

export function useDocumento(...ruta) {
  const clave = ruta.join('/')
  const [estado, setEstado] = useState({ datos: null, cargando: true, error: null })

  useEffect(
    () =>
      onSnapshot(
        documento(...clave.split('/')),
        (d) => setEstado({ datos: d.exists() ? d.data() : null, cargando: false, error: null }),
        (error) => setEstado({ datos: null, cargando: false, error }),
      ),
    [clave],
  )

  return estado
}
