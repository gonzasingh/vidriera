import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexto/Sesion'
import { useTienda } from '../contexto/Tienda'
import { recuperarClave } from '../firebase/sdk'
import { guardarDatosEnvio, obtenerDatosEnvio } from '../servicios/tienda'
import { mensajeErrorAuth } from '../utiles/erroresAuth'
import { mensajeDeError } from '../utiles/errores'
import FormularioEntrega, { CampoTienda } from './FormularioEntrega'

const ES_EMAIL = /^\S+@\S+\.\S+$/

export function Ingreso({ registro = false }) {
  const { tienda, a } = useTienda()
  const { user, loading, login, register } = useAuth()
  const { state } = useLocation()
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  if (!loading && user) return <Navigate to={state?.desde ?? a()} replace />

  const enviar = async (e) => {
    e.preventDefault()
    if (registro && !ES_EMAIL.test(email.trim())) return setError('Escribí un email válido.')
    if (clave.length < 6) return setError('La contraseña tiene al menos 6 caracteres.')
    setOcupado(true)
    setError('')
    try {
      await (registro ? register : login)(email.trim(), clave)
    } catch (err) {
      setError(mensajeErrorAuth(err))
      setOcupado(false)
    }
  }

  const olvido = async () => {
    if (!ES_EMAIL.test(email.trim())) return setError('Escribí tu email y volvé a tocar el enlace.')
    setError('')
    await recuperarClave(email.trim()).catch(() => {})
    setAviso('Si hay una cuenta con ese email, te llega un enlace para cambiar la contraseña.')
  }

  return (
    <main className="pagina pagina--angosta">
      <h1 className="titulo">{registro ? 'Crear cuenta' : 'Ingresar'}</h1>
      {state?.aviso && <p className="nota nota--fuerte">{state.aviso}</p>}
      <form className="formulario-tienda" onSubmit={enviar} noValidate>
        <CampoTienda
          etiqueta="Email"
          type={registro ? 'email' : 'text'}
          autoComplete="username"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <CampoTienda
          etiqueta="Contraseña"
          type="password"
          autoComplete={registro ? 'new-password' : 'current-password'}
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
        {error && (
          <p className="nota nota--error" role="alert">
            {error}
          </p>
        )}
        {aviso && <p className="nota nota--fuerte">{aviso}</p>}
        <button className="boton boton--grande" disabled={ocupado}>
          {ocupado ? 'Un momento…' : registro ? 'Crear cuenta' : 'Ingresar'}
        </button>
      </form>
      <p className="nota">
        {registro ? '¿Ya tenés cuenta? ' : `¿Primera vez en ${tienda.nombre}? `}
        <Link to={a(registro ? '/ingresar' : '/registro')} state={state}>
          {registro ? 'Ingresá' : 'Creá tu cuenta'}
        </Link>
      </p>
      {!registro && (
        <button type="button" className="boton-texto" onClick={olvido}>
          Olvidé mi contraseña
        </button>
      )}
    </main>
  )
}

function Protegida({ children }) {
  const { a } = useTienda()
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  if (loading) return <main className="pagina" aria-busy="true" />
  if (!user)
    return <Navigate to={a('/ingresar')} replace state={{ desde: pathname, aviso: 'Ingresá para ver tu cuenta.' }} />
  return children(user)
}

function Envio({ user }) {
  const [iniciales, setIniciales] = useState(undefined)
  const [estado, setEstado] = useState({ ocupado: false, error: '', listo: false })

  useEffect(() => {
    let sigue = true
    obtenerDatosEnvio(user.uid).then(
      (d) => sigue && setIniciales(d),
      () => sigue && setIniciales(null),
    )
    return () => {
      sigue = false
    }
  }, [user.uid])

  const guardar = async (datos) => {
    setEstado({ ocupado: true, error: '', listo: false })
    try {
      await guardarDatosEnvio(user.uid, datos)
      setEstado({ ocupado: false, error: '', listo: true })
    } catch (e) {
      setEstado({ ocupado: false, error: mensajeDeError(e), listo: false })
    }
  }

  return (
    <main className="pagina pagina--angosta">
      <h1 className="titulo">Datos de envío</h1>
      <p className="nota">Los usamos para completar el formulario cuando compres.</p>
      {iniciales !== undefined && (
        <FormularioEntrega
          iniciales={iniciales}
          textoBoton="Guardar datos"
          textoOcupado="Guardando…"
          onEnviar={guardar}
          {...estado}
        />
      )}
      {estado.listo && (
        <p className="nota nota--fuerte" role="status">
          Guardamos tus datos.
        </p>
      )}
    </main>
  )
}

function Clave() {
  const { changePassword } = useAuth()
  const [datos, setDatos] = useState({ actual: '', nueva: '', otra: '' })
  const [estado, setEstado] = useState({ ocupado: false, error: '', listo: false })
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }))

  const guardar = async (e) => {
    e.preventDefault()
    const problema =
      datos.nueva.length < 6
        ? 'La contraseña nueva tiene que tener al menos 6 caracteres.'
        : datos.nueva !== datos.otra
          ? 'Las contraseñas nuevas no coinciden.'
          : datos.nueva === datos.actual
            ? 'Elegí una contraseña distinta de la actual.'
            : ''
    if (problema) return setEstado({ ocupado: false, error: problema, listo: false })
    setEstado({ ocupado: true, error: '', listo: false })
    try {
      await changePassword(datos.actual, datos.nueva)
      setDatos({ actual: '', nueva: '', otra: '' })
      setEstado({ ocupado: false, error: '', listo: true })
    } catch (err) {
      const error =
        err.code === 'auth/invalid-credential' ? 'La contraseña actual no es correcta.' : mensajeErrorAuth(err)
      setEstado({ ocupado: false, error, listo: false })
    }
  }

  return (
    <main className="pagina pagina--angosta">
      <h1 className="titulo">Cambiar contraseña</h1>
      <form className="formulario-tienda" onSubmit={guardar} noValidate>
        <CampoTienda
          etiqueta="Contraseña actual"
          type="password"
          autoComplete="current-password"
          value={datos.actual}
          onChange={cambiar('actual')}
        />
        <CampoTienda
          etiqueta="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          value={datos.nueva}
          onChange={cambiar('nueva')}
        />
        <CampoTienda
          etiqueta="Repetí la nueva"
          type="password"
          autoComplete="new-password"
          value={datos.otra}
          onChange={cambiar('otra')}
        />
        {estado.error && (
          <p className="nota nota--error" role="alert">
            {estado.error}
          </p>
        )}
        {estado.listo && (
          <p className="nota nota--fuerte" role="status">
            Cambiaste tu contraseña.
          </p>
        )}
        <button className="boton boton--grande" disabled={estado.ocupado}>
          {estado.ocupado ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </main>
  )
}

export const DatosEnvio = () => <Protegida>{(user) => <Envio user={user} />}</Protegida>
export const CambiarClave = () => <Protegida>{() => <Clave />}</Protegida>
