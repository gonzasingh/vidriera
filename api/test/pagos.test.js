import assert from 'node:assert/strict'
import test from 'node:test'
import { calcularCaja } from '../../web/src/utiles/ventas.js'
import { cobraOnline, estadoOnline, saldo } from '../../compartido/pagos.js'
import { crearMercadoPago } from '../mercadopago.js'
import { DUENIO, OTRO, preparar } from './base.js'

const falla = (codigo) => (e) => e.codigo === codigo
const COMPRADOR = {
  name: 'Lucía Vera',
  phone: '3834 55-1234',
  address: 'Rivadavia 120',
  city: 'Catamarca',
  email: 'lucia@correo.com',
}
const TOKEN = 'APP_USR-1234567890123456-123012-aaaabbbbccccddddeeeeffff00001111-99887766'
const DIA = 24 * 3600000
const NONCE = '0d5020ed-1af6-469c-ae06-c3bec19954bb'

const simulado = ({ vence } = {}) => {
  const links = []
  const ordenes = {}
  const renovados = []
  return {
    links,
    ordenes,
    renovados,
    conPermiso: true,
    enlace: ({ estado, vuelta }) => `https://auth.test/?state=${estado}&redirect_uri=${vuelta}`,
    canjear: async ({ codigo }) => {
      if (codigo !== 'bueno') throw Object.assign(new Error('Mercado Pago rechazó el pedido'), { estado: 400 })
      return { token: TOKEN, renovacion: 'TG-1', vence }
    },
    renovar: async (renovacion) => {
      renovados.push(renovacion)
      return { token: `${TOKEN}-nuevo`, renovacion: 'TG-2', vence: vence + 180 * DIA }
    },
    cuenta: async (token) => {
      if (!token.startsWith(TOKEN))
        throw Object.assign(new Error('Mercado Pago no aceptó esa credencial'), { estado: 401 })
      return { nombre: 'NORTE', prueba: false }
    },
    crearLink: async (token, datos) => {
      links.push({ token, ...datos })
      const id = `ORD0000000000${links.length}`
      ordenes[id] = {
        id,
        estado: 'created',
        referencia: datos.referencia,
        moneda: 'ARS',
        monto: datos.items.reduce((suma, item) => suma + item.monto, 0),
        devuelto: 0,
        cuando: 1_800_000_000_000,
      }
      return { id, url: `https://mp.test/${links.length}` }
    },
    orden: async (_, id) => ordenes[id] ?? null,
  }
}

const armar = async (opciones = {}) => {
  const mercadopago = simulado(opciones)
  const armado = preparar({ mercadopago, ...opciones })
  await armado.operaciones.conectarMercadoPago({ tiendaId: 'norte', token: TOKEN }, DUENIO)
  return { mercadopago, ...armado }
}

const comprar = (operaciones, resto = {}) =>
  operaciones.crearPedido({
    tiendaId: 'norte',
    comprador: COMPRADOR,
    items: [{ id: '2', quantity: 11 }],
    pago: 'mercadopago',
    ...resto,
  })

const ORDEN = 'ORD00000000001'

const comprarYPagar = async (operaciones) => {
  const pedido = await comprar(operaciones)
  await operaciones.pagarPedido({ tiendaId: 'norte', pedido: pedido.id })
  return pedido
}

test('conectar guarda la credencial cifrada y solo la maneja el equipo de la tienda', async () => {
  const { operaciones, leer, cofre, db } = preparar({ mercadopago: simulado() })
  const datos = { tiendaId: 'norte', token: TOKEN }
  await assert.rejects(operaciones.conectarMercadoPago(datos, OTRO), falla('permission-denied'))
  await assert.rejects(operaciones.conectarMercadoPago(datos), falla('permission-denied'))
  await assert.rejects(
    operaciones.conectarMercadoPago({ ...datos, token: 'TEST-corto' }, DUENIO),
    falla('invalid-argument'),
  )
  await operaciones.conectarMercadoPago(datos, DUENIO)
  const tienda = await leer('tiendas/norte')
  assert.equal(cobraOnline(tienda), true)
  assert.deepEqual(await leer('tiendas/norte/config/mercadopago'), {
    cuenta: 'NORTE',
    prueba: false,
    conPermiso: false,
  })
  assert.equal(JSON.parse(cofre.abrir((await leer('tiendas/norte/privado/mercadopago')).credencial)).token, TOKEN)
  assert.ok(!JSON.stringify(db.volcar()).includes(TOKEN))

  await operaciones.guardarCobros({ tiendaId: 'norte', activo: false }, DUENIO)
  assert.equal(cobraOnline(await leer('tiendas/norte')), false)
  await operaciones.desconectarMercadoPago({ tiendaId: 'norte' }, DUENIO)
  assert.equal(await leer('tiendas/norte/privado/mercadopago'), undefined)
  await assert.rejects(
    operaciones.guardarCobros({ tiendaId: 'norte', activo: true }, DUENIO),
    falla('failed-precondition'),
  )
})

test('conectar con permiso usa el código y renueva antes de que venza', async () => {
  let reloj = Date.now()
  const mercadopago = simulado({ vence: reloj + 180 * DIA })
  const { operaciones, pagos, leer, cofre } = preparar({ mercadopago, ahora: () => reloj })
  const { url } = await operaciones.enlaceMercadoPago({ tiendaId: 'norte', nonce: NONCE }, DUENIO)
  assert.equal(url, `https://auth.test/?state=norte.${NONCE}&redirect_uri=https://vidriera.test/api/mercadopago`)
  await assert.rejects(operaciones.conectarMercadoPago({ tiendaId: 'norte', codigo: 'viejo' }, DUENIO), (e) =>
    /permiso venció/.test(e.message),
  )
  await operaciones.conectarMercadoPago({ tiendaId: 'norte', codigo: 'bueno' }, DUENIO)

  await pagos.renovarConexiones()
  assert.deepEqual(mercadopago.renovados, [])
  reloj += 151 * DIA
  await pagos.renovarConexiones()
  await pagos.renovarConexiones()
  assert.deepEqual(mercadopago.renovados, ['TG-1'])
  const guardada = JSON.parse(cofre.abrir((await leer('tiendas/norte/privado/mercadopago')).credencial))
  assert.equal(guardada.token, `${TOKEN}-nuevo`)
})

test('el link de pago cobra el total del pedido y se reutiliza mientras no cambie', async () => {
  const { operaciones, mercadopago, db } = await armar()
  const pedido = await comprar(operaciones)
  assert.equal(pedido.online, true)
  const pagar = () => operaciones.pagarPedido({ tiendaId: 'norte', pedido: pedido.id })
  assert.deepEqual(await pagar(), { url: 'https://mp.test/1' })
  assert.deepEqual(await pagar(), { url: 'https://mp.test/1' })
  const [link] = mercadopago.links
  assert.equal(link.token, TOKEN)
  assert.equal(link.referencia, `norte_${pedido.id}`)
  assert.deepEqual(link.items, [{ titulo: '11 × Remera básica', monto: 102000 }])
  assert.equal(link.vuelta, `https://vidriera.test/norte/pedido/${pedido.id}`)
  assert.deepEqual(link.comprador, { nombre: 'Lucía Vera', email: 'lucia@correo.com' })

  const ref = db.doc(`tiendas/norte/orders/${pedido.id}`)
  await ref.update({ total: 107000, shipping: { nombre: 'Andreani a domicilio', precio: 5000 } })
  await pagar()
  assert.deepEqual(mercadopago.links[1].items.at(-1), { titulo: 'Envío: Andreani a domicilio', monto: 5000 })
  await ref.update({ payments: [{ amount: 7000, method: 'efectivo' }] })
  await pagar()
  assert.deepEqual(mercadopago.links[2].items, [{ titulo: `Pedido ${pedido.id}`, monto: 100000 }])

  await ref.update({ status: 'cancelada' })
  await assert.rejects(pagar(), falla('failed-precondition'))
  await assert.rejects(operaciones.pagarPedido({ tiendaId: 'norte', pedido: 'ZZZZZZ' }), falla('not-found'))
  await assert.rejects(operaciones.pagarPedido({ tiendaId: 'sur', pedido: pedido.id }), falla('failed-precondition'))
})

test('el aviso de Mercado Pago registra el cobro una sola vez y avisa al vendedor', async () => {
  const avisos = []
  const webpush = {
    generateVAPIDKeys: () => ({ publicKey: 'a', privateKey: 'b' }),
    sendNotification: async (_, texto) => avisos.push(JSON.parse(texto)),
  }
  const { operaciones, pagos, mercadopago, leer } = await armar({ webpush })
  await operaciones.guardarDispositivo(
    {
      tiendaId: 'norte',
      endpoint: 'https://fcm.googleapis.com/x',
      claves: { p256dh: 'a'.repeat(40), auth: 'b'.repeat(20) },
    },
    DUENIO,
  )
  const pedido = await comprar(operaciones)
  const orden = () => leer(`tiendas/norte/orders/${pedido.id}`)
  const avisar = (estado, id = ORDEN) => {
    if (estado) mercadopago.ordenes[id].estado = estado
    return pagos.recibirAviso(id)
  }
  assert.equal(estadoOnline(await orden()), 'pendiente')
  const pagar = () => operaciones.pagarPedido({ tiendaId: 'norte', pedido: pedido.id })
  await pagar()
  await avisar('created')
  assert.equal(estadoOnline(await orden()), 'pendiente')
  await avisar('failed')
  assert.equal(estadoOnline(await orden()), 'rechazado')

  assert.deepEqual(await pagar(), { url: 'https://mp.test/2' })
  const OTRA = 'ORD00000000002'
  assert.equal(estadoOnline(await orden()), 'pendiente')
  await avisar('action_required', OTRA)
  assert.equal(estadoOnline(await orden()), 'en-proceso')
  assert.equal(saldo(await orden()), pedido.total)

  mercadopago.ordenes[OTRA].estado = 'processed'
  await Promise.all([avisar(null, OTRA), avisar(null, OTRA.toLowerCase())])
  const pagada = await orden()
  assert.equal(pagada.status, 'generada')
  assert.equal(estadoOnline(pagada), 'aprobado')
  assert.deepEqual(pagada.payments, [
    { amount: 102000, method: 'mercadopago', at: 1_800_000_000_000, by: 'Mercado Pago', mp: OTRA },
  ])
  assert.equal((await leer(`ordenesMercadoPago/${OTRA}`)).abierta, false)
  const caja = { ventas: [pagada], movimientos: [], inicial: {} }
  assert.deepEqual(calcularCaja(caja).saldos, { efectivo: 0, cuenta: 102000 })
  const cobros = avisos.filter((a) => a.tipo === 'pago')
  assert.equal(cobros.length, 1)
  assert.equal(cobros[0].titulo, 'Lucía Vera pagó con Mercado Pago')
  assert.equal(cobros[0].url, `/norte/panel/ventas?pedido=${pedido.id}`)

  mercadopago.ordenes[OTRA].devuelto = 2000
  await avisar(null, OTRA)
  assert.equal(saldo(await orden()), 2000)
  await avisar('refunded', OTRA)
  assert.deepEqual((await orden()).payments, [])
  assert.equal(estadoOnline(await orden()), 'devuelto')
})

test('no registra órdenes desconocidas, de otra tienda ni de otra moneda', async () => {
  const { operaciones, pagos, mercadopago, leer } = await armar()
  const pedido = await comprarYPagar(operaciones)
  const orden = mercadopago.ordenes[ORDEN]
  orden.estado = 'processed'
  await pagos.recibirAviso('ORD99999999999')
  await pagos.recibirAviso('../x')
  orden.moneda = 'USD'
  await pagos.recibirAviso(ORDEN)
  Object.assign(orden, { moneda: 'ARS', referencia: `sur_${pedido.id}` })
  await pagos.recibirAviso(ORDEN)
  assert.equal((await leer(`tiendas/norte/orders/${pedido.id}`)).payments, undefined)
})

test('al volver, el pedido se comprueba en Mercado Pago y no muestra datos del comprador', async () => {
  const { operaciones, mercadopago } = await armar()
  const pedido = await comprarYPagar(operaciones)
  const ver = () => operaciones.estadoDePago({ tiendaId: 'norte', pedido: pedido.id })
  assert.deepEqual(await ver(), { estado: 'pendiente', cancelado: false, total: 102000, falta: 102000 })
  mercadopago.ordenes[ORDEN].estado = 'failed'
  assert.equal((await ver()).estado, 'rechazado')
  mercadopago.ordenes[ORDEN].estado = 'processed'
  assert.deepEqual(await ver(), { estado: 'aprobado', cancelado: false, total: 102000, falta: 0 })
  await assert.rejects(operaciones.pagarPedido({ tiendaId: 'norte', pedido: pedido.id }), (e) =>
    /ya está pagado/.test(e.message),
  )
})

test('si el aviso no llega, la tarea de cada hora encuentra el pago y deja de mirar las cerradas', async () => {
  const { operaciones, pagos, mercadopago, leer } = await armar()
  const pagado = await comprarYPagar(operaciones)
  const vencido = await comprarYPagar(operaciones)
  mercadopago.ordenes[ORDEN].estado = 'processed'
  mercadopago.ordenes.ORD00000000002.estado = 'expired'
  await pagos.revisarAbiertas()
  assert.equal(saldo(await leer(`tiendas/norte/orders/${pagado.id}`)), 0)
  assert.equal(estadoOnline(await leer(`tiendas/norte/orders/${vencido.id}`)), 'pendiente')
  let consultas = 0
  mercadopago.orden = async () => {
    consultas += 1
    return null
  }
  await pagos.revisarAbiertas()
  assert.equal(consultas, 0)
})

test('pagar online pide un email; coordinar por WhatsApp no', async () => {
  const { operaciones, leer } = await armar()
  const sinEmail = { comprador: { ...COMPRADOR, email: '' } }
  await assert.rejects(comprar(operaciones, sinEmail), falla('invalid-argument'))
  const pedido = await comprar(operaciones, { ...sinEmail, pago: undefined })
  assert.equal(pedido.online, false)
  assert.equal('email' in (await leer(`tiendas/norte/orders/${pedido.id}`)).buyer, false)
})

test('si Mercado Pago da de baja la conexión, la tienda vuelve a coordinar por WhatsApp', async () => {
  const { operaciones, mercadopago, leer } = await armar()
  const pedido = await comprar(operaciones)
  mercadopago.crearLink = async () => {
    throw Object.assign(new Error('no'), { estado: 401 })
  }
  await assert.rejects(operaciones.pagarPedido({ tiendaId: 'norte', pedido: pedido.id }), (e) =>
    /WhatsApp/.test(e.message),
  )
  assert.equal(cobraOnline(await leer('tiendas/norte')), false)
  assert.equal((await comprar(operaciones)).online, false)
})

test('habla con la API de Mercado Pago', async () => {
  const llamadas = []
  const responder = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status })
  const pedir = async (url, opciones) => {
    llamadas.push({ url, ...opciones, cuerpo: opciones.body && JSON.parse(opciones.body) })
    if (url.endsWith('/oauth/token')) return responder({ access_token: 'A', refresh_token: 'R', expires_in: 100 })
    if (url.endsWith('/users/me')) return responder({ id: 1, nickname: 'NORTE', site_id: 'MLA', tags: ['test_user'] })
    if (url.endsWith('/v1/orders')) return responder({ id: 'ORD1', checkout_url: 'https://mp/p' }, 201)
    if (url.endsWith('/v1/orders/ORD9')) return responder({ errors: [{ code: 'order_not_found' }] }, 404)
    return responder({
      id: 'ORD8',
      status: 'processed',
      status_detail: 'partially_refunded',
      external_reference: 'norte_ABC234',
      currency: 'ARS',
      total_amount: '1500.50',
      last_updated_date: '2026-12-31T01:40:00.045317772Z',
      transactions: {
        payments: [{ id: 'PAY1', amount: '1500.50', status: 'processed' }],
        refunds: [
          { id: 'REF1', amount: '500.00', status: 'processed' },
          { id: 'REF2', amount: '100.00', status: 'failed' },
        ],
      },
    })
  }
  const mp = crearMercadoPago({ clientId: '1', clientSecret: 's', pedir, ahora: () => 0 })
  const vuelta = 'https://vidriera.test/api/mercadopago'
  const enlace = new URL(mp.enlace({ estado: 'norte.x', vuelta }))
  assert.equal(enlace.origin, 'https://auth.mercadopago.com')
  assert.equal(enlace.searchParams.get('redirect_uri'), vuelta)
  assert.deepEqual(await mp.canjear({ codigo: 'c', vuelta }), { token: 'A', renovacion: 'R', vence: 100000 })
  assert.deepEqual(llamadas[0].cuerpo, {
    client_id: '1',
    client_secret: 's',
    grant_type: 'authorization_code',
    code: 'c',
    redirect_uri: vuelta,
  })
  assert.deepEqual(await mp.cuenta(TOKEN), { nombre: 'NORTE', prueba: true })

  const datos = {
    referencia: 'norte_ABC234',
    items: [
      { titulo: '2 × Remera', monto: 24000 },
      { titulo: 'Envío: Andreani', monto: 5300.5 },
    ],
    comprador: { nombre: 'Lucía Vera Paz', email: 'lucia@correo.com' },
    vuelta: 'https://vidriera.test/norte/pedido/ABC234',
    resumen: 'NORTE',
  }
  assert.deepEqual(await mp.crearLink(TOKEN, datos), { id: 'ORD1', url: 'https://mp/p' })
  const { cuerpo, headers } = llamadas.at(-1)
  assert.equal(headers.Authorization, `Bearer ${TOKEN}`)
  assert.match(headers['X-Idempotency-Key'], /^[\w-]{36}$/)
  assert.deepEqual(cuerpo, {
    type: 'online',
    processing_mode: 'manual',
    external_reference: 'norte_ABC234',
    total_amount: '29300.50',
    expiration_time: 'P1D',
    payer: { email: 'lucia@correo.com', first_name: 'Lucía', last_name: 'Vera Paz' },
    items: [
      { title: '2 × Remera', quantity: 1, unit_price: '24000.00' },
      { title: 'Envío: Andreani', quantity: 1, unit_price: '5300.50' },
    ],
    config: {
      statement_descriptor: 'NORTE',
      online: {
        success_url: datos.vuelta,
        pending_url: datos.vuelta,
        failure_url: datos.vuelta,
        auto_return: 'approved',
      },
    },
  })
  await mp.crearLink(TOKEN, { ...datos, vuelta: 'http://localhost:5173/x' })
  assert.equal(llamadas.at(-1).cuerpo.config.online, undefined)

  assert.equal(await mp.orden(TOKEN, 'ORD9'), null)
  assert.deepEqual(await mp.orden(TOKEN, 'ORD8'), {
    id: 'ORD8',
    estado: 'processed',
    referencia: 'norte_ABC234',
    moneda: 'ARS',
    monto: 1500.5,
    devuelto: 500,
    cuando: Date.parse('2026-12-31T01:40:00.045Z'),
  })
})
