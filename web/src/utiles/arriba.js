export const subirArriba = () =>
  window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })

export const irArriba = (e) => {
  e.preventDefault()
  subirArriba()
}
