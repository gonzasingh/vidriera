import { addDoc, deleteDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from '../firebase/sdk'
import { coleccion, documento } from './rutas'

const limpiar = ({ type, amount, method, category, note }) => ({
  type,
  amount: Number(amount),
  method,
  category: type === 'egreso' ? category : 'ingreso',
  note: note.trim(),
})

export const agregarMovimiento = async (movimiento, por) => {
  await addDoc(coleccion('movements'), { ...limpiar(movimiento), by: por, date: serverTimestamp() })
}

export const actualizarMovimiento = async (id, movimiento, fecha) => {
  const cambios = { ...limpiar(movimiento), updatedAt: serverTimestamp() }
  if (fecha) cambios.date = Timestamp.fromDate(fecha)
  await updateDoc(documento('movements', id), cambios)
}

export const eliminarMovimiento = async (id) => {
  await deleteDoc(documento('movements', id))
}

export const guardarSaldos = async (cambios) => {
  await setDoc(documento('config', 'caja'), { ...cambios, updatedAt: serverTimestamp() }, { merge: true })
}
