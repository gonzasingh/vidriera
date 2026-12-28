import { useLayoutEffect } from 'react'

const NS = 'http://www.w3.org/2000/svg'
const REFRACTA = /Chrome\//.test(navigator.userAgent)
const CANTO = 24
const FUERZA = 74
let total = 0

function mapa(ancho, alto, radio, canto) {
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const c = lienzo.getContext('2d')
  const datos = c.createImageData(ancho, alto)
  for (let j = 0; j < alto; j++) {
    for (let i = 0; i < ancho; i++) {
      const sx = i + 0.5 - ancho / 2
      const sy = j + 0.5 - alto / 2
      const px = Math.abs(sx) - (ancho / 2 - radio)
      const py = Math.abs(sy) - (alto / 2 - radio)
      const qx = Math.max(px, 0)
      const qy = Math.max(py, 0)
      const largo = Math.hypot(qx, qy)
      const t = Math.min(1, Math.max(0, 1 + (largo + Math.min(Math.max(px, py), 0) - radio) / canto))
      const fuerza = 1 - Math.sqrt(1 - t * t)
      let nx = 0
      let ny = 0
      if (largo > 0) {
        nx = (qx / largo) * Math.sign(sx)
        ny = (qy / largo) * Math.sign(sy)
      } else if (px > py) nx = Math.sign(sx)
      else ny = Math.sign(sy)
      datos.data.set([128 - nx * fuerza * 127, 128 - ny * fuerza * 127, 128, 255], (j * ancho + i) * 4)
    }
  }
  c.putImageData(datos, 0, 0)
  return lienzo.toDataURL()
}

const nodo = (nombre, atributos) => {
  const n = document.createElementNS(NS, nombre)
  Object.entries(atributos).forEach(([k, v]) => n.setAttribute(k, v))
  return n
}

export function useLente(ref, { desenfoque = 9, cuando = 'all' } = {}) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!REFRACTA || !el) return undefined
    const id = `lente-${++total}`
    const svg = nodo('svg', { width: 0, height: 0, 'aria-hidden': true, style: 'position:absolute' })
    const filtro = nodo('filter', {
      id,
      'color-interpolation-filters': 'sRGB',
      filterUnits: 'userSpaceOnUse',
      x: 0,
      y: 0,
    })
    const imagen = nodo('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'mapa' })
    const suave = nodo('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: desenfoque, result: 'suave' })
    const corre = nodo('feDisplacementMap', { in: 'suave', in2: 'mapa', xChannelSelector: 'R', yChannelSelector: 'G' })
    filtro.append(imagen, suave, corre)
    svg.append(filtro)
    document.body.append(svg)
    const medio = matchMedia(cuando)
    const medir = () => {
      if (!medio.matches) return el.style.removeProperty('backdrop-filter')
      const ancho = el.offsetWidth
      const alto = el.offsetHeight
      if (!ancho || !alto) return undefined
      const canto = Math.min(CANTO, alto * 0.25)
      const radio = Math.min(alto / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
      imagen.setAttribute('href', mapa(ancho, alto, radio, canto))
      corre.setAttribute('scale', (FUERZA * canto) / CANTO)
      for (const n of [filtro, imagen]) {
        n.setAttribute('width', ancho)
        n.setAttribute('height', alto)
      }
      return el.style.setProperty('backdrop-filter', `url(#${id}) saturate(1.15)`)
    }
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    medio.addEventListener('change', medir)
    return () => {
      observador.disconnect()
      medio.removeEventListener('change', medir)
      svg.remove()
      el.style.removeProperty('backdrop-filter')
    }
  }, [ref, desenfoque, cuando])
}
