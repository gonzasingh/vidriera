import { novedadDePago } from './novedades.js'
import {
  anotarPago,
  cobraOnline,
  cobrado,
  estadoOnline,
  itemsACobrar,
  puedeCambiar,
  saldo,
  sigueAbierta,
} from './pagos.js'

const PEDIDO = /^[A-Z0-9]{6}$/
const ORDEN = /^ORD[A-Z0-9]{10,60}$/
const NONCE = /^[\w-]{16,64}$/
const VIGENCIA_LINK = 24 * 3600000
const MARGEN_LINK = 10 * 60000
const RENOVAR_ANTES = 30 * 24 * 3600000
const REVISAR_POR_VEZ = 50

const enResumen = (nombre) =>
  String(nombre ?? '')
    .normalize('NFD')
    .replace(/[^\w ]/g, '')
    .trim()
    .slice(0, 13)
    .toUpperCase()

export function crearOperacionesPago({
  db,
  FieldValue,
  fallar,
  cofre,
  mercadopago = null,
  direccion = '',
  ahora = Date.now,
  leerTienda,
  exigirEquipo,
  notificar = async () => {},
  anotar = () => {},
}) {
  const tiendaRef = (id) => db.collection('tiendas').doc(id)
  const secretoRef = (id) => db.doc(`tiendas/${id}/privado/mercadopago`)
  const configRef = (id) => db.doc(`tiendas/${id}/config/mercadopago`)
  const ordenRef = (id) => db.collection('ordenesMercadoPago').doc(id)
  const vuelta = `${direccion}/api/mercadopago`

  const exigirServicio = () => {
    if (!mercadopago) throw fallar('failed-precondition', 'Mercado Pago no está disponible en este servidor')
  }

  const guardarCredencial = (tiendaId, credencial) =>
    secretoRef(tiendaId).set({
      credencial: cofre.cerrar(JSON.stringify(credencial)),
      actualizado: FieldValue.serverTimestamp(),
    })

  async function tokenDe(tienda) {
    const guardada = (await secretoRef(tienda.id).get()).data()?.credencial
    if (!guardada) throw fallar('failed-precondition', 'Esta tienda no tiene conectado Mercado Pago')
    const credencial = JSON.parse(cofre.abrir(guardada))
    if (!credencial.renovacion || credencial.vence - ahora() > RENOVAR_ANTES) return credencial.token
    try {
      const nueva = await mercadopago.renovar(credencial.renovacion)
      await guardarCredencial(tienda.id, nueva)
      return nueva.token
    } catch (e) {
      anotar(tienda.id, e)
      return credencial.token
    }
  }

  async function usar(tienda, accion) {
    const token = await tokenDe(tienda)
    try {
      return await accion(token)
    } catch (e) {
      anotar(tienda.id, e)
      if (e.estado === 401) await tiendaRef(tienda.id).update({ 'mercadopago.falla': true })
      throw e
    }
  }

  async function leerPedido(tienda, id) {
    if (!PEDIDO.test(String(id ?? ''))) throw fallar('invalid-argument', 'Revisá el número de pedido')
    const ref = tiendaRef(tienda.id).collection('orders').doc(id)
    const snap = await ref.get()
    if (!snap.exists) throw fallar('not-found', 'No encontramos ese pedido')
    return { ref, venta: snap.data() }
  }

  async function registrarOrden(tienda, ordenId) {
    const orden = await usar(tienda, (token) => mercadopago.orden(token, ordenId))
    const [tiendaId, pedidoId] = orden?.referencia.split('_') ?? []
    if (tiendaId !== tienda.id || !PEDIDO.test(pedidoId ?? '') || orden.moneda !== 'ARS') {
      return ordenRef(ordenId).update({ abierta: false })
    }
    const ref = tiendaRef(tienda.id).collection('orders').doc(pedidoId)
    const novedad = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) return null
      const venta = snap.data()
      const payments = anotarPago(venta.payments, orden)
      const entro = cobrado({ payments }) - cobrado(venta)
      tx.update(ref, {
        payments,
        mercadopago: {
          ...venta.mercadopago,
          ordenes: { ...venta.mercadopago?.ordenes, [orden.id]: orden.estado },
        },
      })
      return entro > 0 ? novedadDePago(pedidoId, venta, entro) : null
    })
    if (!sigueAbierta(orden.estado)) await ordenRef(ordenId).update({ abierta: false })
    if (novedad) await notificar(tienda.id, [novedad])
  }

  async function revisarOrden(ordenId, { tiendaId }) {
    const tienda = await leerTienda(tiendaId).catch((e) => {
      if (e.codigo) return null
      throw e
    })
    if (tienda?.mercadopago?.conectado) await registrarOrden(tienda, ordenId)
    else await ordenRef(ordenId).update({ abierta: false })
  }

  async function recibirAviso(id) {
    const ordenId = id.toUpperCase()
    if (!mercadopago || !ORDEN.test(ordenId)) return
    const snap = await ordenRef(ordenId).get()
    if (snap.exists) await revisarOrden(ordenId, snap.data())
  }

  async function revisarAbiertas() {
    if (!mercadopago) return
    const abiertas = await db.collection('ordenesMercadoPago').where('abierta', '==', true).limit(REVISAR_POR_VEZ).get()
    for (const doc of abiertas.docs) {
      await revisarOrden(doc.id, doc.data()).catch((e) => anotar(doc.data().tiendaId, e))
    }
  }

  async function renovarConexiones() {
    if (!mercadopago) return
    const conectadas = await db.collection('tiendas').where('mercadopago.conectado', '==', true).get()
    for (const doc of conectadas.docs) {
      await tokenDe({ id: doc.id }).catch((e) => anotar(doc.id, e))
    }
  }

  return {
    recibirAviso,
    renovarConexiones,
    revisarAbiertas,

    operaciones: {
      async enlaceMercadoPago(d, quien) {
        const tienda = await exigirEquipo(d, quien)
        if (!mercadopago?.conPermiso) return { url: null }
        if (!NONCE.test(String(d.nonce ?? ''))) throw fallar('invalid-argument', 'Volvé a cargar la página')
        return { url: mercadopago.enlace({ estado: `${tienda.id}.${d.nonce}`, vuelta }) }
      },

      async conectarMercadoPago(d, quien) {
        const tienda = await exigirEquipo(d, quien)
        exigirServicio()
        const codigo = String(d.codigo ?? '').trim()
        const token = String(d.token ?? '').trim()
        if (!codigo && !/^(APP_USR|TEST)-[\w-]{30,300}$/.test(token)) {
          throw fallar(
            'invalid-argument',
            'Ese Access Token no parece completo. Empieza con APP_USR y es distinto de la Public Key.',
          )
        }
        let credencial
        let cuenta
        try {
          credencial = codigo ? await mercadopago.canjear({ codigo, vuelta }) : { token }
          cuenta = await mercadopago.cuenta(credencial.token)
        } catch (e) {
          anotar(tienda.id, e)
          throw fallar(
            'failed-precondition',
            codigo && e.estado === 400 ? 'El permiso venció. Volvé a tocar Conectar con Mercado Pago.' : e.message,
          )
        }
        await guardarCredencial(tienda.id, credencial)
        await configRef(tienda.id).set({ cuenta: cuenta.nombre, prueba: cuenta.prueba, conPermiso: Boolean(codigo) })
        await tiendaRef(tienda.id).update({
          mercadopago: { conectado: true, activo: true, falla: false, desde: ahora() },
          actualizado: FieldValue.serverTimestamp(),
        })
        return { cuenta: cuenta.nombre, prueba: cuenta.prueba }
      },

      async guardarCobros(d, quien) {
        const tienda = await exigirEquipo(d, quien)
        if (!tienda.mercadopago?.conectado) throw fallar('failed-precondition', 'Primero conectá tu cuenta')
        await tiendaRef(tienda.id).update({
          'mercadopago.activo': Boolean(d.activo),
          actualizado: FieldValue.serverTimestamp(),
        })
        return { activo: Boolean(d.activo) }
      },

      async desconectarMercadoPago(d, quien) {
        const tienda = await exigirEquipo(d, quien)
        await secretoRef(tienda.id).delete()
        await configRef(tienda.id).delete()
        await tiendaRef(tienda.id).update({
          mercadopago: { conectado: false, activo: false },
          actualizado: FieldValue.serverTimestamp(),
        })
        return { ok: true }
      },

      async pagarPedido(d) {
        const tienda = await leerTienda(d.tiendaId)
        exigirServicio()
        if (tienda.activo === false || !cobraOnline(tienda)) {
          throw fallar('failed-precondition', 'La tienda no está cobrando online. Coordiná el pago por WhatsApp.')
        }
        const { ref, venta } = await leerPedido(tienda, d.pedido)
        if (venta.status === 'cancelada') throw fallar('failed-precondition', 'Este pedido se canceló')
        const falta = saldo(venta)
        if (falta <= 0) throw fallar('failed-precondition', 'Este pedido ya está pagado')

        const { desde } = tienda.mercadopago
        const { link, ordenes = {} } = venta.mercadopago ?? {}
        const vigente = link && ordenes[link.orden] === 'created' && link.vence - ahora() > MARGEN_LINK
        if (vigente && link.monto === falta && link.desde === desde) {
          return { url: link.url }
        }
        const vence = ahora() + VIGENCIA_LINK
        let orden
        try {
          orden = await usar(tienda, (token) =>
            mercadopago.crearLink(token, {
              referencia: `${tienda.id}_${d.pedido}`,
              items: itemsACobrar(d.pedido, venta),
              comprador: { nombre: venta.buyer?.name ?? '', email: venta.buyer?.email || venta.userEmail || '' },
              vuelta: `${direccion}/${tienda.id}/pedido/${d.pedido}`,
              resumen: enResumen(tienda.nombre),
            }),
          )
        } catch {
          throw fallar(
            'failed-precondition',
            'No pudimos abrir Mercado Pago. Probá de nuevo o coordiná el pago por WhatsApp.',
          )
        }
        await ordenRef(orden.id).set({
          tiendaId: tienda.id,
          pedido: d.pedido,
          abierta: true,
          creada: FieldValue.serverTimestamp(),
        })
        await ref.update({
          'mercadopago.link': { orden: orden.id, url: orden.url, monto: falta, vence, desde },
          [`mercadopago.ordenes.${orden.id}`]: 'created',
        })
        return { url: orden.url }
      },

      async estadoDePago(d) {
        const tienda = await leerTienda(d.tiendaId)
        const { ref, venta: antes } = await leerPedido(tienda, d.pedido)
        const porRevisar = Object.entries(antes.mercadopago?.ordenes ?? {}).filter(([, estado]) => puedeCambiar(estado))
        if (mercadopago && tienda.mercadopago?.conectado) {
          for (const [ordenId] of porRevisar) await registrarOrden(tienda, ordenId).catch(() => {})
        }
        const venta = porRevisar.length > 0 ? (await ref.get()).data() : antes
        const falta = Math.max(0, saldo(venta))
        const estado = falta === 0 ? 'aprobado' : estadoOnline(venta)
        return {
          estado: !estado || (estado === 'aprobado' && falta > 0) ? 'pendiente' : estado,
          cancelado: venta.status === 'cancelada',
          total: venta.total,
          falta,
        }
      },
    },
  }
}
