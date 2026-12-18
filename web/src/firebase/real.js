import { initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth'
import {
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'
import { getFunctions, httpsCallableFromURL } from 'firebase/functions'
import { correoDe } from '../../../compartido/tienda.js'

export {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

const auth = getAuth(app)
const funciones = getFunctions(app)

export const llamar = (nombre) => async (datos) =>
  (await httpsCallableFromURL(funciones, `${location.origin}/api/${nombre}`)(datos)).data

export const observarSesion = (alCambiar) => {
  let dejarPerfil = () => {}
  const dejarCuenta = onAuthStateChanged(
    auth,
    (usuario) => {
      dejarPerfil()
      dejarPerfil = () => {}
      if (!usuario) return alCambiar(null)
      const base = { uid: usuario.uid, email: usuario.email }
      dejarPerfil = onSnapshot(
        doc(db, 'usuarios', usuario.uid),
        (perfil) => {
          if (!perfil.exists() && perfil.metadata.fromCache) return
          alCambiar({ ...base, ...(perfil.exists() ? perfil.data() : {}) })
        },
        () => alCambiar(base),
      )
    },
    () => alCambiar(null),
  )
  return () => {
    dejarPerfil()
    dejarCuenta()
  }
}

export const iniciarSesion = (usuario, clave) => signInWithEmailAndPassword(auth, correoDe(usuario), clave)
export const registrarUsuario = (email, clave) => createUserWithEmailAndPassword(auth, email, clave)
export const cerrarSesion = () => signOut(auth)
export const recuperarClave = (email) => sendPasswordResetEmail(auth, email)

export const cambiarContrasena = async (actual, nueva) => {
  const usuario = auth.currentUser
  if (!usuario) throw Object.assign(new Error('No hay sesión iniciada'), { code: 'app/sin-sesion' })
  await reauthenticateWithCredential(usuario, EmailAuthProvider.credential(usuario.email, actual))
  await updatePassword(usuario, nueva)
}
