import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import * as webpush from 'web-push'
import { crearInstalable } from '../instalable.js'
import { atender } from '../protocolo.js'
import { ADMIN, DUENIO, OTRO, guion, preparar } from './base.js'

const TEL = '5493834551234'
const DISPOSITIVOS = 'tiendas/norte/dispositivos'

const equipo = (n) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/equipo-${n}`,
  claves: {
    p256dh: 'BIPUL12DLfytvTajnryr2PRdAgXS3HGKiLqndGcJGabyhHheJYlNGCeXl1dn18gSJ1WAkAPIxr4gK0_dQds4yiI',
    auth: 'FPssNDTKnInHVndSTdbKFw',
  },
})

const armar = ({ falla = {}, ...resto } = {}) => {
  const enviados = []
  const base = preparar({
    ...resto,
    webpush: {
      generateVAPIDKeys: webpush.generateVAPIDKeys,
      async sendNotification(suscripcion, cuerpo, opciones) {
        const statusCode = falla[suscripcion.endpoint]
        if (statusCode) throw Object.assign(new Error('rechazado'), { statusCode })
        enviados.push({ ...JSON.parse(cuerpo), a: suscripcion.endpoint, opciones })
      },
    },
  })
  const llamar = (nombre, data, quien) =>
    atender({
      operaciones: base.operaciones,
      nombre,
      autorizacion: quien && `Bearer ${quien.uid}`,
      cuerpo: { data: { tiendaId: 'norte', ...data } },
      verificarToken: async (uid) => ({ uid }),
    })
  const guardados = async () => (await base.db.collection(DISPOSITIVOS).get()).docs.length
  const escribe = (texto, extra = {}) =>
    base.agente.atender({ tiendaId: 'norte', telefono: TEL, nombre: 'Lucía', texto, ...extra })
  return { ...base, enviados, llamar, guardados, escribe }
}

const comprador = { name: 'Rocío Albornoz', phone: '383 455-1234' }
const pedido = (items) => ({ items, comprador })
const remera = (quantity) => ({ id: '2', quantity })
const campera = (quantity) => ({ id: '1', quantity, selection: [{ label: 'Talle', value: 'M' }] })

test('avisa cuando entra un pedido por la tienda', async () => {
  const { llamar, enviados } = armar()
  assert.equal((await llamar('guardarDispositivo', { ...equipo(1), nombre: 'Android' }, DUENIO)).estado, 200)
  const { id } = (await llamar('crearPedido', pedido([remera(2)]))).cuerpo.result
  assert.equal(enviados.length, 1)
  assert.equal(enviados[0].titulo, 'Rocío Albornoz hizo un pedido')
  assert.match(enviados[0].detalle, /24\.000\. 2 × Remera básica$/)
  assert.equal(enviados[0].url, `/norte/panel/ventas?pedido=${id}`)
  assert.match(enviados[0].whatsapp, /^https:\/\/wa\.me\/549383/)
  assert.equal(enviados[0].icono, '/api/app/norte/icono-192.png')
  assert.equal(enviados[0].opciones.urgency, 'high')
})

test('avisa una sola vez cuando un producto queda con poco stock o se agota', async () => {
  const { llamar, enviados } = armar()
  await llamar('guardarDispositivo', equipo(1), DUENIO)
  await llamar('crearPedido', pedido([remera(35)]))
  assert.deepEqual(
    enviados.map((e) => e.titulo),
    ['Queda poco de Remera básica', 'Rocío Albornoz hizo un pedido'],
  )
  await llamar('crearPedido', pedido([remera(1)]))
  assert.equal(enviados.filter((e) => e.tipo === 'stock').length, 1)
  await llamar('crearPedido', pedido([remera(4), campera(4)]))
  assert.equal(enviados.at(-2).titulo, 'Se agotaron 2 productos')
})

test('avisa por un chat nuevo y cuando hace falta una persona, no por cada mensaje que contesta el agente', async () => {
  const modelo = guion(
    '¡Hola, Lucía!',
    'Abrimos de 9 a 13.',
    ['derivar_a_persona', { motivo: 'Quiere 200 remeras estampadas' }],
    'Ya te contestan.',
  )
  const { llamar, enviados, escribe } = armar({ modelo })
  await llamar('guardarDispositivo', equipo(1), DUENIO)
  await escribe('Hola')
  await escribe('¿A qué hora abren?')
  assert.deepEqual(
    enviados.map((e) => e.titulo),
    ['Chat nuevo de Lucía'],
  )
  await escribe('Necesito 200 remeras')
  assert.equal(enviados[1].titulo, 'Lucía necesita que le contestes')
  assert.equal(enviados[1].detalle, 'Quiere 200 remeras estampadas')
  assert.equal(enviados[1].url, `/norte/panel/oportunidades?chat=${TEL}`)
  await escribe('¿Hay alguien?')
  assert.equal(enviados[2].titulo, 'Lucía te escribió')
  assert.equal(enviados[2].detalle, '¿Hay alguien?')
  assert.equal(enviados[1].etiqueta, enviados[2].etiqueta)
})

test('con el agente apagado avisa cada mensaje, y las pruebas del panel no avisan', async () => {
  const { llamar, enviados, escribe } = armar({ agente: { activo: false } })
  await llamar('guardarDispositivo', equipo(1), DUENIO)
  await escribe('Hola')
  await escribe('¿Están?')
  assert.deepEqual(
    enviados.map((e) => e.titulo),
    ['Chat nuevo de Lucía', 'Lucía te escribió'],
  )
  const otra = armar({ modelo: guion('Hola') })
  await otra.llamar('guardarDispositivo', equipo(1), DUENIO)
  await otra.escribe('Hola', { prueba: true })
  assert.equal(otra.enviados.length, 0)
})

test('cada dispositivo elige qué recibe y puede apagarse', async () => {
  const { llamar, enviados, guardados } = armar()
  await llamar('guardarDispositivo', { ...equipo(1), ajustes: { pedidos: false } }, DUENIO)
  await llamar('guardarDispositivo', { ...equipo(2), ajustes: { stock: false } }, ADMIN)
  await llamar('crearPedido', pedido([remera(35)]))
  assert.deepEqual(enviados.map((e) => [e.tipo, e.a.at(-1)]).sort(), [
    ['pedido', '2'],
    ['stock', '1'],
  ])
  await llamar('quitarDispositivo', { endpoint: equipo(1).endpoint }, DUENIO)
  assert.equal(await guardados(), 1)
})

test('solo entra el equipo de la tienda y solo servicios de avisos conocidos', async () => {
  const { llamar, guardados } = armar()
  assert.equal((await llamar('guardarDispositivo', equipo(1), OTRO)).estado, 403)
  assert.equal((await llamar('guardarDispositivo', equipo(1))).estado, 403)
  const ajeno = { ...equipo(1), endpoint: 'https://malicioso.example/fcm.googleapis.com' }
  assert.equal((await llamar('guardarDispositivo', ajeno, DUENIO)).estado, 400)
  assert.equal(await guardados(), 0)
})

test('borra los dispositivos dados de baja o sin acceso, y el pedido entra igual', async () => {
  const { db, llamar, enviados, guardados } = armar({
    falla: { [equipo(2).endpoint]: 410, [equipo(3).endpoint]: 500 },
  })
  await llamar('guardarDispositivo', equipo(1), ADMIN)
  await llamar('guardarDispositivo', equipo(2), DUENIO)
  await llamar('guardarDispositivo', equipo(3), DUENIO)
  await db.doc('usuarios/maestra').delete()
  assert.equal((await llamar('crearPedido', pedido([remera(1)]))).estado, 200)
  assert.equal(enviados.length, 0)
  assert.equal(await guardados(), 1)
})

test('manda una prueba y usa siempre las mismas claves', async () => {
  const { llamar, enviados } = armar()
  const { clave } = (await llamar('claveDeAvisos')).cuerpo.result
  assert.equal((await llamar('probarDispositivo', equipo(1), DUENIO)).estado, 400)
  await llamar('guardarDispositivo', equipo(1), DUENIO)
  assert.equal((await llamar('probarDispositivo', equipo(1), DUENIO)).estado, 200)
  assert.equal(enviados[0].tipo, 'prueba')
  assert.equal(enviados[0].opciones.vapidDetails.publicKey, clave)
})

test('el panel de cada tienda se instala con su nombre y su logo', async () => {
  const { db } = armar()
  const pedir = crearInstalable({ db })
  const manifiesto = JSON.parse((await pedir('norte', 'manifiesto.json')).cuerpo)
  assert.equal(manifiesto.short_name, 'Norte')
  assert.equal(manifiesto.start_url, '/norte/panel')
  assert.equal(manifiesto.display, 'standalone')
  assert.ok(manifiesto.icons.some((i) => i.purpose === 'maskable'))

  const logo = await sharp({ create: { width: 300, height: 90, channels: 4, background: '#c1121f' } })
    .png()
    .toBuffer()
  for (const valor of ['', `data:image/png;base64,${logo.toString('base64')}`, 'data:image/png;base64,AAAA']) {
    await db.doc('tiendas/norte').update({ logo: valor })
    for (const archivo of ['icono-192.png', 'icono-512-recortable.png']) {
      const { tipo, cuerpo } = await pedir('norte', archivo)
      const { width, format } = await sharp(cuerpo).metadata()
      assert.deepEqual([tipo, format, width], ['image/png', 'png', archivo.includes('512') ? 512 : 192])
    }
  }
  assert.equal(await pedir('norte', 'otro.png'), null)
  assert.equal(await pedir('nadie', 'manifiesto.json'), null)
})

test('si la tienda subió su ícono, la app usa el ícono y no el logo', async () => {
  const { db } = armar()
  const pedir = crearInstalable({ db })
  const imagen = (background) =>
    sharp({ create: { width: 192, height: 192, channels: 4, background } })
      .png()
      .toBuffer()
      .then((b) => `data:image/png;base64,${b.toString('base64')}`)
  await db.doc('tiendas/norte').update({ logo: await imagen('#c1121f') })
  const conLogo = JSON.parse((await pedir('norte', 'manifiesto.json')).cuerpo).icons[0].src
  await db.doc('tiendas/norte').update({ icono: await imagen('#1b7f3a') })
  const conIcono = JSON.parse((await pedir('norte', 'manifiesto.json')).cuerpo).icons[0].src
  assert.notEqual(conLogo, conIcono)
  const { cuerpo } = await pedir('norte', 'icono-192.png')
  const { data } = await sharp(cuerpo)
    .extract({ left: 96, top: 96, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.deepEqual([...data.slice(0, 3)], [0x1b, 0x7f, 0x3a])
})
