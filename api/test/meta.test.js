import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { crearMeta, firmaValida } from '../meta.js'
import { DUENIO, guion, preparar } from './base.js'

const respuesta = (json) => ({
  ok: true,
  json: async () => json,
  arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
})

test('la firma de Meta se comprueba', () => {
  const firma = `sha256=${createHmac('sha256', 'secreto').update('{}').digest('hex')}`
  assert.equal(firmaValida('{}', firma, 'secreto'), true)
  assert.equal(firmaValida('{ }', firma, 'secreto'), false)
  assert.equal(firmaValida('{}', undefined, 'secreto'), false)
  assert.equal(firmaValida('{}', firma, ''), false)
})

test('un mensaje de Meta se contesta una sola vez aunque llegue repetido', async () => {
  const llamadas = []
  const pedir = async (url, opciones = {}) => {
    llamadas.push([url, opciones])
    if (url.endsWith('/foto1')) return respuesta({ url: 'https://archivos.test/1', mime_type: 'image/jpeg' })
    return respuesta({ display_phone_number: '+54 9 383 400-0000', messages: [{ id: 'x' }] })
  }
  const modelo = guion('Hola, ¿en qué te ayudo?')
  let canal
  const { operaciones, agente, leer, db } = preparar({
    modelo,
    meta: (deps) => (canal = crearMeta({ ...deps, pedir })),
  })
  await operaciones.conectarMeta(
    { tiendaId: 'norte', phoneNumberId: '1234567890', wabaId: '9876543210', token: 'x'.repeat(60) },
    DUENIO,
  )
  assert.equal((await leer('tiendas/norte')).whatsapp.via, 'meta')
  assert.equal((await leer('tiendas/norte')).whatsapp.wabaId, '9876543210')
  assert.ok(llamadas.some(([url, o]) => url.endsWith('/9876543210/subscribed_apps') && o.method === 'POST'))
  assert.ok(!(await leer('tiendas/norte/privado/meta')).token.includes('xxxx'))

  const cuerpo = {
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: '1234567890' },
              contacts: [{ wa_id: '5493834551234', profile: { name: 'Lucía' } }],
              messages: [
                {
                  id: 'wamid.1',
                  from: '5493834551234',
                  type: 'image',
                  image: { id: 'foto1', caption: '¿Tienen esta?' },
                },
              ],
            },
          },
        ],
      },
    ],
  }
  await db
    .collection('tiendas/norte/salida')
    .doc('aviso')
    .set({ telefono: '5493834001111', texto: 'Lucía necesita una persona', estado: 'pendiente' })
  llamadas.length = 0
  assert.equal(await canal.recibir(cuerpo, agente), 'Respondió en norte')
  await canal.recibir(cuerpo, agente)
  const enviados = llamadas.filter(([url]) => url.endsWith('/messages'))
  assert.equal(enviados.length, 2)
  assert.equal(JSON.parse(enviados[0][1].body).text.body, 'Hola, ¿en qué te ayudo?')
  assert.equal(JSON.parse(enviados[1][1].body).to, '5493834001111')
  assert.equal((await leer('tiendas/norte/salida/aviso')).estado, 'enviado')
  assert.ok(modelo.pedidos[0].contenidos.at(-1).parts[0].inlineData)
})

test('si Meta rechaza un número argentino con 9, responde al mismo número sin el 9', async () => {
  const destinos = []
  const pedir = async (url, opciones = {}) => {
    if (!url.endsWith('/messages')) return respuesta({ display_phone_number: '+54 9 383 400-0000' })
    const { to } = JSON.parse(opciones.body)
    destinos.push(to)
    if (to.startsWith('549'))
      return {
        ok: false,
        status: 400,
        json: async () => ({ error: { code: 131030, message: 'Recipient phone number not in allowed list' } }),
      }
    return respuesta({ messages: [{ id: 'x' }] })
  }
  let canal
  const { operaciones } = preparar({ meta: (deps) => (canal = crearMeta({ ...deps, pedir })) })
  await operaciones.conectarMeta(
    { tiendaId: 'norte', phoneNumberId: '1234567890', wabaId: '9876543210', token: 'x'.repeat(60) },
    DUENIO,
  )
  const tienda = { id: 'norte', whatsapp: { phoneNumberId: '1234567890' } }
  await canal.enviar(tienda, '5493834551234', [{ texto: 'Hola' }, { texto: '¿Qué talle?' }])
  assert.deepEqual(destinos, ['5493834551234', '543834551234', '543834551234'])
  await assert.rejects(canal.enviar(tienda, '549383455', [{ texto: 'Hola' }]), /#131030/)
})

test('al conectar se suscribe la cuenta y se ve adónde manda Meta los avisos', async () => {
  const pedir = async (url) =>
    url.includes('webhook_configuration')
      ? respuesta({
          webhook_configuration: {
            application: 'https://tuvidriera.test/api/whatsapp',
            whatsapp_business_account: 'https://visor.meta.test',
          },
        })
      : respuesta({ display_phone_number: '+1 555 632 9865', success: true })
  const { operaciones, leer } = preparar({ meta: (deps) => crearMeta({ ...deps, pedir }) })
  const datos = { tiendaId: 'norte', phoneNumberId: '1234567890', wabaId: '9876543210', token: 'x'.repeat(60) }
  const r = await operaciones.conectarMeta(datos, DUENIO)
  assert.equal(r.avisosA, 'https://visor.meta.test')
  assert.equal((await leer('tiendas/norte')).whatsapp.avisosA, 'https://visor.meta.test')
  await assert.rejects(operaciones.conectarMeta({ ...datos, wabaId: '' }, DUENIO), /cuenta de WhatsApp Business/)
})

test('si Meta rechaza el token queda anotado en la tienda y se limpia al reconectar', async () => {
  let vencido = true
  const pedir = async (url, opciones = {}) => {
    if (url.endsWith('/app')) return respuesta({ id: '555' })
    if (url.includes('debug_token')) {
      assert.equal(opciones.headers.Authorization, 'Bearer 555|secreto')
      return respuesta({ data: { expires_at: 1900000000 } })
    }
    if (url.endsWith('/messages') && vencido)
      return {
        ok: false,
        status: 401,
        json: async () => ({ error: { code: 190, message: 'Authentication Error' } }),
      }
    return respuesta({ display_phone_number: '+1 555 632 9865', messages: [{ id: 'x' }] })
  }
  let canal
  const { operaciones, agente, leer } = preparar({
    modelo: guion('Hola', 'Hola de nuevo'),
    meta: (deps) => (canal = crearMeta({ ...deps, pedir, appSecret: 'secreto' })),
  })
  const datos = { tiendaId: 'norte', phoneNumberId: '1234567890', wabaId: '9876543210', token: 'x'.repeat(60) }
  const r = await operaciones.conectarMeta(datos, DUENIO)
  assert.equal(r.tokenVence, 1900000000000)
  const mensaje = (id) => ({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: '1234567890' },
              messages: [{ id, from: '5493834551234', text: { body: 'Hola' } }],
            },
          },
        ],
      },
    ],
  })
  await assert.rejects(canal.recibir(mensaje('wamid.a'), agente), /#190/)
  const conFalla = (await leer('tiendas/norte')).whatsapp
  assert.equal(conFalla.falla.codigo, 190)

  vencido = false
  await canal.recibir(mensaje('wamid.b'), agente)
  assert.equal((await leer('tiendas/norte')).whatsapp.falla, null)
})
