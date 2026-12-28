import { useSyncExternalStore } from 'react'
import { ES_DEMO, ID_EJEMPLO } from './modo'

const PROPIAS = /^\/(ingresar|admin|terminos|privacidad)?\/?$/
const PANEL = /^\/([a-z0-9-]+)\/panel(\/|$)/
const TIENDA = /^\/([a-z0-9-]+)(\/|$)/

const enlacesDe = (ruta) => {
  if (PROPIAS.test(ruta)) return ['/manifiesto.json', '/apple-touch-icon.png']
  const tienda = PANEL.exec(ruta)?.[1]
  if (tienda === ID_EJEMPLO) return []
  if (tienda) return [`/api/app/${tienda}/manifiesto.json`, `/api/app/${tienda}/icono-192-recortable.png`]
  const publica = TIENDA.exec(ruta)?.[1]
  return publica && publica !== ID_EJEMPLO ? ['', `/api/app/${publica}/icono-192.png`] : []
}

function enlazar(rel, href) {
  const link = document.querySelector(`link[rel="${rel}"]`)
  if (!href) link?.remove()
  else if (!link) document.head.append(Object.assign(document.createElement('link'), { rel, href }))
  else if (link.getAttribute('href') !== href) link.href = href
}

export function hacerInstalable(ruta) {
  if (ES_DEMO) return
  const [manifiesto, icono] = enlacesDe(ruta)
  enlazar('manifest', manifiesto)
  enlazar('apple-touch-icon', icono)
}

export const esApple =
  /iphone|ipad/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

const oyentes = new Set()
let invitacion = null

const recibir = (nueva) => {
  invitacion = nueva
  oyentes.forEach((f) => f())
}

window.addEventListener('beforeinstallprompt', (e) => {
  if (!PANEL.test(location.pathname)) return
  e.preventDefault()
  recibir(e)
})
window.addEventListener('appinstalled', () => recibir(null))

const suscribir = (f) => {
  oyentes.add(f)
  return () => oyentes.delete(f)
}

export function useInstalar() {
  const lista = useSyncExternalStore(suscribir, () => invitacion)
  if (!lista) return null
  return async () => {
    await lista.prompt()
    recibir(null)
  }
}
