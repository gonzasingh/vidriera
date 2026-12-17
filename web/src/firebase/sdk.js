import { USA_MEMORIA } from '../modo'

const sdk = USA_MEMORIA ? await import('./demo.js') : await import('./real.js')

export const {
  addDoc,
  arrayUnion,
  cambiarContrasena,
  cerrarSesion,
  collection,
  db,
  deleteDoc,
  doc,
  entrarComo,
  getDoc,
  getDocs,
  increment,
  iniciarSesion,
  limit,
  llamar,
  observarSesion,
  onSnapshot,
  orderBy,
  query,
  recuperarClave,
  registrarUsuario,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} = sdk
