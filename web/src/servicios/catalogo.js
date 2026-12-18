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
const PESO_POR_LOTE = 4_000_000

export const cargarPlanilla = async ({ filas, productos, prepararFotos = null, alAvanzar = () => {} }) => {
  let ultimo = productos.reduce((maximo, p) => Math.max(maximo, Number(p.id) || 0), 0)
  const ids = new Map()
  filas
    .filter((fila) => fila.accion === 'crear')
    .sort((a, b) => (a.orden ?? Infinity) - (b.orden ?? Infinity))
    .forEach((fila) => {
      ultimo += 1
      ids.set(fila, String(ultimo))
    })

  const pasos = filas.flatMap((fila) => {
    if (fila.accion === 'crear') {
      const id = ids.get(fila)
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
      ...(Object.keys(fila.campos).length === 0
        ? []
        : [(lote) => lote.update(documento('products', fila.id), { ...fila.campos, updatedAt: serverTimestamp() })]),
      ...(fila.costo === null ? [] : [(lote) => lote.set(documento('costs', fila.id), { cost: numero(fila.costo) })]),
    ]
  })
  const conFoto = prepararFotos ? filas.filter((fila) => fila.foto) : []
  const total = pasos.length + conFoto.length || 1
  let hechos = 0

  for (let desde = 0; desde < pasos.length; desde += POR_LOTE) {
    const lote = writeBatch(db)
    pasos.slice(desde, desde + POR_LOTE).forEach((paso) => paso(lote))
    await lote.commit()
    hechos = Math.min(desde + POR_LOTE, pasos.length)
    alAvanzar(hechos / total)
  }

  const sinFoto = []
  let lote = null
  let operaciones = 0
  let peso = 0
  for (const fila of conFoto) {
    const listas = await prepararFotos(fila).catch(() => null)
    if (listas?.fotos?.length > 0) {
      const pesoFila = listas.fotos.reduce((suma, foto) => suma + foto.length, listas.img.length)
      if (lote && (operaciones + 5 > POR_LOTE || peso + pesoFila > PESO_POR_LOTE)) {
        await lote.commit()
        lote = null
      }
      if (!lote) {
        lote = writeBatch(db)
        operaciones = 0
        peso = 0
      }
      const id = fila.id ?? ids.get(fila)
      guardarFotos(lote, id, listas.fotos)
      lote.update(documento('products', id), {
        img: listas.img,
        fotos: listas.fotos.length,
        updatedAt: serverTimestamp(),
      })
      operaciones += 5
      peso += pesoFila
    } else sinFoto.push(fila.fila)
    hechos += 1
    alAvanzar(hechos / total)
  }
  if (lote) await lote.commit()
  return { sinFoto }
}
