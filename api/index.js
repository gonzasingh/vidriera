import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import express from 'express'
import { cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'
import * as webpush from 'web-push'
import { crearCofre } from '../compartido/cofre.js'
import { crearGemini } from '../compartido/gemini.js'
import { crearOperaciones } from '../compartido/operaciones.js'
import { crearPush } from '../compartido/push.js'
import { ID_VALIDO } from '../compartido/tienda.js'
import { compararProyectos, diagnosticar, leerCuentaDeServicio, resumirWhatsApp } from './diagnostico.js'
import { crearInstalable } from './instalable.js'
import { crearMercadoPago } from './mercadopago.js'
import { crearMeta, firmaValida } from './meta.js'
import { atender, fallar } from './protocolo.js'
import { crearTransportistas } from './transportistas.js'

const cuenta = leerCuentaDeServicio(process.env.FIREBASE_SERVICE_ACCOUNT)
let problemaCuenta = cuenta.problema ?? null
let credencial
try {
  credencial = cuenta.datos ? cert(cuenta.datos) : undefined
} catch {
  problemaCuenta = 'FIREBASE_SERVICE_ACCOUNT está mal copiada: pegá el contenido completo del archivo .json'
}
if (problemaCuenta && process.env.VERCEL) console.error(problemaCuenta)
initializeApp(credencial ? { credential: credencial } : undefined)
const proyectoWeb = process.env.VITE_FIREBASE_PROJECT_ID ?? ''

const resumen = (texto) => createHash('sha256').update(String(texto)).digest()
const esClaveMaestra = async (clave) =>
  Boolean(process.env.CLAVE_MAESTRA) && timingSafeEqual(resumen(clave), resumen(process.env.CLAVE_MAESTRA))

const produccion = process.env.VERCEL_PROJECT_PRODUCTION_URL
const direccion = process.env.APP_URL || (produccion ? `https://${produccion}` : '')

const db = getFirestore()
const sinCofre = () => {
  throw fallar('failed-precondition', 'Falta configurar CLAVE_CIFRADO en el servidor')
}
const cofre = process.env.CLAVE_CIFRADO ? crearCofre(process.env.CLAVE_CIFRADO) : { cerrar: sinCofre, abrir: sinCofre }
const meta = process.env.META_APP_SECRET
  ? crearMeta({ db, FieldValue, cofre, appSecret: process.env.META_APP_SECRET })
  : null
const push = crearPush({
  db,
  FieldValue,
  fallar,
  webpush,
  contacto: direccion.startsWith('https://') ? direccion : 'https://tuvidriera.vercel.app',
})
const instalable = crearInstalable({ db })
const {
  operaciones: propias,
  agente,
  pagos,
} = crearOperaciones({
  db,
  auth: getAuth(),
  FieldValue,
  Timestamp,
  fallar,
  cofre,
  modelo: crearGemini(),
  direccion,
  meta,
  esClaveMaestra,
  transportistas: crearTransportistas(),
  firmar: async (texto) => {
    if (!process.env.CLAVE_CIFRADO) throw fallar('failed-precondition', 'Falta configurar CLAVE_CIFRADO en el servidor')
    return createHmac('sha256', process.env.CLAVE_CIFRADO).update(`envio|${texto}`).digest('base64url')
  },
  anotarEnvio: (tiendaId, transportista, e) => console.error('envio', tiendaId, transportista, e?.message),
  mercadopago: crearMercadoPago({
    clientId: process.env.MP_CLIENT_ID,
    clientSecret: process.env.MP_CLIENT_SECRET,
  }),
  anotarPago: (tiendaId, e) => console.error('mercadopago', tiendaId, e?.estado ?? '', e?.message, e?.detalle ?? ''),
  notificar: push.notificar,
})
const operaciones = { ...propias, ...push.operaciones }

const app = express()
app.disable('x-powered-by')

const anotarMeta = (datos) =>
  db
    .doc('sistema/whatsapp')
    .set(datos, { merge: true })
    .catch((e) => console.error('anotar', e))

let ultimoEstado = { vence: 0, firestore: '', detalle: null }
let ultimoWhatsApp = { vence: 0, datos: null }
app.get('/api/estado', async (req, res) => {
  if (Date.now() > ultimoEstado.vence) {
    let firestore = problemaCuenta ?? compararProyectos(cuenta.proyecto, proyectoWeb) ?? 'ok'
    let detalle = null
    if (firestore === 'ok') {
      try {
        await db.collection('tiendas').limit(1).get()
      } catch (e) {
        console.error('estado', e)
        firestore = diagnosticar(e, cuenta.proyecto, cuenta.datos?.client_email)
        detalle = String(e?.details || e?.message || '').slice(0, 400)
      }
    }
    ultimoEstado = { vence: Date.now() + 60000, firestore, detalle }
  }
  if (meta && ultimoEstado.firestore === 'ok' && Date.now() > ultimoWhatsApp.vence) {
    const [snap, conectadas] = await Promise.all([
      db.doc('sistema/whatsapp').get(),
      db.collection('tiendas').where('whatsapp.via', '==', 'meta').count().get(),
    ]).catch(() => [null, null])
    ultimoWhatsApp = { vence: Date.now() + 15000, datos: resumirWhatsApp(snap?.data(), conectadas?.data().count) }
  }
  res.set('Cache-Control', 'no-store').json({
    firestore: ultimoEstado.firestore,
    detalle: ultimoEstado.detalle,
    proyecto: cuenta.proyecto || null,
    cuentaServicio: cuenta.datos?.client_email ?? null,
    claveCifrado: Boolean(process.env.CLAVE_CIFRADO),
    claveMaestra: Boolean(process.env.CLAVE_MAESTRA),
    meta: Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
    whatsapp: meta ? ultimoWhatsApp.datos : null,
    mercadopago: Boolean(process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET),
  })
})

app.get('/api/whatsapp', async (req, res) => {
  const valido = process.env.META_VERIFY_TOKEN && req.query['hub.verify_token'] === process.env.META_VERIFY_TOKEN
  if (req.query['hub.mode'] === 'subscribe' && meta)
    await anotarMeta({
      ultimaVerificacion: FieldValue.serverTimestamp(),
      verificacion: valido ? 'ok' : 'El token de verificación no coincide con META_VERIFY_TOKEN',
    })
  if (req.query['hub.mode'] !== 'subscribe' || !valido) return res.sendStatus(403)
  res.type('text/plain').send(String(req.query['hub.challenge'] ?? ''))
})

app.post('/api/whatsapp', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
  if (!meta || !firmaValida(req.body, req.headers['x-hub-signature-256'], process.env.META_APP_SECRET)) {
    if (meta && req.headers['x-hub-signature-256']) await anotarMeta({ firmaInvalida: FieldValue.serverTimestamp() })
    return res.sendStatus(401)
  }
  const anotacion = { ultimoAviso: FieldValue.serverTimestamp() }
  try {
    const resultado = await meta.recibir(JSON.parse(req.body.toString('utf8')), agente)
    if (resultado) Object.assign(anotacion, { ultimoMensaje: FieldValue.serverTimestamp(), resultado, error: null })
  } catch (e) {
    console.error('whatsapp', e)
    Object.assign(anotacion, { ultimoMensaje: FieldValue.serverTimestamp(), resultado: 'Falló', error: e.message })
  }
  await anotarMeta(anotacion)
  res.sendStatus(200)
})

app.get('/api/seguimientos', async (req, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`)
    return res.sendStatus(401)
  let hechos = 0
  if (meta) {
    const tiendas = await db.collection('tiendas').where('whatsapp.via', '==', 'meta').get()
    for (const doc of tiendas.docs) {
      const tienda = { id: doc.id, ...doc.data() }
      try {
        hechos += await agente.procesarSeguimientos({
          tiendaId: doc.id,
          enviar: (telefono, mensajes) => meta.enviar(tienda, telefono, mensajes),
        })
        await meta.despachar(tienda)
      } catch (e) {
        console.error('seguimientos', doc.id, e)
      }
    }
  }
  await pagos.renovarConexiones().catch((e) => console.error('mercadopago', e))
  res.json({ hechos })
})

app.get('/api/mercadopago', (req, res) => {
  const estado = String(req.query.state ?? '')
  const [tiendaId] = estado.split('.')
  if (!ID_VALIDO.test(tiendaId)) return res.redirect('/ingresar')
  const datos = new URLSearchParams({ codigo: String(req.query.code ?? ''), estado })
  res.set('Cache-Control', 'no-store').redirect(`/${tiendaId}/panel/cobros?${datos}`)
})

app.post('/api/mercadopago/:tiendaId', express.json({ limit: '100kb' }), async (req, res) => {
  const tipo = req.body?.type ?? req.query.type ?? req.query.topic
  const id = req.body?.data?.id ?? req.query['data.id'] ?? req.query.id
  try {
    if (tipo === 'payment') await pagos.recibirAviso(req.params.tiendaId, String(id ?? ''))
    res.sendStatus(200)
  } catch (e) {
    console.error('mercadopago', req.params.tiendaId, e?.message)
    res.sendStatus(500)
  }
})

app.get('/api/app/:tiendaId/:archivo', async (req, res) => {
  try {
    const r = await instalable(req.params.tiendaId, req.params.archivo, req.query.v)
    if (!r) return res.status(404).set('Cache-Control', 'public, max-age=300').end()
    res.status(200).set('Cache-Control', r.cache).type(r.tipo).send(r.cuerpo)
  } catch (e) {
    console.error('app', e)
    res.status(500).set('Cache-Control', 'no-store').end()
  }
})

app.post('/api/:nombre', express.json({ limit: '1mb' }), async (req, res) => {
  const r = await atender({
    operaciones,
    verificarToken: (token) => getAuth().verifyIdToken(token),
    nombre: req.params.nombre,
    autorizacion: req.headers.authorization,
    cuerpo: req.body,
  })
  res.status(r.estado).set('Cache-Control', 'no-store').json(r.cuerpo)
})

if (!process.env.VERCEL) {
  const puerto = Number(process.env.PORT) || 3001
  app.listen(puerto, '127.0.0.1', () => console.log(`API en http://localhost:${puerto}`))
}

export default app
