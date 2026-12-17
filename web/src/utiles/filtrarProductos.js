export const ORDENES = [
  { value: 'lista', label: 'Orden de la lista' },
  { value: 'precio-asc', label: 'Precio: menor a mayor' },
  { value: 'precio-desc', label: 'Precio: mayor a menor' },
]

const normalizar = (texto = '') => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const filtrarYOrdenar = (productos, { texto = '', orden = 'lista' } = {}) => {
  const buscado = normalizar(texto.trim())

  const encontrados = productos.filter(({ name, description, presentation, tags = [] }) =>
    [name, description, presentation, tags.join(' ')].some((campo) => normalizar(campo ?? '').includes(buscado)),
  )

  if (orden === 'precio-asc') return encontrados.sort((a, b) => a.price - b.price)
  if (orden === 'precio-desc') return encontrados.sort((a, b) => b.price - a.price)
  return encontrados
}
