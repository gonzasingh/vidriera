import { ES_DEMO } from './modo'

const PROPIAS = /^\/(ingresar|admin|terminos|privacidad)?\/?$/

const ENLACES = [
  ['manifest', '/manifiesto.json'],
  ['apple-touch-icon', '/apple-touch-icon.png'],
]

export function hacerInstalable(ruta) {
  if (ES_DEMO) return
  const propia = PROPIAS.test(ruta)
  for (const [rel, href] of ENLACES) {
    const link = document.querySelector(`link[rel="${rel}"]`)
    if (!propia) link?.remove()
    else if (!link) document.head.append(Object.assign(document.createElement('link'), { rel, href }))
  }
}
