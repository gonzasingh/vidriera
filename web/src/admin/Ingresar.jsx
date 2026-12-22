import { useLayoutEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../contexto/Sesion'
import { entrarComo } from '../firebase/sdk'
import Cargando from '../marca/Cargando'
import Marca from '../marca/Marca'
import { MARCA } from '../marca/contacto'
import { USA_MEMORIA } from '../modo'
import { Campo } from '../panel/ui'
import { prepararMaestra } from '../servicios/tienda'
import { mensajeErrorAuth } from '../utiles/erroresAuth'
import { USUARIO_ADMIN, correoDe } from '../../../compartido/tienda.js'
import '../panel/panel.css'
import '../panel/propio.css'
import './admin.css'
import '../panel/tema.css'

const prepararSiEsMaestra = async (usuario, clave) => {
  if (USA_MEMORIA || usuario.trim().toLowerCase() !== USUARIO_ADMIN) return false
  return prepararMaestra({ clave }).then(
    (r) => Boolean(r?.ok),
    () => false,
  )
}

export const destinoDe = (user) => {
  if (user?.rol === 'admin') return '/admin'
  return user?.tiendaId ? `/${user.tiendaId}/panel` : null
}

export default function Ingresar() {
  const { user, loading, login, logout } = useAuth()
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [estado, setEstado] = useState({ ocupado: false, error: '' })

  useLayoutEffect(() => {
    document.title = `Ingresar a ${MARCA}`
  }, [])

  if (loading) return <Cargando />
  const destino = destinoDe(user)
  if (destino) return <Navigate to={destino} replace />

  const enviar = async (e) => {
    e.preventDefault()
    setEstado({ ocupado: true, error: '' })
    try {
      await login(usuario, clave)
      await prepararSiEsMaestra(usuario, clave)
    } catch (err) {
      if (await prepararSiEsMaestra(usuario, clave)) {
        try {
          return await login(usuario, clave)
        } catch {
          // Sigue con el error original
        }
      }
      setEstado({ ocupado: false, error: mensajeErrorAuth(err).replace('El email', 'El usuario') })
    }
  }

  return (
    <main className="panel ingresar">
      <div className="ingresar__tarjeta">
        <Link to="/">
          <Marca tam={40} />
        </Link>
        <h1 className="panel__titulo">Entrá a tu panel</h1>
        {user && user.email === correoDe(USUARIO_ADMIN) ? (
          <form
            className="formulario"
            onSubmit={async (e) => {
              e.preventDefault()
              setEstado({ ocupado: true, error: '' })
              if (!(await prepararSiEsMaestra(USUARIO_ADMIN, clave)))
                setEstado({ ocupado: false, error: 'Esa no es la contraseña de CLAVE_MAESTRA en Vercel.' })
            }}
          >
            <p>Falta terminar de configurar tu cuenta maestra. Escribí su contraseña una vez más.</p>
            <Campo etiqueta="Contraseña maestra">
              <input
                type="password"
                autoComplete="current-password"
                required
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
            </Campo>
            {estado.error && (
              <p className="aviso aviso--error" role="alert">
                {estado.error}
              </p>
            )}
            <button className="btn" disabled={estado.ocupado}>
              {estado.ocupado ? 'Configurando…' : 'Terminar'}
            </button>
            <button type="button" className="btn btn--suave" onClick={logout}>
              Entrar con otra
            </button>
          </form>
        ) : user ? (
          <div className="formulario">
            <p>La cuenta {user.email} no administra ninguna tienda.</p>
            <button type="button" className="btn" onClick={logout}>
              Entrar con otra
            </button>
          </div>
        ) : (
          <form className="formulario" onSubmit={enviar}>
            <Campo etiqueta="Usuario">
              <input
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
              />
            </Campo>
            <Campo etiqueta="Contraseña">
              <input
                type="password"
                autoComplete="current-password"
                required
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
            </Campo>
            {estado.error && (
              <p className="aviso aviso--error" role="alert">
                {estado.error}
              </p>
            )}
            <button className="btn" disabled={estado.ocupado}>
              {estado.ocupado ? 'Entrando…' : 'Entrar'}
            </button>
            {USA_MEMORIA && (
              <div className="acciones">
                <button type="button" className="btn btn--suave btn--chico" onClick={() => entrarComo('dueño')}>
                  Probar como cliente
                </button>
                <button type="button" className="btn btn--suave btn--chico" onClick={() => entrarComo('admin')}>
                  Probar como cuenta maestra
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </main>
  )
}
