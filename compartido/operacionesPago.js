import { novedadDePago } from './novedades.js'
import { anotarPago, cobraOnline, cobrado, estadoOnline, itemsACobrar, saldo } from './pagos.js'

const PEDIDO = /^[A-Z0-9]{6}$/
const PAGO = /^\d{1,20}$/
const NONCE = /^[\w-]{16,64}$/
const VIGENCIA_LINK = 24 * 3600000
const MARGEN_LINK = 10 * 60000
const RENOVAR_ANTES = 30 * 24 * 3600000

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

  async function registrarPago(tienda, pagoId) {
    const pago = await usar(tienda, (token) => mercadopago.pago(token, pagoId))
    const [tiendaId, pedidoId] = pago?.referencia.split('_') ?? []
    if (tiendaId !== tienda.id || !PEDIDO.test(pedidoId ?? '') || pago.moneda !== 'ARS') return
    const ref = tiendaRef(tienda.id).collection('orders').doc(pedidoId)
    const novedad = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) return null
      const venta = snap.data()
      const payments = anotarPago(venta.payments, pago)
      const entro = cobrado({ payments }) - cobrado(venta)
      tx.update(ref, {
        payments,
        mercadopago: {
          ...venta.mercadopago,
          intentos: { ...venta.mercadopago?.intentos, [pago.id]: pago.estado },
        },
      })
      return entro > 0 ? novedadDePago(pedidoId, venta, entro) : null
    })
    if (novedad) await notificar(tienda.id, [novedad])
  }

  async function recibirAviso(tiendaId, pagoId) {
    if (!mercadopago || !PAGO.test(pagoId)) return
    const tienda = await leerTienda(tiendaId).catch((e) => {
      if (e.codigo) return null
      throw e
    })
    if (tienda?.mercadopago?.conectado) await registrarPago(tienda, pagoId)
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
        const link = venta.mercadopago?.link
        if (link?.monto === falta && link.desde === desde && link.vence - ahora() > MARGEN_LINK) {
          return { url: link.url }
        }
        const vence = ahora() + VIGENCIA_LINK
        let url
        try {
          url = await usar(tienda, (token) =>
            mercadopago.crearLink(token, {
              referencia: `${tienda.id}_${d.pedido}`,
              items: itemsACobrar(d.pedido, venta),
              comprador: { nombre: venta.buyer?.name ?? '', email: venta.userEmail ?? '' },
              vuelta: `${direccion}/${tienda.id}/pedido/${d.pedido}`,
              aviso: `${direccion}/api/mercadopago/${tienda.id}`,
              resumen: enResumen(tienda.nombre),
              vence,
            }),
          )
        } catch {
          throw fallar(
            'failed-precondition',
            'No pudimos abrir Mercado Pago. Probá de nuevo o coordiná el pago por WhatsApp.',
          )
        }
        await ref.update({ 'mercadopago.link': { url, monto: falta, vence, desde } })
        return { url }
      },

      async estadoDePago(d) {
        const tienda = await leerTienda(d.tiendaId)
        const { ref } = await leerPedido(tienda, d.pedido)
        if (PAGO.test(String(d.pago ?? '')) && mercadopago && tienda.mercadopago?.conectado) {
          await registrarPago(tienda, String(d.pago)).catch(() => {})
        }
        const venta = (await ref.get()).data()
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
