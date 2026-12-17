import { db, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from '../firebase/sdk'
import { coleccion, documento } from './rutas'

const referencia = () => documento('config', 'categorias')

const esCategoria = (c) =>
  c && typeof c.id === 'string' && /^[a-z0-9-]+$/.test(c.id) && typeof c.nombre === 'string' && c.nombre.trim()

const normalizar = (datos) =>
  Array.isArray(datos?.lista)
    ? datos.lista.filter(esCategoria).map(({ id, nombre }) => ({ id, nombre: nombre.trim() }))
    : null

export const escucharCategorias = (alCambiar) =>
  onSnapshot(
    referencia(),
    (d) => alCambiar(d.exists() ? normalizar(d.data()) : null),
    () => alCambiar(null),
  )

const aDocumento = (lista) => ({
  lista: lista.map(({ id, nombre }) => ({ id, nombre: nombre.trim() })),
  updatedAt: serverTimestamp(),
})

export const guardarCategorias = async (lista) => {
  await setDoc(referencia(), aDocumento(lista))
}

export const eliminarCategoria = async (lista, id, destino) => {
  const lote = writeBatch(db)

  if (destino) {
    const productos = await getDocs(query(coleccion('products'), where('category', '==', id)))
    productos.forEach((producto) => lote.update(producto.ref, { category: destino }))
  }

  lote.set(referencia(), aDocumento(lista.filter((categoria) => categoria.id !== id)))
  await lote.commit()
}

export const crearIdCategoria = (nombre, existentes) => {
  const base =
    nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'categoria'

  let id = base
  for (let n = 2; existentes.some((c) => c.id === id); n += 1) id = `${base}-${n}`
  return id
}
