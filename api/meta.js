import { createHmac, timingSafeEqual } from 'node:crypto'

const VERSION = process.env.META_GRAPH_VERSION || 'v24.0'
const BASE = `https://graph.facebook.com/${VERSION}`

const FOTO = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/

export const firmaValida = (cuerpo, firma, secreto) => {
  if (!secreto || typeof firma !== 'string') return false
  const esperada = Buffer.from(`sha256=${createHmac('sha256', secreto).update(cuerpo).digest('hex')}`)
  const recibida = Buffer.from(firma)
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida)
}

export function crearMeta({ db, FieldValue, cofre, pedir = fetch, appSecret = '' }) {
  const llamar = async (ruta, token, opciones = {}) => {
    const respuesta = await pedir(`${BASE}/${ruta}`, {
      ...opciones,
      headers: { Authorization: `Bearer ${token}`, ...opciones.headers },
    })
    const json = await respuesta.json().catch(() => ({}))
    if (!respuesta.ok) {
      const e = json.error ?? {}
      const detalle = e.error_data?.details ?? e.message ?? `error ${respuesta.status}`
      throw Object.assign(new Error(`Meta respondió${e.code ? ` (#${e.code})` : ''}: ${detalle}`), { codigo: e.code })
    }
    return json
  }

  const tokenDe = async (tienda) => {
    const snap = await db.doc(`tiendas/${tienda.id}/privado/meta`).get()
    if (!snap.exists) throw new Error('Falta conectar el número con la API de Meta')
    return cofre.abrir(snap.data().token)
  }

  const subirFoto = async (numero, token, foto) => {
    const [, mime, datos] = FOTO.exec(foto)
    const formulario = new FormData()
    formulario.append('messaging_product', 'whatsapp')
    formulario.append('file', new Blob([Buffer.from(datos, 'base64')], { type: mime }), `foto.${mime.split('/')[1]}`)
    return (await llamar(`${numero}/media`, token, { method: 'POST', body: formulario })).id
  }

  const mensajeDe = async (numero, token, { texto, foto }) => {
    const subible = FOTO.exec(foto ?? '')?.[1]
    if (subible === 'image/jpeg' || subible === 'image/png') {
      return { type: 'image', image: { id: await subirFoto(numero, token, foto), caption: texto } }
    }
    if (/^https:\/\//.test(foto ?? '')) return { type: 'image', image: { link: foto, caption: texto } }
    return { type: 'text', text: { body: texto, preview_url: true } }
  }

  async function enviar(tienda, telefono, mensajes) {
    const token = await tokenDe(tienda)
    const numero = tienda.whatsapp.phoneNumberId
    let destino = telefono
    for (const mensaje of mensajes) {
      const mandar = async (a) =>
        llamar(`${numero}/messages`, token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', to: a, ...(await mensajeDe(numero, token, mensaje)) }),
        })
      try {
        await mandar(destino)
      } catch (e) {
        const sinNueve = /^549\d{10}$/.test(destino) && `54${destino.slice(3)}`
        if (e.codigo !== 131030 || !sinNueve) throw e
        destino = sinNueve
        await mandar(destino)
      }
    }
  }

  const tiendaRef = (tienda) => db.collection('tiendas').doc(tienda.id)

  const anotarFalla = (tienda, e) =>
    tiendaRef(tienda)
      .update({
        'whatsapp.falla': {
          mensaje: String(e.message).slice(0, 300),
          codigo: e.codigo ?? null,
          en: FieldValue.serverTimestamp(),
        },
      })
      .catch(() => {})

  const limpiarFalla = async (tienda) => {
    if (!tienda.whatsapp?.falla) return
    tienda.whatsapp.falla = null
    await tiendaRef(tienda)
      .update({ 'whatsapp.falla': null })
      .catch(() => {})
  }

  async function vencimiento(token) {
    if (!appSecret) return null
    try {
      const { id } = await llamar('app', token)
      const { data } = await llamar(`debug_token?input_token=${encodeURIComponent(token)}`, `${id}|${appSecret}`)
      const vence = Number(data?.expires_at)
      return Number.isFinite(vence) ? vence * 1000 : null
    } catch {
      return null
    }
  }

  async function comprobar(phoneNumberId, token) {
    const { display_phone_number: numero } = await llamar(`${phoneNumberId}?fields=display_phone_number`, token)
    return numero ?? ''
  }

  async function suscribir(wabaId, phoneNumberId, token) {
    await llamar(`${wabaId}/subscribed_apps`, token, { method: 'POST' })
    const r = await llamar(`${phoneNumberId}?fields=webhook_configuration`, token).catch(() => null)
    const destino = r?.webhook_configuration ?? {}
    return destino.phone_number ?? destino.whatsapp_business_account ?? destino.application ?? ''
  }

  async function bajarArchivo(tienda, id) {
    const token = await tokenDe(tienda)
    const { url, mime_type: mime } = await llamar(id, token)
    const respuesta = await pedir(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!respuesta.ok) throw new Error('No se pudo bajar el archivo')
    return { mime: mime.split(';')[0], datos: Buffer.from(await respuesta.arrayBuffer()).toString('base64') }
  }

  async function recibir(cuerpo, agente) {
    let resultado = null
    const cambios = (cuerpo.entry ?? []).flatMap((e) => e.changes ?? []).map((c) => c.value ?? {})
    for (const { metadata, contacts = [], messages = [] } of cambios) {
      if (messages.length === 0) continue
      const snap = await db
        .collection('tiendas')
        .where('whatsapp.phoneNumberId', '==', metadata?.phone_number_id ?? '')
        .limit(1)
        .get()
      if (snap.empty) {
        resultado = `Llegó un mensaje al número ${metadata?.phone_number_id ?? ''}, pero ninguna tienda lo tiene conectado`
        continue
      }
      const tienda = { id: snap.docs[0].id, ...snap.docs[0].data() }
      for (const m of messages) {
        const visto = db.collection('tiendas').doc(tienda.id).collection('recibidos').doc(m.id.replaceAll('/', '_'))
        const nuevo = await visto.create({ creado: FieldValue.serverTimestamp() }).then(
          () => true,
          () => false,
        )
        if (!nuevo) continue
        const archivo = m.image?.id ?? m.audio?.id
        const adjunto = archivo ? await bajarArchivo(tienda, archivo).catch(() => null) : null
        const { mensajes, silencio } = await agente.atender({
          tiendaId: tienda.id,
          telefono: m.from,
          nombre: contacts.find((c) => c.wa_id === m.from)?.profile?.name ?? '',
          texto: m.text?.body ?? m.image?.caption ?? (adjunto ? '' : '[archivo]'),
          adjunto,
        })
        if (mensajes.length > 0) {
          try {
            await enviar(tienda, m.from, mensajes)
          } catch (e) {
            await anotarFalla(tienda, e)
            throw e
          }
          await limpiarFalla(tienda)
        }
        resultado =
          mensajes.length > 0
            ? `Respondió en ${tienda.id}`
            : silencio
              ? `El agente de ${tienda.id} está apagado o esa charla la atiende una persona`
              : `El agente de ${tienda.id} no armó respuesta`
      }
      await despachar(tienda)
    }
    return resultado
  }

  async function despachar(tienda) {
    const salida = await db
      .collection('tiendas')
      .doc(tienda.id)
      .collection('salida')
      .where('estado', '==', 'pendiente')
      .limit(20)
      .get()
    for (const doc of salida.docs) {
      try {
        await enviar(tienda, doc.data().telefono, [doc.data()])
        await doc.ref.update({ estado: 'enviado' })
      } catch (e) {
        await doc.ref.update({ estado: 'fallido', error: e.message.slice(0, 300) })
        await anotarFalla(tienda, e)
      }
    }
  }

  return { enviar, comprobar, suscribir, vencimiento, recibir, despachar }
}
