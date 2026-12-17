import { createContext, useContext, useEffect, useState } from 'react'
import { cambiarContrasena, cerrarSesion, iniciarSesion, observarSesion, registrarUsuario } from '../firebase/sdk'

const SesionContexto = createContext(null)

export function useAuth() {
  const contexto = useContext(SesionContexto)
  if (contexto === null) throw new Error('useAuth debe usarse dentro de Sesion')
  return contexto
}

export function Sesion({ children }) {
  const [estado, setEstado] = useState({ user: null, loading: true })

  useEffect(
    () =>
      observarSesion((usuario) =>
        setEstado({ user: usuario && { ...usuario, nombre: usuario.nombre || usuario.email }, loading: false }),
      ),
    [],
  )

  const { user } = estado
  return (
    <SesionContexto.Provider
      value={{
        ...estado,
        esMaestra: user?.rol === 'admin',
        administra: (tiendaId) => user?.rol === 'admin' || (Boolean(tiendaId) && user?.tiendaId === tiendaId),
        login: iniciarSesion,
        register: registrarUsuario,
        logout: cerrarSesion,
        changePassword: cambiarContrasena,
      }}
    >
      {children}
    </SesionContexto.Provider>
  )
}
