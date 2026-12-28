import { useLayoutEffect, useRef } from 'react'
import './gota.css'

const LADOS = ['arriba', 'der', 'abajo', 'izq']

const lugarEn = (nodo, lista) => {
  let x = 0
  let y = 0
  for (let n = nodo; n && n !== lista; n = n.offsetParent) {
    x += n.offsetLeft
    y += n.offsetTop
  }
  return { x, y }
}

const sentidoDe = (dx, dy) => {
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'derecha' : 'izquierda'
  return dy > 0 ? 'abajo' : 'arriba'
}

export default function Gota({ hacia, clave = '', como: Como = 'span' }) {
  const marco = useRef(null)

  useLayoutEffect(() => {
    const el = marco.current
    const lista = el.parentElement
    const ubicar = () => {
      const destino = hacia && [...lista.querySelectorAll(hacia)].find((n) => n.offsetWidth)
      if (!destino) return el.removeAttribute('data-visible')
      const { x, y } = lugarEn(destino, lista)
      const antes = { x: Number(el.dataset.x), y: Number(el.dataset.y) }
      const quieta = !el.hasAttribute('data-visible') || el.dataset.ancho !== String(lista.offsetWidth)
      if (!quieta && antes.x === x && antes.y === y) return undefined
      el.dataset.sentido = quieta ? 'quieta' : sentidoDe(x - antes.x, y - antes.y)
      Object.assign(el.dataset, { x, y, ancho: lista.offsetWidth })
      const bordes = [y, lista.offsetWidth - x - destino.offsetWidth, lista.offsetHeight - y - destino.offsetHeight, x]
      LADOS.forEach((lado, i) => el.firstChild.style.setProperty(`--${lado}`, `${bordes[i]}px`))
      return el.setAttribute('data-visible', '')
    }
    ubicar()
    const observador = new ResizeObserver(ubicar)
    observador.observe(lista)
    return () => observador.disconnect()
  }, [hacia, clave])

  return (
    <Como className="gota" ref={marco} aria-hidden="true">
      <i />
    </Como>
  )
}
