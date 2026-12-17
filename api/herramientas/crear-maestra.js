import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { CLAVE_MINIMA, USUARIO_ADMIN, correoDe } from '../../compartido/tienda.js'

const preguntarOculto = (pregunta) => {
  let ocultar = false
  const salida = new Writable({
    write(trozo, codificacion, listo) {
      if (!ocultar) process.stdout.write(trozo, codificacion)
      listo()
    },
  })
  const consola = createInterface({ input: process.stdin, output: salida, terminal: true })
  return new Promise((resolver) => {
    consola.question(pregunta, (respuesta) => {
      consola.close()
      process.stdout.write('\n')
      resolver(respuesta)
    })
    ocultar = true
  })
}

const clave = await preguntarOculto(`Contraseña para "${USUARIO_ADMIN}": `)
if (clave.length < CLAVE_MINIMA) {
  console.error(`Tiene que tener al menos ${CLAVE_MINIMA} caracteres.`)
  process.exit(1)
}
if ((await preguntarOculto('Repetila: ')) !== clave) {
  console.error('No coinciden. No se cambió nada.')
  process.exit(1)
}

initializeApp()
const auth = getAuth()
const db = getFirestore()
const email = correoDe(USUARIO_ADMIN)
const anterior = await auth.getUserByEmail(email).catch((e) => {
  if (e.code !== 'auth/user-not-found') throw e
  return null
})
if (anterior) {
  await db.doc(`usuarios/${anterior.uid}`).delete()
  await auth.deleteUser(anterior.uid)
}
const cuenta = await auth.createUser({ email, password: clave, displayName: 'Cuenta maestra' })
await db
  .doc(`usuarios/${cuenta.uid}`)
  .set({ tiendaId: '*', rol: 'admin', usuario: USUARIO_ADMIN, nombre: 'Cuenta maestra', email })
console.log(`Listo. Entrás en /ingresar con el usuario "${USUARIO_ADMIN}".`)
process.exit(0)
