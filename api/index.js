import { createHash, timingSafeEqual } from 'node:crypto'
import express from 'express'
import { cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'
import { crearCofre } from '../compartido/cofre.js'
import { crearGemini } from '../compartido/gemini.js'
import { crearOperaciones } from '../compartido/operaciones.js'
import { crearMeta, firmaValida } from './meta.js'
import { atender, fallar } from './protocolo.js'

const leerCuenta = (texto) => {
  if (!texto) return { problema: 'Falta FIREBASE_SERVICE_ACCOUNT en Vercel' }
  try {
    return { credencial: cert(JSON.parse(texto)) }
  } catch {
    return { problema: 'FIREBASE_SERVICE_ACCOUNT está mal copiada: pegá el contenido completo del archivo .json' }
  }
}
const { credencial, problema: problemaCuenta } = leerCuenta(process.env.FIREBASE_SERVICE_ACCOUNT)
if (problemaCuenta && process.env.VERCEL) console.error(problemaCuenta)
initializeApp(credencial ? { credential: credencial } : undefined)

const resumen = (texto) => createHash('sha256').update(String(texto)).digest()
const esClaveMaestra = async (clave) =>
  Boolean(process.env.CLAVE_MAESTRA) && timingSafeEqual(resumen(clave), resumen(process.env.CLAVE_MAESTRA))

const diagnosticar = (e) => {
  const texto = String(e?.message ?? '')
  if (/default credentials|project id/i.test(texto)) return 'Falta FIREBASE_SERVICE_ACCOUNT en Vercel'
  if (e?.code === 5) return 'No existe la base de Firestore: creala en Firebase › Firestore Database'
  if (e?.code === 7) return 'La cuenta de servicio no tiene permiso: revisá que sea del mismo proyecto'
  if (e?.code === 16) return 'La clave de la cuenta de servicio no sirve: bajá una nueva'
  return `Firestore respondió con error ${e?.code ?? 'desconocido'}`
}

const produccion = process.env.VERCEL_PROJECT_PRODUCTION_URL
const direccion = process.env.APP_URL || (produccion ? `https://${produccion}` : '')

const db = getFirestore()
const sinCofre = () => {
  throw fallar('failed-precondition', 'Falta configurar CLAVE_CIFRADO en el servidor')
}
const cofre = process.env.CLAVE_CIFRADO ? crearCofre(process.env.CLAVE_CIFRADO) : { cerrar: sinCofre, abrir: sinCofre }
const meta = process.env.META_APP_SECRET ? crearMeta({ db, FieldValue, cofre }) : null
const { operaciones, agente } = crearOperaciones({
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
})

const app = express()
app.disable('x-powered-by')

let ultimoEstado = { vence: 0, firestore: '' }
app.get('/api/estado', async (req, res) => {
  if (Date.now() > ultimoEstado.vence) {
    let firestore = problemaCuenta ?? 'ok'
    if (!problemaCuenta) {
      try {
        await db.collection('tiendas').limit(1).get()
      } catch (e) {
        console.error('estado', e)
        firestore = diagnosticar(e)
      }
    }
    ultimoEstado = { vence: Date.now() + 60000, firestore }
  }
  res.set('Cache-Control', 'no-store').json({
    firestore: ultimoEstado.firestore,
    claveCifrado: Boolean(process.env.CLAVE_CIFRADO),
    claveMaestra: Boolean(process.env.CLAVE_MAESTRA),
    meta: Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
  })
})

app.get('/api/whatsapp', (req, res) => {
  const valido = process.env.META_VERIFY_TOKEN && req.query['hub.verify_token'] === process.env.META_VERIFY_TOKEN
  if (req.query['hub.mode'] !== 'subscribe' || !valido) return res.sendStatus(403)
  res.type('text/plain').send(String(req.query['hub.challenge'] ?? ''))
})

app.post('/api/whatsapp', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
  if (!meta || !firmaValida(req.body, req.headers['x-hub-signature-256'], process.env.META_APP_SECRET))
    return res.sendStatus(401)
  try {
    await meta.recibir(JSON.parse(req.body.toString('utf8')), agente)
  } catch (e) {
    console.error('whatsapp', e)
  }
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
  res.json({ hechos })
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
