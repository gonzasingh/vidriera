import {
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  limit,
  llamar,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '../firebase/sdk'
import { coleccion, documento, idTienda } from './rutas'

const lista = (respuesta) => respuesta.docs.map((d) => ({ ...d.data(), id: d.id }))

export const escucharTienda = (id, alCambiar, alFallar) =>
  onSnapshot(doc(db, 'tiendas', id), (d) => alCambiar(d.exists() ? { ...d.data(), id: d.id } : null), alFallar)

export const guardarTienda = (cambios) =>
  updateDoc(doc(db, 'tiendas', idTienda()), { ...cambios, actualizado: serverTimestamp() })

export const crearPedido = llamar('crearPedido')

export const escucharTiendas = (alCambiar, alFallar) =>
  onSnapshot(
    collection(db, 'tiendas'),
    (r) => alCambiar(lista(r).sort((a, b) => String(a.nombre).localeCompare(b.nombre, 'es'))),
    alFallar,
  )
export const escucharAccesos = (alCambiar, alFallar) =>
  onSnapshot(collection(db, 'usuarios'), (r) => alCambiar(lista(r)), alFallar)
export const escucharSolicitudes = (alCambiar, alFallar) =>
  onSnapshot(
    query(collection(db, 'solicitudes'), orderBy('creado', 'desc'), limit(100)),
    (r) => alCambiar(lista(r)),
    alFallar,
  )

const cambiarTienda = (id, cambios) => updateDoc(doc(db, 'tiendas', id), { ...cambios, actualizado: serverTimestamp() })
export const pausarTienda = (id, activo) => cambiarTienda(id, { activo })
export const cambiarPlan = (id, plan) => cambiarTienda(id, { plan })
export const borrarSolicitud = (id) => deleteDoc(doc(db, 'solicitudes', id))
export const crearTienda = llamar('crearTienda')
export const definirAcceso = llamar('definirAcceso')
export const eliminarTienda = llamar('eliminarTienda')
export const pedirTienda = llamar('pedirTienda')
export const prepararMaestra = llamar('prepararMaestra')

export const obtenerDatosEnvio = async (uid) => {
  const d = await getDoc(doc(db, 'compradores', uid))
  return d.exists() ? (d.data().shipping ?? null) : null
}
export const guardarDatosEnvio = (uid, datos) =>
  setDoc(doc(db, 'compradores', uid), { shipping: datos, updatedAt: serverTimestamp() })

export const guardarAgente = (cambios) => setDoc(documento('config', 'agente'), cambios, { merge: true })
export const guardarClaveGemini = llamar('guardarClaveGemini')
export const quitarClaveGemini = llamar('quitarClaveGemini')
export const probarAgente = llamar('probarAgente')
export const responderConversacion = llamar('responderConversacion')
export const conectarMeta = llamar('conectarMeta')
export const usarWhatsAppWeb = llamar('usarWhatsAppWeb')
export const describirFoto = llamar('describirFoto')
export const pedirQr = () => guardarTienda({ 'whatsapp.pedidoQr': Date.now() })

export const escucharMensajes = (telefono, alCambiar) =>
  onSnapshot(query(coleccion(`conversaciones/${telefono}/mensajes`), orderBy('creado', 'desc'), limit(80)), (r) =>
    alCambiar(lista(r).reverse()),
  )
export const actualizarConversacion = (telefono, cambios) =>
  updateDoc(documento('conversaciones', telefono), { ...cambios, actualizado: serverTimestamp() })

export const cotizarEnvio = llamar('cotizarEnvio')
export const guardarEnvios = llamar('guardarEnvios')
export const guardarIcono = (icono) => llamar('guardarIcono')({ tiendaId: idTienda(), icono })
export const conectarTransportista = llamar('conectarTransportista')
export const desconectarTransportista = llamar('desconectarTransportista')

export const enlaceMercadoPago = llamar('enlaceMercadoPago')
export const conectarMercadoPago = llamar('conectarMercadoPago')
export const guardarCobros = llamar('guardarCobros')
export const desconectarMercadoPago = llamar('desconectarMercadoPago')
export const pagarPedido = llamar('pagarPedido')
export const estadoDePago = llamar('estadoDePago')

export const claveDeAvisos = llamar('claveDeAvisos')
export const guardarDispositivo = llamar('guardarDispositivo')
export const quitarDispositivo = llamar('quitarDispositivo')
export const probarDispositivo = llamar('probarDispositivo')
