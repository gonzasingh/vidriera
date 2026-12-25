import { useEffect, useRef, useState } from 'react'
import { esApple, instalada } from '../instalar'
import { USA_MEMORIA } from '../modo'
import { claveDeAvisos, guardarDispositivo, probarDispositivo, quitarDispositivo } from '../servicios/tienda'
import { AJUSTES } from '../../../compartido/novedades.js'
import { mensajeError } from './ui'

const MEDIO_DIA = 12 * 3600000
const claveDe = (id) => `vidriera:avisos:${id}`
const compatible = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const permisoActual = () => (compatible ? Notification.permission : 'denied')

export const SOPORTE = USA_MEMORIA || compatible ? 'si' : esApple && !instalada() ? 'instalar' : 'no'

const leer = (id) => {
  try {
    return JSON.parse(localStorage.getItem(claveDe(id))) ?? {}
  } catch {
    return {}
  }
}

const guardar = (id, datos) => {
  try {
    localStorage.setItem(claveDe(id), JSON.stringify(datos))
  } catch {
    // Sin almacenamiento, los ajustes duran lo que dura la pestaña
  }
}

const aBytes = (texto) => Uint8Array.from(atob(texto.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const iguales = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])

const nombreDelDispositivo = () => {
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'Android'
  if (esApple) return 'iPhone o iPad'
  if (/windows/i.test(ua)) return 'Windows'
  return /mac/i.test(ua) ? 'Mac' : 'Otro'
}

async function suscribirse() {
  await navigator.serviceWorker.register('/sw.js')
  const registro = await navigator.serviceWorker.ready
  const { clave } = await claveDeAvisos()
  const publica = aBytes(clave)
  const anterior = await registro.pushManager.getSubscription()
  if (anterior) {
    const suya = anterior.options.applicationServerKey
    if (suya && iguales(new Uint8Array(suya), publica)) return anterior
    await anterior.unsubscribe()
  }
  return registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publica })
}

const suscripcionActual = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()

export function useNotificaciones(tiendaId) {
  const [guardado, setGuardado] = useState(() => ({ activo: false, ...leer(tiendaId) }))
  const actual = useRef(guardado)
  const [permiso, setPermiso] = useState(permisoActual)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const ajustes = { ...AJUSTES, ...guardado.ajustes }
  const activo = guardado.activo && (USA_MEMORIA || permiso === 'granted')

  const anotar = (cambios) => {
    actual.current = { ...actual.current, ...cambios }
    guardar(tiendaId, actual.current)
    setGuardado(actual.current)
  }

  const registrar = async (elegidos) => {
    if (USA_MEMORIA) return
    const suscripcion = await suscribirse()
    await guardarDispositivo({
      tiendaId,
      endpoint: suscripcion.endpoint,
      claves: suscripcion.toJSON().keys,
      ajustes: elegidos,
      nombre: nombreDelDispositivo(),
    })
  }

  const intentar = async (hacer) => {
    setOcupado(true)
    setError('')
    try {
      return await hacer()
    } catch (e) {
      setError(
        e.name === 'AbortError'
          ? 'El navegador no pudo prender los avisos. Probá de nuevo en un rato.'
          : mensajeError(e),
      )
      return false
    } finally {
      setOcupado(false)
    }
  }

  const alEntrar = useRef(() => {})
  alEntrar.current = () => {
    if (!activo || Date.now() - (guardado.sincronizado ?? 0) < MEDIO_DIA) return
    registrar(ajustes).then(
      () => anotar({ sincronizado: Date.now() }),
      () => {},
    )
  }

  useEffect(() => {
    if (USA_MEMORIA || !compatible) return undefined
    navigator.serviceWorker.register('/sw.js').catch(() => {})
    alEntrar.current()
    let estado = null
    const mirar = () => setPermiso(permisoActual())
    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((e) => {
        estado = e
        e.addEventListener('change', mirar)
      })
      .catch(() => {})
    return () => estado?.removeEventListener('change', mirar)
  }, [tiendaId])

  const prender = () =>
    intentar(async () => {
      if (!USA_MEMORIA) {
        const respuesta = await Notification.requestPermission()
        setPermiso(respuesta)
        if (respuesta !== 'granted') return false
      }
      await registrar(ajustes)
      anotar({ activo: true, sincronizado: Date.now() })
      return true
    })

  const quitarDelServidor = async () => {
    if (USA_MEMORIA || !compatible) return
    const suscripcion = await suscripcionActual()
    if (suscripcion) await quitarDispositivo({ tiendaId, endpoint: suscripcion.endpoint })
  }

  const apagar = () =>
    intentar(async () => {
      await quitarDelServidor()
      anotar({ activo: false, sincronizado: 0 })
      return true
    })

  const ajustar = (cual, si) => {
    const nuevos = { ...ajustes, [cual]: si }
    anotar({ ajustes: nuevos })
    if (activo) intentar(() => registrar(nuevos))
  }

  const probar = () =>
    intentar(async () => {
      if (USA_MEMORIA) return true
      const suscripcion = await suscribirse()
      await probarDispositivo({ tiendaId, endpoint: suscripcion.endpoint })
      return true
    })

  const alSalir = async () => {
    if (!activo) return
    await quitarDelServidor().catch(() => {})
    anotar({ sincronizado: 0 })
  }

  return { activo, permiso, ajustes, ocupado, error, prender, apagar, ajustar, probar, alSalir }
}
