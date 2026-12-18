import { getDoc, getDocs } from '../firebase/sdk'
import { coleccion, documento } from './rutas'

export const adaptarProducto = (id, datos) => ({
  id,
  name: datos.name ?? '',
  price: datos.price ?? 0,
  priceX10: datos.priceX10 ?? null,
  promo: datos.promo ?? null,
  category: datos.category ?? '',
  stock: datos.stock ?? 0,
  description: datos.description ?? '',
  order: datos.order ?? 0,
  presentation: datos.presentation ?? '',
  container: datos.container ?? '',
  features: datos.features ?? [],
  tags: datos.tags ?? [],
  img: datos.img || datos.image || '',
  fotos: datos.fotos ?? (datos.img ? 1 : 0),
  options: (datos.options ?? [])
    .map((o) => ({ id: o.id ?? o.label.toLowerCase(), label: o.label, choices: o.choices ?? o.values ?? [] }))
    .filter((o) => o.choices.length > 0),
})

const porOrden = (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es')

export const getProducts = async () => {
  const respuesta = await getDocs(coleccion('products'))
  return respuesta.docs.map((d) => adaptarProducto(d.id, d.data())).sort(porOrden)
}

export const getProductById = async (id) => {
  const d = await getDoc(documento('products', String(id)))
  if (!d.exists()) throw Object.assign(new Error('No existe el producto'), { code: 'app/producto-inexistente' })
  return adaptarProducto(d.id, d.data())
}

export const getFotos = async (id) => {
  const respuesta = await getDocs(coleccion(`products/${id}/fotos`))
  return respuesta.docs
    .map((d) => ({ n: Number(d.id), img: d.data().img }))
    .sort((a, b) => a.n - b.n)
    .map((f) => f.img)
}
