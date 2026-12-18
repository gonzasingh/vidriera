import { db, increment, serverTimestamp, setDoc, updateDoc, writeBatch } from '../firebase/sdk'
import { documento } from './rutas'

const numero = (valor) => Math.max(0, Math.round(Number(valor) || 0))

const siguienteId = (productos) => String(productos.reduce((maximo, p) => Math.max(maximo, Number(p.id) || 0), 0) + 1)

const guardarFotos = (lote, id, fotos) => {
  for (let n = 1; n <= 4; n += 1) {
    const referencia = documento('products', id, 'fotos', String(n))
    if (fotos[n - 1]) lote.set(referencia, { img: fotos[n - 1] })
    else lote.delete(referencia)
  }
}

export const crearProducto = async (datos, costo, productos, fotos = []) => {
  const id = siguienteId(productos)
  const lote = writeBatch(db)
  lote.set(documento('products', id), {
    ...datos,
    fotos: fotos.length,
    order: Number(id),
    createdAt: serverTimestamp(),
  })
  lote.set(documento('costs', id), { cost: numero(costo) })
  if (fotos.length > 0) guardarFotos(lote, id, fotos)
  await lote.commit()
  return id
}

export const actualizarProducto = async (id, cambios, fotos = null) => {
  const lote = writeBatch(db)
  lote.update(documento('products', id), {
    ...cambios,
    ...(fotos ? { fotos: fotos.length } : {}),
    updatedAt: serverTimestamp(),
  })
  if (fotos) guardarFotos(lote, id, fotos)
  await lote.commit()
}

export const guardarCosto = async (id, costo) => {
  await setDoc(documento('costs', id), { cost: numero(costo) })
}

export const sumarStock = async (id, unidades) => {
  await updateDoc(documento('products', id), { stock: increment(unidades) })
}

export const eliminarProducto = async (id) => {
  const lote = writeBatch(db)
  lote.delete(documento('products', id))
  lote.delete(documento('costs', id))
  guardarFotos(lote, id, [])
  await lote.commit()
}

const POR_LOTE = 400

export const cargarPlanilla = async ({ filas, productos, alAvanzar = () => {} }) => {
  let ultimo = productos.reduce((maximo, p) => Math.max(maximo, Number(p.id) || 0), 0)
  const pasos = filas.flatMap((fila) => {
    if (fila.accion === 'crear') {
      ultimo += 1
      const id = String(ultimo)
      return [
        (lote) =>
          lote.set(documento('products', id), {
            ...fila.campos,
            img: '',
            fotos: 0,
            order: Number(id),
            createdAt: serverTimestamp(),
          }),
        (lote) => lote.set(documento('costs', id), { cost: numero(fila.costo) }),
      ]
    }
    return [
      (lote) => lote.update(documento('products', fila.id), { ...fila.campos, updatedAt: serverTimestamp() }),
      ...(fila.costo === null ? [] : [(lote) => lote.set(documento('costs', fila.id), { cost: numero(fila.costo) })]),
    ]
  })
  for (let desde = 0; desde < pasos.length; desde += POR_LOTE) {
    const lote = writeBatch(db)
    pasos.slice(desde, desde + POR_LOTE).forEach((paso) => paso(lote))
    await lote.commit()
    alAvanzar(Math.min(desde + POR_LOTE, pasos.length) / pasos.length)
  }
}
