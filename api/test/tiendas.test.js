import assert from 'node:assert/strict'
import test from 'node:test'
import { calcularPrecios } from '../../compartido/precios.js'
import { ADMIN, DUENIO, OTRO, preparar } from './base.js'

const COMPRADOR = { name: 'Lucía Vera', phone: '3834 55-1234', address: 'Rivadavia 120', city: 'Catamarca' }
const falla = (codigo) => (e) => e.codigo === codigo

test('el precio por cantidad se aplica por cada pack completo', () => {
  const linea = { id: '2', price: 12000, priceX10: 9000, quantity: 11 }
  assert.equal(calcularPrecios([linea]).totalPrice, 102000)
  assert.equal(calcularPrecios([{ ...linea, quantity: 6 }], 6).totalPrice, 54000)
  assert.equal(calcularPrecios([{ ...linea, priceX10: null }]).discount, 0)
})

test('solo la cuenta maestra da de alta tiendas', async () => {
  const { operaciones, leer, cuentas } = preparar()
  const datos = { tiendaId: 'lila', nombre: 'Lila', rubro: 'cosmetica', usuario: 'lila', clave: 'clave-segura' }
  await assert.rejects(operaciones.crearTienda(datos, DUENIO), falla('permission-denied'))
  await operaciones.crearTienda(datos, ADMIN)
  assert.equal((await leer('tiendas/lila')).plan, 'prueba')
  assert.equal((await leer('tiendas/lila/config/categorias')).lista[0].id, 'jabones')
  const cuenta = await cuentas.getUserByEmail('lila@tiendas.local')
  assert.equal((await leer(`usuarios/${cuenta.uid}`)).tiendaId, 'lila')
  await assert.rejects(operaciones.crearTienda(datos, ADMIN), falla('already-exists'))
  await assert.rejects(operaciones.crearTienda({ ...datos, tiendaId: 'admin' }, ADMIN), falla('invalid-argument'))
})

test('cambiar el acceso deja afuera al usuario anterior', async () => {
  const { operaciones, cuentas } = preparar()
  await operaciones.crearTienda({ tiendaId: 'lila', nombre: 'Lila', usuario: 'lila', clave: 'clave-segura' }, ADMIN)
  await operaciones.definirAcceso({ tiendaId: 'lila', usuario: 'eliana', clave: 'otra-clave-1' }, ADMIN)
  await assert.rejects(cuentas.getUserByEmail('lila@tiendas.local'))
  await assert.rejects(
    operaciones.definirAcceso({ tiendaId: 'sur', usuario: 'eliana', clave: 'otra-clave-1' }, ADMIN),
    falla('already-exists'),
  )
})

test('el pedido usa los precios y el stock de la base, no los del navegador', async () => {
  const { operaciones, leer } = preparar()
  const pedido = await operaciones.crearPedido({
    tiendaId: 'norte',
    comprador: COMPRADOR,
    items: [{ id: '1', quantity: 2, price: 1, selection: [{ label: 'Talle', value: 'M' }] }],
  })
  assert.equal(pedido.total, 178000)
  assert.equal((await leer('tiendas/norte/products/1')).stock, 2)
  const orden = await leer(`tiendas/norte/orders/${pedido.id}`)
  assert.equal(orden.status, 'generada')
  assert.equal(orden.items[0].price, 89000)
  assert.match(pedido.mensaje, /\*Pedido:\* [A-Z0-9]{6}/)
  assert.match(pedido.mensaje, /Talle: M/)
})

test('con precio de promoción el pedido cobra la promo y el precio por mayor solo si es menor', async () => {
  const { operaciones, db } = preparar()
  await db.doc('tiendas/norte/products/1').update({ promo: 70000 })
  await db.doc('tiendas/norte/products/2').update({ promo: 8000 })
  const pedido = await operaciones.crearPedido({
    tiendaId: 'norte',
    comprador: COMPRADOR,
    items: [
      { id: '1', quantity: 1, selection: [{ label: 'Talle', value: 'S' }] },
      { id: '2', quantity: 10, selection: [] },
    ],
  })
  assert.equal(pedido.total, 70000 + 10 * 8000)
  await db.doc('tiendas/norte/products/1').update({ promo: 95000 })
  const sinPromo = await operaciones.crearPedido({
    tiendaId: 'norte',
    comprador: { ...COMPRADOR, phone: '3834 55-9999' },
    items: [{ id: '1', quantity: 1, selection: [{ label: 'Talle', value: 'M' }] }],
  })
  assert.equal(sinPromo.total, 89000)
})

test('rechaza pedidos sin stock, sin opciones o incompletos y no toca nada', async () => {
  const { operaciones, leer } = preparar()
  const pedir = (items, comprador = COMPRADOR) => operaciones.crearPedido({ tiendaId: 'norte', comprador, items })
  const talle = [{ label: 'Talle', value: 'M' }]
  await assert.rejects(pedir([{ id: '1', quantity: 5, selection: talle }]), /quedan 4/)
  await assert.rejects(pedir([{ id: '1', quantity: 1 }]), /Falta elegir talle/)
  await assert.rejects(pedir([{ id: '1', quantity: -2, selection: talle }]), falla('invalid-argument'))
  await assert.rejects(pedir([{ id: '2', quantity: 1 }], { ...COMPRADOR, phone: '12' }), falla('invalid-argument'))
  await assert.rejects(pedir([]), falla('invalid-argument'))
  assert.equal((await leer('tiendas/norte/products/1')).stock, 4)
})

test('dos compras a la vez no venden de más', async () => {
  const { operaciones, leer } = preparar()
  const pedir = (phone) =>
    operaciones.crearPedido({
      tiendaId: 'norte',
      comprador: { ...COMPRADOR, phone },
      items: [{ id: '1', quantity: 3, selection: [{ label: 'Talle', value: 'S' }] }],
    })
  const r = await Promise.allSettled([pedir('3834551234'), pedir('3834559999')])
  assert.deepEqual(r.map((x) => x.status).sort(), ['fulfilled', 'rejected'])
  assert.equal((await leer('tiendas/norte/products/1')).stock, 1)
})

test('un mismo teléfono no puede dejar el stock tomado sin fin', async () => {
  const { operaciones } = preparar()
  const pedir = () =>
    operaciones.crearPedido({ tiendaId: 'norte', comprador: COMPRADOR, items: [{ id: '2', quantity: 1 }] })
  for (let i = 0; i < 5; i += 1) await pedir()
  await assert.rejects(pedir(), falla('resource-exhausted'))
})

test('si la tienda pide cuenta, no se compra como invitado', async () => {
  const { operaciones, db } = preparar()
  await db.doc('tiendas/norte').update({ 'compra.cuenta': 'obligatoria' })
  const datos = { tiendaId: 'norte', comprador: COMPRADOR, items: [{ id: '2', quantity: 1 }] }
  await assert.rejects(operaciones.crearPedido(datos), falla('unauthenticated'))
  await operaciones.crearPedido(datos, { uid: 'x', email: 'x@mail.com' })
})

test('la clave de Gemini queda cifrada y cada dueño toca solo su tienda', async () => {
  const { operaciones, leer, cofre } = preparar()
  const clave = 'AIzaClaveDeMentiraParaProbar1234'
  await assert.rejects(operaciones.guardarClaveGemini({ tiendaId: 'norte', clave }, OTRO), falla('permission-denied'))
  await operaciones.guardarClaveGemini({ tiendaId: 'norte', clave }, DUENIO)
  const guardada = (await leer('tiendas/norte/privado/gemini')).clave
  assert.ok(!guardada.includes(clave))
  assert.equal(cofre.abrir(guardada), clave)
  assert.equal((await leer('tiendas/norte/config/agente')).terminaEn, '1234')
})

test('con el plan Básico no hay agente', async () => {
  const { operaciones, agente } = preparar({ plan: 'basico' })
  await assert.rejects(
    operaciones.probarAgente({ tiendaId: 'norte', texto: 'hola' }, DUENIO),
    falla('failed-precondition'),
  )
  const r = await agente.atender({ tiendaId: 'norte', telefono: '5493834551234', texto: 'hola' })
  assert.deepEqual(r.mensajes, [])
})

test('eliminar una tienda pide confirmación y no deja restos', async () => {
  const { operaciones, db } = preparar()
  await assert.rejects(operaciones.eliminarTienda({ tiendaId: 'norte' }, ADMIN), falla('failed-precondition'))
  await operaciones.eliminarTienda({ tiendaId: 'norte', confirmacion: 'norte' }, ADMIN)
  assert.equal(Object.keys(db.volcar()).filter((r) => r.startsWith('tiendas/norte')).length, 0)
})

test('la cuenta maestra se crea con la clave del servidor y con ninguna otra', async () => {
  const { operaciones, cuentas, leer } = preparar({ claveMaestra: 'clave-maestra-1' })
  assert.deepEqual(await operaciones.prepararMaestra({ clave: 'otra-cosa-larga' }), { ok: false })
  assert.equal(cuentas.buscar('admin@tiendas.local'), undefined)
  assert.deepEqual(await operaciones.prepararMaestra({ clave: 'clave-maestra-1' }), { ok: true })
  const cuenta = cuentas.buscar('admin@tiendas.local')
  assert.equal(cuenta.password, 'clave-maestra-1')
  assert.equal((await leer(`usuarios/${cuenta.uid}`)).rol, 'admin')
  await operaciones.prepararMaestra({ clave: 'clave-maestra-1' })
  assert.equal(cuentas.buscar('admin@tiendas.local').uid, cuenta.uid)
})

test('sin clave maestra en el servidor no se crea ninguna cuenta', async () => {
  const { operaciones, cuentas } = preparar()
  assert.deepEqual(await operaciones.prepararMaestra({ clave: 'cualquier-clave' }), { ok: false })
  assert.equal(cuentas.buscar('admin@tiendas.local'), undefined)
})

test('si la cuenta maestra quedó sin perfil, se completa sin cambiarle la clave a la sesión abierta', async () => {
  const { operaciones, cuentas, leer } = preparar({ claveMaestra: 'clave-maestra-1' })
  const cuenta = await cuentas.createUser({ email: 'admin@tiendas.local', password: 'clave-maestra-1' })
  cuentas.updateUser = async () => assert.fail('no tenía que cambiar la clave')
  assert.deepEqual(await operaciones.prepararMaestra({ clave: 'clave-maestra-1' }, { uid: cuenta.uid }), { ok: true })
  assert.equal((await leer(`usuarios/${cuenta.uid}`)).rol, 'admin')
})

test('el ícono de la pestaña lo cambia solo el equipo de la tienda y tiene que ser una imagen liviana', async () => {
  const { operaciones, leer } = preparar()
  const icono = 'data:image/png;base64,iVBORw0KGgo='
  await assert.rejects(operaciones.guardarIcono({ tiendaId: 'norte', icono }, OTRO), falla('permission-denied'))
  await operaciones.guardarIcono({ tiendaId: 'norte', icono }, DUENIO)
  assert.equal((await leer('tiendas/norte')).icono, icono)
  for (const malo of [
    'data:image/svg+xml;base64,PHN2Zz4=',
    'https://otro.sitio/icono.png',
    `${icono}${'A'.repeat(60_000)}`,
  ]) {
    await assert.rejects(
      operaciones.guardarIcono({ tiendaId: 'norte', icono: malo }, DUENIO),
      falla('invalid-argument'),
    )
  }
  await operaciones.guardarIcono({ tiendaId: 'norte', icono: '' }, ADMIN)
  assert.equal((await leer('tiendas/norte')).icono, '')
})
