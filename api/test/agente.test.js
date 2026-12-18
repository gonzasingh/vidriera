import assert from 'node:assert/strict'
import test from 'node:test'
import { datoDePagoInventado, precioInventado, proximoSeguimiento } from '../../compartido/agente.js'
import { buscarProductos } from '../../compartido/buscador.js'
import { DUENIO, guion, preparar, producto } from './base.js'

const TEL = '5493834551234'
const CHARLA = `tiendas/norte/conversaciones/${TEL}`
const decir = (agente, texto, extra = {}) =>
  agente.atender({ tiendaId: 'norte', telefono: TEL, nombre: 'Lucía', texto, ...extra })

test('el buscador entiende plurales, tildes, colores y pone primero lo que hay', () => {
  const lista = [
    { id: 'a', ...producto({ name: 'Campera de jean', stock: 0 }) },
    { id: 'b', ...producto({ name: 'Campera oversize', tags: ['beige'] }) },
    { id: 'c', ...producto({ name: 'Remera básica', category: 'remeras', price: 900 }) },
  ]
  const ids = (filtro) => buscarProductos(lista, filtro).map((p) => p.id)
  assert.deepEqual(ids({ consulta: '¿Tienen camperas?' }), ['b', 'a'])
  assert.deepEqual(ids({ consulta: 'basicas' }), ['c'])
  assert.deepEqual(ids({ consulta: 'algo beige' }), ['b'])
  assert.deepEqual(ids({ categoria: 'Remeras' }), ['c'])
  assert.deepEqual(ids({ precioMaximo: 1000 }), ['c'])
  assert.deepEqual(ids({ consulta: 'zapatillas' }), [])
})

test('reconoce un precio que no sale del catálogo', () => {
  const conocidos = new Set([89000, 12000])
  assert.equal(precioInventado('Sale $89.000 y tres remeras $36.000', conocidos), null)
  assert.equal(precioInventado('Te la dejo a $75.000', conocidos), 75000)
  assert.equal(precioInventado('Hay en M y L', conocidos), null)
})

test('busca en el catálogo, muestra la foto y anota el interés', async () => {
  const modelo = guion(
    ['buscar_productos', { consulta: 'campera oversize' }],
    [
      ['mostrar_productos', { ids: ['1'] }],
      ['anotar_cliente', { etapa: 'interesado', interes: 'campera oversize', monto: 89000 }],
    ],
    'Sí, tenemos la oversize a $89.000. ¿Qué talle usás?',
  )
  const { agente, leer } = preparar({ modelo })
  const r = await decir(agente, '¿Tienen camperas oversize?')
  assert.equal(r.mensajes.length, 2)
  assert.match(r.mensajes[1].texto, /vidriera\.test\/norte\/producto\/1/)
  const respuesta = modelo.pedidos[1].contenidos.at(-1).parts[0].functionResponse
  assert.equal(respuesta.response.productos[0].precio, 89000)
  assert.equal(modelo.pedidos[1].contenidos.at(-2).parts[0].thoughtSignature, 'firma')
  const charla = await leer(CHARLA)
  assert.equal(charla.etapa, 'interesado')
  assert.equal(charla.monto, 89000)
  assert.ok(charla.proximoSeguimiento)
})

test('un producto recién cargado aparece aunque el catálogo estuviera en memoria', async () => {
  const modelo = guion('¡Hola!', ['buscar_productos', { consulta: 'lechuga' }], 'Sí, hay lechuga.')
  const { agente, db } = preparar({ modelo })
  await decir(agente, 'Hola')
  await db.doc('tiendas/norte/products/9').set(producto({ name: 'Lechuga', price: 5000, stock: 4 }))
  await decir(agente, '¿Tenés lechuga?')
  const respuesta = modelo.pedidos.at(-1).contenidos.at(-1).parts[0].functionResponse
  assert.equal(respuesta.response.productos[0].nombre, 'Lechuga')
})

test('si inventa un precio lo corrige; si insiste, pasa a una persona', async () => {
  const corrige = guion('Sale $50.000', ['buscar_productos', { consulta: 'campera' }], 'Sale $89.000')
  const a = preparar({ modelo: corrige })
  assert.equal((await decir(a.agente, '¿Cuánto sale la campera?')).mensajes[0].texto, 'Sale $89.000')

  const insiste = guion('Sale $50.000', 'Te digo que $50.000')
  const b = preparar({ modelo: insiste })
  const r = await decir(b.agente, '¿Cuánto sale la campera?')
  assert.doesNotMatch(r.mensajes[0].texto, /50\.000/)
  assert.equal((await b.leer(CHARLA)).atiende, 'persona')
})

test('una foto le llega al modelo junto con el mensaje', async () => {
  const modelo = guion(['buscar_productos', { consulta: 'campera beige gabardina' }], 'Esta es parecida')
  const { agente, db } = preparar({ modelo })
  await decir(agente, '¿Tienen algo parecido?', { adjunto: { mime: 'image/jpeg', datos: 'AAAA' } })
  assert.deepEqual(modelo.pedidos[0].contenidos.at(-1).parts[0], {
    inlineData: { mimeType: 'image/jpeg', data: 'AAAA' },
  })
  const mensajes = await db.collection(`${CHARLA}/mensajes`).orderBy('creado').get()
  assert.equal(mensajes.docs[0].data().foto, true)
})

test('cierra la venta: crea el pedido, baja el stock y lo pasa a listo', async () => {
  const items = [{ id: '1', cantidad: 1, opciones: [{ nombre: 'Talle', valor: 'M' }] }]
  const modelo = guion(
    ['cotizar_pedido', { items }],
    ['crear_pedido', { items, nombre: 'Lucía Vera', direccion: 'Rivadavia 120', ciudad: 'Catamarca' }],
    'Listo, son $89.000.',
  )
  const { agente, leer, db } = preparar({ modelo })
  await decir(agente, 'La quiero en M')
  const charla = await leer(CHARLA)
  assert.equal(charla.etapa, 'listo')
  const orden = await leer(`tiendas/norte/orders/${charla.pedidoId}`)
  assert.equal(orden.source, 'whatsapp')
  assert.equal(orden.buyer.phone, TEL)
  assert.equal((await leer('tiendas/norte/products/1')).stock, 3)
  assert.equal((await db.collection('tiendas/norte/orders').get()).size, 1)
  assert.equal(charla.proximoSeguimiento, null)
})

test('un error de stock vuelve al modelo en vez de cortar la charla', async () => {
  const modelo = guion(['cotizar_pedido', { items: [{ id: '3', cantidad: 1 }] }], 'De esa no queda, ¿te muestro otra?')
  const { agente } = preparar({ modelo })
  const r = await decir(agente, 'Quiero la de jean')
  assert.match(modelo.pedidos[1].contenidos.at(-1).parts[0].functionResponse.response.error, /quedan 0/)
  assert.equal(r.mensajes.length, 1)
})

test('deriva con contexto, avisa al vendedor y deja de contestar', async () => {
  const modelo = guion(
    ['derivar_a_persona', { motivo: 'Precio especial por 200 remeras', resumen: 'Empresa, 200 remeras con logo' }],
    'Te paso con el equipo.',
  )
  const { agente, leer, db } = preparar({ modelo, agente: { avisarA: '3834 00-1111' } })
  await decir(agente, 'Necesito 200 remeras para mi empresa')
  const charla = await leer(CHARLA)
  assert.equal(charla.atiende, 'persona')
  assert.equal(charla.motivo, 'Precio especial por 200 remeras')
  const salida = (await db.collection('tiendas/norte/salida').get()).docs[0].data()
  assert.equal(salida.telefono, '5493834001111')
  assert.match(salida.texto, /200 remeras con logo/)
  const r = await decir(agente, '¿Hola?')
  assert.deepEqual(r, { mensajes: [], silencio: true })
  assert.equal((await leer(CHARLA)).sinLeer, 2)
})

test('si Gemini falla no contesta cualquier cosa: lo deja para una persona', async () => {
  const { agente, leer } = preparar({ modelo: guion(new Error('Se llegó al límite')) })
  const r = await decir(agente, 'hola')
  assert.deepEqual(r.mensajes, [])
  assert.match((await leer(CHARLA)).motivo, /límite/)
})

test('el seguimiento sale una vez, en horario, y respeta el máximo', async (t) => {
  const inicio = Date.UTC(2026, 11, 14, 15)
  t.mock.timers.enable({ apis: ['Date'], now: inicio })
  const modelo = guion(
    ['anotar_cliente', { etapa: 'seguimiento', interes: 'campera oversize' }],
    'Dale, pensalo tranqui',
    '¿Pudiste verla?',
    '¿Seguís interesada?',
  )
  const { agente, leer, db } = preparar({ modelo })
  await decir(agente, 'Lo voy a pensar')
  const enviados = []
  const enviar = async (telefono, mensajes) => enviados.push([telefono, mensajes[0].texto])
  const pasar = () => agente.procesarSeguimientos({ tiendaId: 'norte', enviar })
  assert.equal(await pasar(), 0)
  t.mock.timers.setTime(inicio + 25 * 3600000)
  assert.equal(await pasar(), 1)
  assert.equal(await pasar(), 0)
  t.mock.timers.setTime(inicio + 50 * 3600000)
  assert.equal(await pasar(), 1)
  t.mock.timers.setTime(inicio + 99 * 3600000)
  assert.equal(await pasar(), 0)
  assert.deepEqual(
    enviados.map((e) => e[1]),
    ['¿Pudiste verla?', '¿Seguís interesada?'],
  )
  assert.equal((await leer(CHARLA)).seguimientos, 2)
  assert.ok((await db.collection(`${CHARLA}/mensajes`).get()).size >= 4)
})

test('quien pide que no le escriban no recibe seguimientos', async () => {
  const modelo = guion(['anotar_cliente', { etapa: 'seguimiento' }], 'Entendido')
  const { agente, leer } = preparar({ modelo })
  await decir(agente, 'Lo pienso, pero no me escriban más')
  const charla = await leer(CHARLA)
  assert.equal(charla.sinSeguimiento, true)
  assert.equal(charla.proximoSeguimiento, null)
})

test('el horario de los seguimientos evita la noche', () => {
  const zona = 'America/Argentina/Buenos_Aires'
  const noche = Date.UTC(2026, 11, 15, 2)
  const cuando = proximoSeguimiento({ desde: noche, horas: 24, zona })
  assert.equal(new Date(cuando).getUTCHours(), 12)
  assert.equal(proximoSeguimiento({ desde: noche, horas: 24, zona, tope: noche + 23 * 3600000 }), null)
})

test('probar el agente desde el panel no crea pedidos ni baja stock', async () => {
  const items = [{ id: '2', cantidad: 1 }]
  const modelo = guion(['crear_pedido', { items, nombre: 'Prueba' }], 'Pedido PRUEBA por $12.000')
  const { operaciones, db, leer } = preparar({ modelo })
  const r = await operaciones.probarAgente({ tiendaId: 'norte', texto: 'una remera' }, DUENIO)
  assert.equal(r.ficha.etapa, 'listo')
  assert.equal((await db.collection('tiendas/norte/orders').get()).size, 0)
  assert.equal((await leer('tiendas/norte/products/2')).stock, 40)
})

test('responder a mano toma la conversación y encola el mensaje', async () => {
  const { operaciones, agente, db, leer } = preparar({ modelo: guion('Hola') })
  await decir(agente, 'hola')
  await operaciones.responderConversacion({ tiendaId: 'norte', telefono: TEL, texto: 'Soy Matías' }, DUENIO)
  assert.equal((await leer(CHARLA)).atiende, 'persona')
  assert.equal((await db.collection('tiendas/norte/salida').get()).docs[0].data().texto, 'Soy Matías')
})

test('reconoce un CBU o un alias que no cargó la tienda', () => {
  const fuentes = 'Transferencia al alias tienda.norte.mp o al CBU 0170099220000012345678'
  assert.equal(datoDePagoInventado('El alias es tienda.norte.mp.', fuentes), null)
  assert.equal(datoDePagoInventado('CBU 0170 0992 2000 0012 3456 78', fuentes), null)
  assert.equal(
    datoDePagoInventado('Te paso el CBU 0000003100012345678901', fuentes),
    'El número 0000003100012345678901',
  )
  assert.equal(datoDePagoInventado('y alias lila.del.alba', 'Únicamente transferencia'), 'El alias lila.del.alba')
  assert.equal(datoDePagoInventado('El alias es gonzasingh.mp.', 'Transferencia'), 'El alias gonzasingh.mp')
  assert.equal(datoDePagoInventado('¿Te paso el alias para transferir? Escribime al 5493834551234', ''), null)
})

test('si inventa datos para transferir los corrige; si insiste, pasa a una persona', async () => {
  const corrige = guion('El alias es lila.del.alba', 'Te los pasa alguien del equipo en un rato.')
  const a = preparar({ modelo: corrige })
  const r1 = await decir(a.agente, '¿A qué alias transfiero?')
  assert.equal(r1.mensajes[0].texto, 'Te los pasa alguien del equipo en un rato.')
  assert.match(corrige.pedidos[1].contenidos.at(-1).parts[0].text, /El alias lila\.del\.alba no figura/)

  const insiste = guion('CBU 0000003100012345678901', 'Es el CBU 0000003100012345678901')
  const b = preparar({ modelo: insiste })
  const r2 = await decir(b.agente, 'Pasame el CBU')
  assert.doesNotMatch(r2.mensajes[0].texto, /0000003100012345678901/)
  const charla = await b.leer(CHARLA)
  assert.equal(charla.atiende, 'persona')
  assert.match(charla.motivo ?? '', /Formas de pago/)
})
