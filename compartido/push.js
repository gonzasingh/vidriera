import { createHash } from 'node:crypto'
import { AJUSTES, AJUSTE_DE, etiquetaDeNovedad, rutaDeNovedad, textoDeNovedad } from './novedades.js'
import { linkWhatsApp } from './telefono.js'

const SERVICIOS =
  /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)$/
const CLAVE = /^[A-Za-z0-9_-]{16,200}$/
const MAXIMO = 30
const UN_DIA = 24 * 3600
const DADO_DE_BAJA = [404, 410]

const idDe = (endpoint) => createHash('sha256').update(endpoint).digest('hex').slice(0, 40)
const ajustesDe = (a) => Object.fromEntries(Object.keys(AJUSTES).map((k) => [k, a?.[k] !== false]))

export function crearPush({ db, FieldValue, fallar, webpush, contacto }) {
  let claves = null

  async function leerClaves() {
    const ref = db.doc('sistema/push')
    const guardadas = (await ref.get()).data()
    if (guardadas?.publica) return guardadas
    const nuevas = webpush.generateVAPIDKeys()
    return db.runTransaction(async (tx) => {
      const otra = (await tx.get(ref)).data()
      if (otra?.publica) return otra
      const datos = { publica: nuevas.publicKey, privada: nuevas.privateKey }
      tx.set(ref, { ...datos, creado: FieldValue.serverTimestamp() })
      return datos
    })
  }

  function pedirClaves() {
    claves ??= leerClaves().catch((e) => {
      claves = null
      throw e
    })
    return claves
  }

  async function esDelEquipo(uid, tiendaId) {
    const perfil = uid ? (await db.doc(`usuarios/${uid}`).get()).data() : null
    return Boolean(perfil) && (perfil.tiendaId === tiendaId || perfil.rol === 'admin')
  }

  async function preparar(d, quien) {
    const tiendaId = String(d.tiendaId ?? '')
    if (!tiendaId || tiendaId.includes('/')) throw fallar('invalid-argument', 'Revisá la tienda')
    if (!(await esDelEquipo(quien?.uid, tiendaId))) {
      throw fallar('permission-denied', 'No tenés acceso a esta tienda')
    }
    const url = URL.canParse(String(d.endpoint ?? '')) ? new URL(d.endpoint) : null
    if (url?.protocol !== 'https:' || !SERVICIOS.test(url.hostname) || url.href.length > 1000) {
      throw fallar('invalid-argument', 'Este navegador no puede recibir avisos')
    }
    const equipos = db.collection('tiendas').doc(tiendaId).collection('dispositivos')
    return { tiendaId, endpoint: url.href, equipos, ref: equipos.doc(idDe(url.href)) }
  }

  async function mandar(ref, dispositivo, mensaje) {
    const { publica, privada } = await pedirClaves()
    try {
      await webpush.sendNotification(
        { endpoint: dispositivo.endpoint, keys: dispositivo.claves },
        JSON.stringify(mensaje),
        {
          vapidDetails: { subject: contacto, publicKey: publica, privateKey: privada },
          TTL: UN_DIA,
          urgency: 'high',
          timeout: 5000,
        },
      )
      return true
    } catch (e) {
      if (DADO_DE_BAJA.includes(e.statusCode)) await ref.delete()
      else console.error('push', e.statusCode ?? '', String(e.message).slice(0, 200))
      return false
    }
  }

  const mensajeDe = (tiendaId, novedad) => ({
    tipo: novedad.tipo,
    ...textoDeNovedad(novedad),
    url: rutaDeNovedad(tiendaId, novedad),
    whatsapp: novedad.tipo === 'pedido' && novedad.telefono ? linkWhatsApp(novedad.telefono) : null,
    etiqueta: etiquetaDeNovedad(novedad),
    icono: `/api/app/${tiendaId}/icono-192.png`,
  })

  async function repartir(tiendaId, novedades) {
    const equipos = db.collection('tiendas').doc(tiendaId).collection('dispositivos')
    const guardados = (await equipos.get()).docs.map((d) => ({ ...d.data(), ref: d.ref }))
    if (!guardados.length) return 0

    const personas = [...new Set(guardados.map((d) => d.uid))]
    const accesos = await Promise.all(personas.map((uid) => esDelEquipo(uid, tiendaId)))
    const conAcceso = new Set(personas.filter((_, i) => accesos[i]))
    const envios = await Promise.all(
      guardados.map(async (d) => {
        if (!conAcceso.has(d.uid)) {
          await d.ref.delete()
          return 0
        }
        let mandados = 0
        for (const novedad of novedades) {
          if (d.ajustes?.[AJUSTE_DE[novedad.tipo]] && (await mandar(d.ref, d, mensajeDe(tiendaId, novedad)))) {
            mandados += 1
          }
        }
        return mandados
      }),
    )
    return envios.reduce((suma, n) => suma + n, 0)
  }

  const notificar = (tiendaId, novedades) =>
    repartir(tiendaId, novedades).catch((e) => {
      console.error('push', tiendaId, e)
      return 0
    })

  const operaciones = {
    async claveDeAvisos() {
      return { clave: (await pedirClaves()).publica }
    },

    async guardarDispositivo(d, quien) {
      const { equipos, ref, endpoint } = await preparar(d, quien)
      const { p256dh, auth } = d.claves ?? {}
      if (!CLAVE.test(p256dh ?? '') || !CLAVE.test(auth ?? '')) {
        throw fallar('invalid-argument', 'Este navegador no puede recibir avisos')
      }
      const previo = await ref.get()
      if (!previo.exists && (await equipos.get()).docs.length >= MAXIMO) {
        throw fallar(
          'resource-exhausted',
          `Ya hay ${MAXIMO} dispositivos con avisos. Apagalos en alguno para sumar otro.`,
        )
      }
      const ajustes = ajustesDe(d.ajustes)
      await ref.set({
        uid: quien.uid,
        endpoint,
        claves: { p256dh, auth },
        ajustes,
        nombre: String(d.nombre ?? '').slice(0, 60),
        actualizado: FieldValue.serverTimestamp(),
      })
      return { ajustes }
    },

    async quitarDispositivo(d, quien) {
      const { ref } = await preparar(d, quien)
      await ref.delete()
      return { ok: true }
    },

    async probarDispositivo(d, quien) {
      const { tiendaId, ref } = await preparar(d, quien)
      const snap = await ref.get()
      if (!snap.exists) throw fallar('failed-precondition', 'Este dispositivo no tiene los avisos prendidos')
      if (!(await mandar(ref, snap.data(), mensajeDe(tiendaId, { tipo: 'prueba' })))) {
        throw fallar(
          'failed-precondition',
          'No pudimos mandar el aviso. Apagalos, volvé a prenderlos y probá otra vez.',
        )
      }
      return { ok: true }
    },
  }

  return { notificar, operaciones }
}
