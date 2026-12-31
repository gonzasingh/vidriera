import assert from 'node:assert/strict'
import test from 'node:test'
import { calcularCaja } from '../../web/src/utiles/ventas.js'
import { cobraOnline, estadoOnline, saldo } from '../../compartido/pagos.js'
import { crearMercadoPago } from '../mercadopago.js'
import { DUENIO, OTRO, preparar } from './base.js'

const falla = (codigo) => (e) => e.codigo === codigo
const COMPRADOR = { name: 'Lucía Vera', phone: '3834 55-1234', address: 'Rivadavia 120', city: 'Catamarca' }
const TOKEN = 'APP_USR-1234567890123456-123012-aaaabbbbccccddddeeeeffff00001111-99887766'
const DIA = 24 * 3600000
const NONCE = '0d5020ed-1af6-469c-ae06-c3bec19954bb'

const simulado = ({ vence } = {}) => {
  const links = []
  const pagos = {}
  const renovados = []
  return {
    links,
    pagos,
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
      return `https://mp.test/${links.length}`
    },
    pago: async (_, id) => pagos[id] ?? null,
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

const pagoDe = (pedido, resto = {}) => ({
  id: '555',
  estado: 'approved',
  referencia: `norte_${pedido.id}`,
  moneda: 'ARS',
  monto: pedido.total,
  devuelto: 0,
  cuando: 1_800_000_000_000,
  ...resto,
})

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
  assert.equal(link.aviso, 'https://vidriera.test/api/mercadopago/norte')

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
  assert.equal(estadoOnline(await orden()), 'pendiente')

  mercadopago.pagos[554] = pagoDe(pedido, { id: '554', estado: 'rejected' })
  await pagos.recibirAviso('norte', '554')
  assert.equal(estadoOnline(await orden()), 'rechazado')
  mercadopago.pagos[555] = pagoDe(pedido, { estado: 'pending' })
  await pagos.recibirAviso('norte', '555')
  assert.equal(estadoOnline(await orden()), 'en-proceso')
  assert.equal(saldo(await orden()), pedido.total)

  mercadopago.pagos[555].estado = 'approved'
  await Promise.all([pagos.recibirAviso('norte', '555'), pagos.recibirAviso('norte', '555')])
  const pagada = await orden()
  assert.equal(pagada.status, 'generada')
  assert.equal(estadoOnline(pagada), 'aprobado')
  assert.deepEqual(pagada.payments, [
    { amount: 102000, method: 'mercadopago', at: 1_800_000_000_000, by: 'Mercado Pago', mp: '555' },
  ])
  const caja = { ventas: [pagada], movimientos: [], inicial: {} }
  assert.deepEqual(calcularCaja(caja).saldos, { efectivo: 0, cuenta: 102000 })
  const cobros = avisos.filter((a) => a.tipo === 'pago')
  assert.equal(cobros.length, 1)
  assert.equal(cobros[0].titulo, 'Lucía Vera pagó con Mercado Pago')
  assert.equal(cobros[0].url, `/norte/panel/ventas?pedido=${pedido.id}`)

  mercadopago.pagos[555].devuelto = 2000
  await pagos.recibirAviso('norte', '555')
  assert.equal(saldo(await orden()), 2000)
  mercadopago.pagos[555].estado = 'refunded'
  await pagos.recibirAviso('norte', '555')
  assert.deepEqual((await orden()).payments, [])
  assert.equal(estadoOnline(await orden()), 'devuelto')
})

test('no registra pagos de otra tienda, de otra moneda ni que no existan', async () => {
  const { operaciones, pagos, mercadopago, leer } = await armar()
  const pedido = await comprar(operaciones)
  mercadopago.pagos[1] = pagoDe(pedido, { id: '1', referencia: `sur_${pedido.id}` })
  mercadopago.pagos[2] = pagoDe(pedido, { id: '2', moneda: 'USD' })
  mercadopago.pagos[3] = pagoDe(pedido, { id: '3', referencia: 'factura 22' })
  for (const id of ['1', '2', '3', '404', 'abc']) await pagos.recibirAviso('norte', id)
  await pagos.recibirAviso('sur', '1')
  await pagos.recibirAviso('no-existe', '1')
  assert.equal((await leer(`tiendas/norte/orders/${pedido.id}`)).payments, undefined)
})

test('al volver, el pedido se comprueba en Mercado Pago y no muestra datos del comprador', async () => {
  const { operaciones, mercadopago } = await armar()
  const pedido = await comprar(operaciones)
  const ver = (pago) => operaciones.estadoDePago({ tiendaId: 'norte', pedido: pedido.id, pago })
  const espera = { estado: 'pendiente', cancelado: false, total: 102000, falta: 102000 }
  assert.deepEqual(await ver('null'), espera)
  assert.deepEqual(await ver('777'), espera)
  mercadopago.pagos[555] = pagoDe(pedido)
  assert.deepEqual(await ver('555'), { estado: 'aprobado', cancelado: false, total: 102000, falta: 0 })
  await assert.rejects(operaciones.pagarPedido({ tiendaId: 'norte', pedido: pedido.id }), (e) =>
    /ya está pagado/.test(e.message),
  )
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
    if (url.endsWith('/checkout/preferences')) return responder({ id: 'p', init_point: 'https://mp/p' }, 201)
    if (url.endsWith('/v1/payments/9')) return responder({ message: 'not found' }, 404)
    return responder({
      id: 8,
      status: 'approved',
      external_reference: 'norte_ABC234',
      currency_id: 'ARS',
      transaction_amount: 1500.5,
      transaction_amount_refunded: 0,
      date_approved: '2026-12-30T22:40:00.000-03:00',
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
    items: [{ titulo: '2 × Remera', monto: 24000 }],
    comprador: { nombre: 'Lucía', email: '' },
    vuelta: 'https://vidriera.test/norte/pedido/ABC234',
    aviso: 'https://vidriera.test/api/mercadopago/norte',
    resumen: 'NORTE',
    vence: 0,
  }
  assert.equal(await mp.crearLink(TOKEN, datos), 'https://mp/p')
  const { cuerpo, headers } = llamadas.at(-1)
  assert.equal(headers.Authorization, `Bearer ${TOKEN}`)
  assert.deepEqual(cuerpo.items, [{ title: '2 × Remera', quantity: 1, currency_id: 'ARS', unit_price: 24000 }])
  assert.deepEqual(cuerpo.payer, { name: 'Lucía' })
  assert.equal(cuerpo.notification_url, datos.aviso)
  assert.equal(cuerpo.back_urls.pending, datos.vuelta)
  assert.equal(cuerpo.expiration_date_to, '1970-01-01T00:00:00.000+00:00')
  await mp.crearLink(TOKEN, { ...datos, vuelta: 'http://localhost:5173/x', aviso: 'http://localhost:5173/y' })
  assert.equal(llamadas.at(-1).cuerpo.back_urls, undefined)
  assert.equal(llamadas.at(-1).cuerpo.notification_url, undefined)

  assert.equal(await mp.pago(TOKEN, '9'), null)
  assert.deepEqual(await mp.pago(TOKEN, '8'), {
    id: '8',
    estado: 'approved',
    referencia: 'norte_ABC234',
    moneda: 'ARS',
    monto: 1500.5,
    devuelto: 0,
    cuando: Date.parse('2026-12-31T01:40:00Z'),
  })
})
