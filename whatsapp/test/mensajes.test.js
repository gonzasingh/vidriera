import assert from 'node:assert/strict'
import test from 'node:test'
import { adjuntoDe, crearAgrupador, crearTurnos, fotoParaEnviar, textoDe } from '../src/mensajes.js'

const pausa = (ms) => new Promise((r) => setTimeout(r, ms))

test('lee textos, epígrafes y mensajes temporales', () => {
  assert.equal(textoDe({ conversation: 'hola' }), 'hola')
  assert.equal(textoDe({ extendedTextMessage: { text: 'hola' } }), 'hola')
  assert.equal(textoDe({ ephemeralMessage: { message: { imageMessage: { caption: '¿esta?' } } } }), '¿esta?')
  assert.equal(textoDe({ stickerMessage: {} }), '')
})

test('reconoce fotos y audios', () => {
  assert.equal(adjuntoDe({ imageMessage: { mimetype: 'image/jpeg' } }).tipo, 'imagen')
  assert.equal(adjuntoDe({ audioMessage: { mimetype: 'audio/ogg; codecs=opus' } }).mime, 'audio/ogg')
  assert.equal(adjuntoDe({ conversation: 'hola' }), null)
})

test('junta los mensajes seguidos de una misma persona', async () => {
  const completos = []
  const agrupador = crearAgrupador(20, (m) => completos.push(m))
  agrupador.sumar('1', { telefono: '1', texto: 'hola', adjunto: null })
  agrupador.sumar('1', { telefono: '1', texto: 'tienen buzos?', adjunto: null })
  agrupador.sumar('2', { telefono: '2', texto: 'buenas', adjunto: null })
  await pausa(60)
  assert.deepEqual(
    completos.map((m) => m.texto),
    ['hola\ntienen buzos?', 'buenas'],
  )
})

test('atiende de a uno y en orden, aunque uno falle', async () => {
  const enTurno = crearTurnos()
  const orden = []
  const lento = enTurno('1', async () => {
    await pausa(20)
    orden.push('a')
  })
  const falla = enTurno('1', async () => {
    throw new Error('x')
  })
  const ultimo = enTurno('1', async () => orden.push('c'))
  await assert.rejects(falla)
  await Promise.all([lento, ultimo])
  assert.deepEqual(orden, ['a', 'c'])
})

test('prepara las fotos del catálogo para mandarlas', () => {
  assert.ok(Buffer.isBuffer(fotoParaEnviar('data:image/jpeg;base64,AAAA')))
  assert.deepEqual(fotoParaEnviar('https://x.test/a.jpg'), { url: 'https://x.test/a.jpg' })
  assert.equal(fotoParaEnviar('/fotos/a.webp'), null)
})
