import assert from 'node:assert/strict'
import test from 'node:test'
import { armarPaquete, leerConfigEnvio, normalizarCp, urlUber } from '../../compartido/envios.js'
import { crearTransportistas } from '../transportistas.js'
import { DUENIO, OTRO, preparar } from './base.js'

const falla = (codigo) => (e) => e.codigo === codigo
const COMPRADOR = { name: 'Lucía Vera', phone: '3834 55-1234', address: 'Rivadavia 120', city: 'Catamarca' }

const respuesta = (cuerpo, { status = 200, headers = {} } = {}) =>
  new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers })

const pedidor = (rutas) => {
  const llamadas = []
  const pedir = async (url, opciones = {}) => {
    llamadas.push({ url: String(url), ...opciones })
    for (const [patron, responder] of rutas) if (patron.test(String(url))) return responder(String(url), opciones)
    throw new Error(`sin ruta para ${url}`)
  }
  return { pedir, llamadas }
}

test('entiende el código postal escrito de varias formas', () => {
  assert.equal(normalizarCp('4700'), '4700')
  assert.equal(normalizarCp('K4700ABC'), '4700')
  assert.equal(normalizarCp(' c1425 '), '1425')
  assert.equal(normalizarCp('47'), '')
  assert.equal(normalizarCp('calle 4700'), '')
})

test('la configuración pide el código postal y limita las medidas', () => {
  assert.throws(() => leerConfigEnvio({ activo: true }), /código postal/)
  assert.throws(() => leerConfigEnvio({ activo: true, cp: '4700', paquete: { largo: 400 } }), /150 cm/)
  const c = leerConfigEnvio(
    {
      activo: true,
      cp: 'K4700',
      uber: { activo: true, cps: '4700, 4701, xx' },
      transportistas: { oca: { activo: true } },
    },
    { transportistas: { oca: { conectado: false } } },
  )
  assert.deepEqual(c.uber.cps, ['4700', '4701'])
  assert.equal(c.transportistas.oca.activo, false)
  assert.deepEqual(armarPaquete(c.paquete, 3, 1500.4), {
    unidades: 3,
    gramos: 1500,
    kilos: 1.5,
    largo: 20,
    ancho: 15,
    alto: 30,
    volumenCm3: 9000,
    valorDeclarado: 1500,
  })
  assert.match(
    urlUber({ direccion: 'República 450', lat: -28.46, lng: -65.78 }, 'Rivadavia 120'),
    /pickup%5Blatitude%5D=-28.46/,
  )
})

test('Andreani: inicia sesión y cotiza a domicilio y a sucursal con el token', async () => {
  const { pedir, llamadas } = pedidor([
    [/\/login$/, () => respuesta('', { headers: { 'x-authorization-token': 'tok-1' } })],
    [
      /\/v1\/tarifas/,
      (url) => respuesta({ tarifaConIva: { total: url.includes('contrato=300') ? '5321.40' : '4100' } }),
    ],
  ])
  const { andreani } = crearTransportistas({ pedir })
  const cred = { usuario: 'u', clave: 'c', cliente: 'CL1', contratoDomicilio: '300', contratoSucursal: '301' }
  const paquete = armarPaquete({ gramos: 400, largo: 20, ancho: 15, alto: 10 }, 2, 30000)
  const lista = await andreani.cotizar(cred, { cpOrigen: '4700', cpDestino: '1425', paquete })
  assert.deepEqual(lista, [
    { servicio: 'domicilio', precio: 5322, plazo: null },
    { servicio: 'sucursal', precio: 4100, plazo: null },
  ])
  assert.equal(llamadas[0].headers.Authorization, `Basic ${Buffer.from('u:c').toString('base64')}`)
  const tarifa = new URL(llamadas[1].url)
  assert.equal(tarifa.searchParams.get('cpDestino'), '1425')
  assert.equal(tarifa.searchParams.get('cliente'), 'CL1')
  assert.equal(tarifa.searchParams.get('bultos[0][kilos]'), '0.8')
  assert.equal(tarifa.searchParams.get('bultos[0][volumen]'), '6000')
  assert.equal(llamadas[1].headers['x-authorization-token'], 'tok-1')
  await andreani.cotizar(cred, { cpOrigen: '4700', cpDestino: '5000', paquete })
  assert.equal(llamadas.filter((l) => l.url.endsWith('/login')).length, 1)

  const { andreani: rechazado } = crearTransportistas({ pedir: async () => respuesta('', { status: 401 }) })
  await assert.rejects(rechazado.comprobar(cred), /no aceptó el usuario/)
})

const CREDENCIAL = Buffer.from('Pyme|08h5R0YKMu1ImFf8').toString('base64')

test('Andreani con cuenta gratuita: entra con el Credential ID y cotiza a domicilio y a sucursal', async () => {
  const { pedir, llamadas } = pedidor([
    [/\/Login$/, () => respuesta({ response: { accessToken: 'ses-1', clientType: 'pyme' } })],
    [
      /\/Pyme\/rates$/,
      () =>
        respuesta({
          response: {
            rates: [
              { code: 'llega hoy', total: 2100 },
              { code: 'estándar', name: 'Envío a domicilio', total: 8450.35 },
              { code: 'sucursal', name: 'Retiro en sucursal', total: '6120' },
            ],
          },
        }),
    ],
  ])
  const { andreani } = crearTransportistas({ pedir })
  const cred = { credencial: CREDENCIAL }
  assert.deepEqual(await andreani.comprobar(cred, { cpOrigen: '4000' }), { sucursal: true })
  const paquete = armarPaquete({ gramos: 400, largo: 20, ancho: 15, alto: 10 }, 20, 30000)
  assert.deepEqual(await andreani.cotizar(cred, { cpOrigen: '4000', cpDestino: '9410', paquete }), [
    { servicio: 'domicilio', precio: 8451, plazo: null },
    { servicio: 'sucursal', precio: 6120, plazo: null },
  ])
  assert.equal(llamadas.filter((l) => l.url.endsWith('/Login')).length, 1)
  assert.equal(llamadas[0].headers.Authorization, CREDENCIAL)
  assert.equal(llamadas.at(-1).headers['X-Auth-Token'], 'ses-1')
  assert.deepEqual(JSON.parse(llamadas[1].body).products[0].dimensions, {
    width: 15,
    height: 10,
    depth: 20,
    grams: 500,
  })
  assert.deepEqual(JSON.parse(llamadas.at(-1).body), {
    postal_code_origin: '4000',
    postal_code_destination: '9410',
    products: [{ quantity: 1, price: 30000, dimensions: { width: 40, height: 40, depth: 40, grams: 8000 } }],
    force_bigger: false,
  })
})

test('Andreani con Credential ID corporativo: manda los contratos de la cuenta', async () => {
  const { pedir, llamadas } = pedidor([
    [
      /\/Login$/,
      () =>
        respuesta({
          response: {
            accessToken: 'ses-2',
            clientType: 'corporativo',
            cl: 'CL0001',
            contratos: [
              { numeroDeContrato: '400', modoDeEntregaNombre: 'A domicilio', tipoDeEnvioNombre: 'Paquetes' },
              { numeroDeContrato: '401', modoDeEntregaNombre: 'A sucursal', tipoDeEnvioNombre: 'Paquetes' },
              { numeroDeContrato: '402', modoDeEntregaNombre: 'A domicilio', tipoDeEnvioNombre: 'Bigger' },
            ],
          },
        }),
    ],
    [/\/Corporative\/rates$/, () => respuesta({ response: { rates: [{ code: 'estándar', total: 5000 }] } })],
  ])
  const { andreani } = crearTransportistas({ pedir })
  const cred = { credencial: Buffer.from('Corpo|abc').toString('base64') }
  assert.deepEqual(await andreani.comprobar(cred, { cpOrigen: '4000' }), { sucursal: false })
  const cuerpo = JSON.parse(llamadas.at(-1).body)
  assert.equal(cuerpo.cl, 'CL0001')
  assert.deepEqual(cuerpo.Contracts, [
    { contract: '400', delivery_mode: 'estándar' },
    { contract: '401', delivery_mode: 'sucursal' },
    { contract: '402', delivery_mode: 'bigger' },
  ])
})

test('Andreani con cuenta gratuita: explica por qué no conecta', async () => {
  const con = (rutas) => crearTransportistas({ pedir: pedidor(rutas).pedir }).andreani
  const origen = { cpOrigen: '4000' }
  await assert.rejects(con([]).comprobar({ credencial: 'mi-clave' }, origen), /no es un Credential ID/)
  await assert.rejects(
    con([[/Login$/, () => respuesta('', { status: 401 })]]).comprobar({ credencial: CREDENCIAL }, origen),
    /no aceptó el Credential ID/,
  )
  const sinPrecios = (contratos) =>
    con([
      [/Login$/, () => respuesta({ response: { accessToken: 'x', clientType: 'pyme', contratos } })],
      [/rates$/, () => respuesta({ message: 'No hay cotizaciones disponibles.' }, { status: 404 })],
      [/Branch/, () => respuesta('', { status: 500 })],
    ])
  await assert.rejects(
    sinPrecios([]).comprobar({ credencial: CREDENCIAL }, origen),
    /no tiene servicios de envío habilitados/,
  )
  await assert.rejects(
    sinPrecios([{ modoDeEntregaNombre: 'A domicilio' }, { modoDeEntregaNombre: 'A sucursal' }]).comprobar(
      { credencial: CREDENCIAL },
      origen,
    ),
    /del CP 4000 al 1425\. Tipo de cuenta: pyme\. Servicios: estándar, sucursal\. Sucursal de origen: ninguna/,
  )
})

test('Andreani con cuenta gratuita: si no hay precios, prueba con la sucursal de origen asignada', async () => {
  const { pedir, llamadas } = pedidor([
    [/Login$/, () => respuesta({ response: { accessToken: 'x', clientType: 'pyme', contratos: [] } })],
    [/default-origin\?postalCode=4000$/, () => respuesta({ response: { data: { sucursal: { codigo: 'TUC' } } } })],
    [
      /rates$/,
      (_, { body }) =>
        JSON.parse(body).branch_code_origin === 'TUC'
          ? respuesta({ response: { rates: [{ code: 'estándar', total: 14702.06 }] } })
          : respuesta({ message: 'No hay cotizaciones disponibles.' }, { status: 404 }),
    ],
  ])
  const { andreani } = crearTransportistas({ pedir })
  const paquete = armarPaquete(undefined, 1, 30000)
  const pedirPrecio = (cpDestino) =>
    andreani.cotizar({ credencial: CREDENCIAL }, { cpOrigen: '4000', cpDestino, paquete })
  assert.deepEqual(await pedirPrecio('1425'), [{ servicio: 'domicilio', precio: 14703, plazo: null }])
  await pedirPrecio('9410')
  assert.equal(llamadas.filter((l) => l.url.includes('/Branch/')).length, 1)
})

test('Correo Argentino: valida la cuenta y elige la tarifa más barata de cada tipo', async () => {
  const { pedir, llamadas } = pedidor([
    [/\/token$/, () => respuesta({ token: 'jwt-1', expires: '2030-01-01' })],
    [/\/users\/validate$/, () => respuesta({ customerId: '0090000025' })],
    [
      /\/rates$/,
      () =>
        respuesta({
          customerId: '0090000025',
          rates: [
            {
              deliveredType: 'D',
              productType: 'CP',
              productName: 'Clásico',
              price: 6200.5,
              deliveryTimeMin: '3',
              deliveryTimeMax: '6',
            },
            {
              deliveredType: 'D',
              productType: 'EP',
              productName: 'Expreso',
              price: 8900,
              deliveryTimeMin: '1',
              deliveryTimeMax: '2',
            },
            {
              deliveredType: 'S',
              productType: 'CP',
              productName: 'Clásico',
              price: 4800,
              deliveryTimeMin: '3',
              deliveryTimeMax: '6',
            },
          ],
        }),
    ],
  ])
  const { correo } = crearTransportistas({ pedir })
  const r = await correo.comprobar({ usuario: 'api', clave: 'k', email: 'a@b.com', claveCuenta: 'p' })
  assert.deepEqual(r.guardar, { customerId: '0090000025' })
  const lista = await correo.cotizar(
    { usuario: 'api', clave: 'k', customerId: '0090000025' },
    { cpOrigen: '4700', cpDestino: '1425', paquete: armarPaquete(undefined, 1, 1000) },
  )
  assert.deepEqual(lista, [
    { servicio: 'domicilio', precio: 6201, plazo: { min: 3, max: 6 } },
    { servicio: 'sucursal', precio: 4800, plazo: { min: 3, max: 6 } },
  ])
  const cuerpo = JSON.parse(llamadas.at(-1).body)
  assert.deepEqual(cuerpo.dimensions, { weight: 500, height: 10, width: 15, length: 20 })
  assert.equal(cuerpo.postalCodeOrigin, '4700')
  assert.equal(llamadas.at(-1).headers.Authorization, 'Bearer jwt-1')
})

test('OCA: arma el CUIT con guiones y lee el total del XML', async () => {
  const xml = `<?xml version="1.0"?><DataSet><diffgr:diffgram><NewDataSet><Table><Tarifador>11</Tarifador><Precio>3800.00</Precio><PlazoEntrega>4</PlazoEntrega><Total>4598.00</Total></Table></NewDataSet></diffgr:diffgram></DataSet>`
  const { pedir, llamadas } = pedidor([[/Tarifar_Envio_Corporativo/, () => respuesta(xml)]])
  const { oca } = crearTransportistas({ pedir })
  const lista = await oca.cotizar(
    { cuit: '30999999997', operativaDomicilio: '77790' },
    { cpOrigen: '4700', cpDestino: '1425', paquete: armarPaquete(undefined, 1, 1000) },
  )
  assert.deepEqual(lista, [{ servicio: 'domicilio', precio: 4598, plazo: { min: 4, max: 4 } }])
  const url = new URL(llamadas[0].url)
  assert.equal(url.searchParams.get('Cuit'), '30-99999999-7')
  assert.equal(url.searchParams.get('VolumenTotal'), '0.003')
  const { oca: vacio } = crearTransportistas({ pedir: async () => respuesta('<DataSet></DataSet>') })
  await assert.rejects(
    vacio.comprobar({ cuit: '30999999997', operativaDomicilio: '1' }, { cpOrigen: '4700' }),
    /revisá el CUIT/,
  )
  await assert.rejects(vacio.cotizar({ cuit: '123', operativaDomicilio: '1' }, { paquete: {} }), /11 números/)
})

const simulados = (veces = { n: 0 }) => ({
  andreani: {
    comprobar: async (cred) => {
      if (cred.clave !== 'buena') throw new Error('Andreani no aceptó el usuario o la contraseña')
      return { sucursal: false }
    },
    cotizar: async (cred, { cpDestino }) => {
      veces.n += 1
      if (cpDestino === '9999') throw new Error('sin cobertura')
      return [{ servicio: 'domicilio', precio: 5300, plazo: { min: 2, max: 4 } }]
    },
  },
})

const configurar = async (operaciones, extra = {}) => {
  await operaciones.guardarEnvios(
    {
      tiendaId: 'norte',
      envio: { activo: true, cp: '4700', ciudad: 'Catamarca', retiro: true, uber: { activo: true }, ...extra },
    },
    DUENIO,
  )
}

test('el dueño configura envíos y conecta un transportista sin que se vean sus claves', async () => {
  const { operaciones, db, leer, cofre } = preparar({ transportistas: simulados() })
  await assert.rejects(configurar(operaciones), falla('failed-precondition'))
  await db.doc('tiendas/norte').update({ direccion: 'República 450, Catamarca' })
  await assert.rejects(
    operaciones.guardarEnvios({ tiendaId: 'norte', envio: { activo: true, cp: '4700' } }, OTRO),
    falla('permission-denied'),
  )
  await configurar(operaciones)
  const datos = { usuario: 'u', clave: 'mala', cliente: '1', contratoDomicilio: '300' }
  await assert.rejects(
    operaciones.conectarTransportista(
      { tiendaId: 'norte', transportista: 'andreani', forma: 'contrato', datos },
      DUENIO,
    ),
    (e) => e.codigo === 'failed-precondition' && /no aceptó/.test(e.message),
  )
  await assert.rejects(
    operaciones.conectarTransportista(
      { tiendaId: 'norte', transportista: 'andreani', forma: 'contrato', datos: { usuario: 'u' } },
      DUENIO,
    ),
    (e) => /Falta completar: Contraseña/.test(e.message),
  )
  await operaciones.conectarTransportista(
    { tiendaId: 'norte', transportista: 'andreani', forma: 'contrato', datos: { ...datos, clave: 'buena' } },
    DUENIO,
  )
  const tienda = await leer('tiendas/norte')
  assert.deepEqual(tienda.envio.transportistas.andreani, { conectado: true, activo: true, sucursal: false })
  assert.ok(!JSON.stringify(tienda).includes('buena'))
  await assert.rejects(
    operaciones.conectarTransportista({ tiendaId: 'norte', transportista: 'andreani', datos: {} }, DUENIO),
    (e) => /Falta completar: Credential ID/.test(e.message),
  )
  const secreto = (await leer('tiendas/norte/privado/envios')).andreani
  assert.equal(JSON.parse(cofre.abrir(secreto)).clave, 'buena')
})

test('cotiza con precios firmados y el pedido suma el envío elegido', async () => {
  let reloj = 1_000_000
  const veces = { n: 0 }
  const { operaciones, db, leer } = preparar({ transportistas: simulados(veces), ahora: () => reloj })
  await db.doc('tiendas/norte').update({ direccion: 'República 450, Catamarca' })
  await configurar(operaciones)
  await operaciones.conectarTransportista(
    {
      tiendaId: 'norte',
      transportista: 'andreani',
      forma: 'contrato',
      datos: { usuario: 'u', clave: 'buena', cliente: '1', contratoDomicilio: '300' },
    },
    DUENIO,
  )
  const items = [{ id: '2', quantity: 3 }]

  const lejos = await operaciones.cotizarEnvio({ tiendaId: 'norte', cp: 'C1425', items })
  assert.deepEqual(
    lejos.opciones.map((o) => [o.id, o.precio, o.nombre]),
    [
      ['retiro', 0, 'Retiro por el local'],
      ['andreani-domicilio', 5300, 'Andreani a domicilio'],
    ],
  )
  assert.equal(lejos.opciones[1].detalle, 'Llega en 2 a 4 días hábiles')
  const cerca = await operaciones.cotizarEnvio({ tiendaId: 'norte', cp: '4700', items })
  assert.deepEqual(
    cerca.opciones.map((o) => o.id),
    ['retiro', 'uber', 'andreani-domicilio'],
  )
  await operaciones.cotizarEnvio({ tiendaId: 'norte', cp: '1425', items })
  assert.equal(veces.n, 2)

  const sinCobertura = await operaciones.cotizarEnvio({ tiendaId: 'norte', cp: '9999', items })
  assert.deepEqual(sinCobertura.fallidos, ['Andreani'])

  const andreani = lejos.opciones[1]
  const pedido = await operaciones.crearPedido({
    tiendaId: 'norte',
    comprador: COMPRADOR,
    items,
    envio: { ...andreani, cp: '1425' },
  })
  assert.equal(pedido.total, 36000 + 5300)
  assert.match(pedido.mensaje, /\*Productos:\* \$ 36\.000/)
  assert.match(pedido.mensaje, /\*Envío:\* Andreani a domicilio \(CP 1425\): \$ 5\.300/)
  assert.match(pedido.mensaje, /\*Total:\* \$ 41\.300/)
  const orden = await leer(`tiendas/norte/orders/${pedido.id}`)
  assert.deepEqual(orden.shipping, {
    id: 'andreani-domicilio',
    nombre: 'Andreani a domicilio',
    precio: 5300,
    cp: '1425',
    tipo: 'transporte',
  })

  await assert.rejects(
    operaciones.crearPedido({
      tiendaId: 'norte',
      comprador: COMPRADOR,
      items,
      envio: { ...andreani, cp: '1425', precio: 10 },
    }),
    falla('failed-precondition'),
  )
  await assert.rejects(
    operaciones.crearPedido({
      tiendaId: 'norte',
      comprador: COMPRADOR,
      items: [{ id: '2', quantity: 1 }],
      envio: { ...andreani, cp: '1425' },
    }),
    falla('failed-precondition'),
  )
  reloj += 3 * 60 * 60 * 1000
  await assert.rejects(
    operaciones.crearPedido({ tiendaId: 'norte', comprador: COMPRADOR, items, envio: { ...andreani, cp: '1425' } }),
    (e) => /venció/.test(e.message),
  )

  const uber = cerca.opciones.find((o) => o.id === 'uber')
  reloj -= 3 * 60 * 60 * 1000
  const conUber = await operaciones.crearPedido({
    tiendaId: 'norte',
    comprador: COMPRADOR,
    items,
    envio: { ...uber, cp: '4700' },
  })
  assert.equal(conUber.total, 36000)
  assert.match(conUber.mensaje, /Uber Moto\. Lo pido yo/)
})

test('con los envíos apagados el carrito no cotiza y el pedido sigue como antes', async () => {
  const { operaciones, db } = preparar({ transportistas: simulados() })
  await assert.rejects(
    operaciones.cotizarEnvio({ tiendaId: 'norte', cp: '1425', items: [{ id: '2', quantity: 1 }] }),
    falla('failed-precondition'),
  )
  await db.doc('tiendas/norte').update({ direccion: 'República 450' })
  await configurar(operaciones, { activo: false })
  const pedido = await operaciones.crearPedido({
    tiendaId: 'norte',
    comprador: COMPRADOR,
    items: [{ id: '2', quantity: 1 }],
    envio: { id: 'uber', cp: '4700', precio: 0, expira: Date.now() + 1000, firma: 'x' },
  })
  assert.equal(pedido.total, 12000)
  assert.doesNotMatch(pedido.mensaje, /Envío/)
})
