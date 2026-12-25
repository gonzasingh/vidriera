import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  isLidUser,
  isPnUser,
  useMultiFileAuthState,
} from 'baileys'
import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'
import pino from 'pino'
import QRCode from 'qrcode'
import * as webpush from 'web-push'
import { crearAgente } from '../../compartido/agente.js'
import { crearCofre } from '../../compartido/cofre.js'
import { crearGemini } from '../../compartido/gemini.js'
import { crearClaveDe } from '../../compartido/operaciones.js'
import { crearPedidos } from '../../compartido/pedidos.js'
import { permite } from '../../compartido/planes.js'
import { crearPush } from '../../compartido/push.js'
import { adjuntoDe, crearAgrupador, crearTurnos, fotoParaEnviar, textoDe } from './mensajes.js'

const SESIONES = process.env.CARPETA_SESIONES ?? './sesiones'
const ESPERA = Number(process.env.ESPERA_ANTES_DE_RESPONDER_MS ?? 5000)
const MINUTO = 60000
const MAX_INTENTOS = 4

initializeApp()
const db = getFirestore()
const log = pino({ level: process.env.LOG ?? 'info' })
const silencio = pino({ level: 'silent' })
const sesiones = new Map()
const conocidas = new Set()
const enTurno = crearTurnos()

const fallar = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo })
const cofre = crearCofre(process.env.CLAVE_CIFRADO)
const { notificar } = crearPush({
  db,
  FieldValue,
  fallar,
  webpush,
  contacto: process.env.APP_URL || 'https://tuvidriera.vercel.app',
})
const agente = crearAgente({
  db,
  FieldValue,
  Timestamp,
  pedidos: crearPedidos({ db, FieldValue, fallar, notificar }),
  notificar,
  modelo: crearGemini(),
  claveDe: crearClaveDe({ db, cofre }),
  direccion: (process.env.APP_URL ?? '').replace(/\/$/, ''),
})

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
const estadoRef = (tiendaId) => db.doc(`tiendas/${tiendaId}/privado/whatsapp`)
const anotar = (tiendaId, datos) =>
  estadoRef(tiendaId).set({ ...datos, actualizado: FieldValue.serverTimestamp() }, { merge: true })
const marcarVinculo = (tiendaId, conectado) => db.doc(`tiendas/${tiendaId}`).update({ 'whatsapp.conectado': conectado })

const telefonoDe = (clave) => {
  const jid = clave.remoteJid ?? ''
  if (isPnUser(jid)) return jid.split('@')[0].split(':')[0]
  if (isLidUser(jid) && clave.remoteJidAlt) return clave.remoteJidAlt.split('@')[0].split(':')[0]
  return null
}

async function mandar(sesion, jid, mensajes) {
  for (const { texto, foto } of mensajes) {
    await sesion.sock.sendPresenceUpdate('composing', jid).catch(() => {})
    await esperar(900 + Math.min(2600, (texto?.length ?? 0) * 18))
    const imagen = fotoParaEnviar(foto)
    await sesion.sock.sendMessage(jid, imagen ? { image: imagen, caption: texto } : { text: texto })
    await sesion.sock.sendPresenceUpdate('paused', jid).catch(() => {})
  }
}

async function enviarA(sesion, telefono, mensajes) {
  const [destino] = await sesion.sock.onWhatsApp(telefono)
  if (!destino?.exists) throw Object.assign(new Error('Ese número no tiene WhatsApp'), { definitivo: true })
  await mandar(sesion, destino.jid, mensajes)
}

async function atender(sesion, { jid, telefono, nombre, texto, adjunto }) {
  const { mensajes, error } = await agente.atender({
    tiendaId: sesion.tiendaId,
    telefono,
    nombre,
    texto,
    adjunto: adjunto && { mime: adjunto.mime, datos: adjunto.datos },
    miniatura: adjunto?.miniatura ?? '',
  })
  if (error) log.warn({ tienda: sesion.tiendaId, error }, 'el agente no respondió')
  if (mensajes.length > 0) await mandar(sesion, jid, mensajes)
}

async function recibir(sesion, m) {
  if (m.key.fromMe || !m.message) return
  const telefono = telefonoDe(m.key)
  if (!telefono) return
  const texto = textoDe(m.message)
  const archivo = adjuntoDe(m.message)
  if (!texto && !archivo) return
  let adjunto = null
  if (archivo) {
    const datos = await downloadMediaMessage(
      m,
      'buffer',
      {},
      { logger: silencio, reuploadRequest: sesion.sock.updateMediaMessage },
    )
    adjunto = {
      mime: archivo.mime,
      datos: datos.toString('base64'),
      miniatura: archivo.miniatura ? `data:image/jpeg;base64,${Buffer.from(archivo.miniatura).toString('base64')}` : '',
    }
  }
  sesion.agrupador.sumar(telefono, { jid: m.key.remoteJid, telefono, nombre: m.pushName ?? '', texto, adjunto })
}

async function despachar(sesion) {
  if (sesion.despachando || !sesion.conectado) return
  sesion.despachando = true
  try {
    for (const doc of sesion.salida) {
      if (!sesion.conectado || sesion.cerrada) break
      const datos = await db.runTransaction(async (tx) => {
        const snap = await tx.get(doc.ref)
        if (!snap.exists || snap.data().estado !== 'pendiente') return null
        tx.update(doc.ref, { estado: 'enviando' })
        return snap.data()
      })
      if (!datos) continue
      try {
        await enviarA(sesion, datos.telefono, [datos])
        await doc.ref.update({ estado: 'enviado', enviado: FieldValue.serverTimestamp() })
      } catch (e) {
        const intentos = (datos.intentos ?? 0) + 1
        const sigue = !e.definitivo && intentos < MAX_INTENTOS
        await doc.ref.update({
          estado: sigue ? 'pendiente' : 'fallido',
          intentos,
          error: String(e.message).slice(0, 300),
        })
      }
      await esperar(1500 + Math.random() * 1500)
    }
  } finally {
    sesion.despachando = false
  }
}

async function conectar(sesion) {
  const { tiendaId } = sesion
  const carpeta = join(SESIONES, tiendaId)
  mkdirSync(carpeta, { recursive: true })
  const { state, saveCreds } = await useMultiFileAuthState(carpeta)
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }))
  if (sesion.cerrada) return
  const sock = makeWASocket({
    version,
    auth: state,
    logger: silencio,
    browser: Browsers.ubuntu('Vidriera'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
  })
  sesion.sock = sock
  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (sesion.cerrada) return
    if (qr)
      await anotar(tiendaId, { estado: 'esperando_qr', qr: await QRCode.toDataURL(qr, { margin: 1, width: 360 }) })
    if (connection === 'open') {
      sesion.conectado = true
      const numero = sock.user?.id?.split(':')[0]?.split('@')[0] ?? null
      await anotar(tiendaId, { estado: 'conectado', qr: null, numero, conectadoEn: FieldValue.serverTimestamp() })
      await marcarVinculo(tiendaId, true)
      log.info({ tienda: tiendaId, numero }, 'conectado')
      despachar(sesion)
    }
    if (connection === 'close') {
      sesion.conectado = false
      const codigo = lastDisconnect?.error?.output?.statusCode
      const cerrada = codigo === DisconnectReason.loggedOut
      if (cerrada || (!state.creds.me && codigo === DisconnectReason.timedOut)) {
        if (cerrada) rmSync(carpeta, { recursive: true, force: true })
        await anotar(tiendaId, { estado: cerrada ? 'desvinculado' : 'sin_vincular', qr: null })
        await marcarVinculo(tiendaId, false)
        soltar(tiendaId)
        return
      }
      await anotar(tiendaId, { estado: 'reconectando' })
      const reconectar = () =>
        !sesion.cerrada &&
        conectar(sesion).catch((e) => {
          log.error({ tienda: tiendaId, error: e.message }, 'no se pudo reconectar')
          setTimeout(reconectar, 30000)
        })
      setTimeout(reconectar, 4000)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const m of messages) {
      await recibir(sesion, m).catch((e) =>
        log.error({ tienda: tiendaId, error: e.message }, 'no se pudo leer un mensaje'),
      )
    }
  })
}

async function abrir(tiendaId) {
  if (sesiones.has(tiendaId)) return
  const sesion = { tiendaId, conectado: false, despachando: false, cerrada: false, salida: [], parar: [] }
  sesion.agrupador = crearAgrupador(ESPERA, (mensaje) =>
    enTurno(`${tiendaId}/${mensaje.telefono}`, () => atender(sesion, mensaje)).catch((e) =>
      log.error({ tienda: tiendaId, error: e.message }, 'no se pudo atender un mensaje'),
    ),
  )
  sesiones.set(tiendaId, sesion)
  await conectar(sesion)
  if (sesion.cerrada) return

  const base = db.doc(`tiendas/${tiendaId}`)
  const dejar = base
    .collection('salida')
    .where('estado', '==', 'pendiente')
    .onSnapshot(
      (snap) => {
        sesion.salida = snap.docs
        despachar(sesion).catch((e) => log.error({ tienda: tiendaId, error: e.message }, 'falló un envío'))
      },
      (e) => log.error({ tienda: tiendaId, error: e.message }, 'se cortó la escucha de mensajes'),
    )
  const seguir = async () => {
    if (!sesion.conectado) return
    await agente.procesarSeguimientos({
      tiendaId,
      enviar: (telefono, mensajes) => enTurno(`${tiendaId}/${telefono}`, () => enviarA(sesion, telefono, mensajes)),
    })
  }
  const latir = () => estadoRef(tiendaId).set({ latido: FieldValue.serverTimestamp() }, { merge: true })
  const avisar = (e) => log.warn({ tienda: tiendaId, error: e.message }, 'tarea periódica')
  const relojes = [
    setInterval(() => seguir().catch(avisar), 5 * MINUTO),
    setInterval(() => latir().catch(avisar), 5 * MINUTO),
  ]
  sesion.parar.push(dejar, ...relojes.map((r) => () => clearInterval(r)))
  await latir()
}

function soltar(tiendaId) {
  const sesion = sesiones.get(tiendaId)
  if (!sesion) return
  sesion.cerrada = true
  sesiones.delete(tiendaId)
  sesion.parar.forEach((parar) => parar())
  sesion.sock?.end()
}

async function olvidar(tiendaId) {
  const sesion = sesiones.get(tiendaId)
  if (sesion) {
    sesion.cerrada = true
    if (sesion.conectado) await sesion.sock.logout().catch(() => {})
    soltar(tiendaId)
  }
  rmSync(join(SESIONES, tiendaId), { recursive: true, force: true })
}

const abrirConReintento = (tiendaId) =>
  abrir(tiendaId).catch((e) => {
    log.error({ tienda: tiendaId, error: e.message }, 'no se pudo abrir la tienda; se reintenta')
    soltar(tiendaId)
    setTimeout(() => conocidas.has(tiendaId) && abrirConReintento(tiendaId), 30000)
  })

const vinculada = (tiendaId) => {
  try {
    return Boolean(JSON.parse(readFileSync(join(SESIONES, tiendaId, 'creds.json'), 'utf8')).me)
  } catch {
    return false
  }
}

const pedidosQr = new Map()
db.collection('tiendas')
  .where('whatsapp.via', '==', 'web')
  .onSnapshot(
    (snap) => {
      for (const cambio of snap.docChanges()) {
        const { id } = cambio.doc
        const tienda = cambio.doc.data()
        if (cambio.type === 'removed') {
          conocidas.delete(id)
          olvidar(id).catch((e) => log.error({ tienda: id, error: e.message }, 'no se pudo desvincular'))
          continue
        }
        const pedido = tienda.whatsapp.pedidoQr ?? null
        const pidio = cambio.type === 'modified' && pedido !== pedidosQr.get(id)
        pedidosQr.set(id, pedido)
        conocidas.add(id)
        if (!permite(tienda, 'agente')) {
          soltar(id)
          continue
        }
        if (vinculada(id) || pidio) abrirConReintento(id)
        else if (tienda.whatsapp.conectado) marcarVinculo(id, false).catch(() => {})
      }
    },
    (e) => {
      log.error({ error: e.message }, 'se cortó la escucha de tiendas')
      process.exit(1)
    },
  )
log.info('Atendiendo a las tiendas con plan Pro')
