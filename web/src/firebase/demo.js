import { FieldValue, Timestamp, crearCuentas, crearMemoria } from '../../../compartido/memoria.js'
import { crearOperaciones } from '../../../compartido/operaciones.js'
import { correoDe } from '../../../compartido/tienda.js'
import { CUENTAS, datosIniciales } from '../demo/datos.js'
import { mercadopagoSimulado } from '../demo/mercadopago.js'
import { modeloSimulado } from '../demo/modelo.js'
import { transportistasSimulados } from '../demo/transportistas.js'

export { Timestamp }

export const db = crearMemoria(datosIniciales())
const cuentas = crearCuentas(CUENTAS)

const fallar = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo, code: `functions/${codigo}` })
const pausa = (ms) => new Promise((r) => setTimeout(r, ms))

const { operaciones } = crearOperaciones({
  db,
  auth: cuentas,
  FieldValue,
  Timestamp,
  fallar,
  cofre: { cerrar: (t) => t, abrir: (t) => t },
  modelo: modeloSimulado,
  comprobarClave: async () => ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
  transportistas: transportistasSimulados,
  mercadopago: mercadopagoSimulado,
})

let sesion = null
const oyentes = new Set()

const anunciar = async () => {
  const perfil = sesion && (await db.doc(`usuarios/${sesion.uid}`).get())
  const usuario = sesion ? { uid: sesion.uid, email: sesion.email, ...(perfil.exists ? perfil.data() : {}) } : null
  oyentes.forEach((cb) => cb(usuario))
}

export const llamar = (nombre) => async (datos) => {
  await pausa(nombre === 'probarAgente' ? 900 : 350)
  const quien = sesion ? { uid: sesion.uid, email: sesion.email } : null
  return operaciones[nombre](JSON.parse(JSON.stringify(datos ?? {})), quien)
}

export const observarSesion = (cb) => {
  oyentes.add(cb)
  anunciar()
  return () => oyentes.delete(cb)
}

export const iniciarSesion = async (usuario, clave) => {
  const cuenta = cuentas.buscar(correoDe(usuario))
  if (!cuenta || cuenta.password !== clave) {
    throw Object.assign(new Error('Credenciales'), { code: 'auth/invalid-credential' })
  }
  sesion = cuenta
  await anunciar()
}

export const registrarUsuario = async (email, clave) => {
  sesion = await cuentas.createUser({ email, password: clave })
  await anunciar()
}

export const cerrarSesion = async () => {
  sesion = null
  await anunciar()
}

export const recuperarClave = async () => {}

export const cambiarContrasena = async (actual, nueva) => {
  if (sesion?.password !== actual) throw Object.assign(new Error('Credenciales'), { code: 'auth/invalid-credential' })
  await cuentas.updateUser(sesion.uid, { password: nueva })
}

export const entrarComo = async (rol) => {
  const { email, password } = CUENTAS.find((c) => c.rol === rol)
  await iniciarSesion(email, password)
}

const envolver = (snap) => ({ id: snap.id, ref: snap.ref, exists: () => snap.exists, data: () => snap.data() })
const envolverConsulta = (snap) => ({
  ...snap,
  docs: snap.docs.map(envolver),
  forEach: (fn) => snap.docs.map(envolver).forEach(fn),
})

export const collection = (origen, ...ruta) => {
  if (origen === db) return db.collection(ruta.join('/'))
  return ruta.length > 1 ? origen.collection(ruta[0]).doc(ruta[1]).collection(ruta[2]) : origen.collection(ruta[0])
}
export const doc = (origen, ...ruta) => {
  if (origen === db) return db.doc(ruta.join('/'))
  return ruta.length > 0 ? origen.doc(ruta[0]) : origen.doc()
}
export const where =
  (...a) =>
  (c) =>
    c.where(...a)
export const orderBy =
  (...a) =>
  (c) =>
    c.orderBy(...a)
export const limit =
  (...a) =>
  (c) =>
    c.limit(...a)
export const query = (origen, ...partes) => partes.reduce((c, parte) => parte(c), origen)
export const getDoc = async (ref) => envolver(await ref.get())
export const getDocs = async (consulta) => envolverConsulta(await consulta.get())
export const onSnapshot = (origen, cb) =>
  origen.onSnapshot((snap) => cb(origen.esConsulta ? envolverConsulta(snap) : envolver(snap)))
export const setDoc = (ref, datos, opciones) => ref.set(datos, opciones)
export const updateDoc = (ref, cambios) => ref.update(cambios)
export const deleteDoc = (ref) => ref.delete()
export const addDoc = (coleccion, datos) => coleccion.add(datos)
export const writeBatch = () => db.batch()
export const runTransaction = (_, fn) =>
  db.runTransaction((tx) =>
    fn({ get: async (ref) => envolver(await tx.get(ref)), set: tx.set, update: tx.update, delete: tx.delete }),
  )
export const serverTimestamp = FieldValue.serverTimestamp
export const increment = FieldValue.increment
export const arrayUnion = FieldValue.arrayUnion
