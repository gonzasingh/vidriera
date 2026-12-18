import assert from 'node:assert/strict'
import test from 'node:test'
import { compararProyectos, diagnosticar, leerCuentaDeServicio, resumirWhatsApp } from '../diagnostico.js'

test('la clave de Firebase se lee entera o se avisa qué falta', () => {
  assert.match(leerCuentaDeServicio('').problema, /Falta/)
  assert.match(leerCuentaDeServicio('{roto').problema, /mal copiada/)
  assert.match(leerCuentaDeServicio('{"project_id":"x"}').problema, /mal copiada/)
  const cuenta = leerCuentaDeServicio(JSON.stringify({ project_id: 'tienda-1', private_key: 'k', client_email: 'a@b' }))
  assert.equal(cuenta.proyecto, 'tienda-1')
  assert.equal(cuenta.problema, undefined)
})

test('avisa si la clave es de otro proyecto que la web', () => {
  assert.match(compararProyectos('viejo', 'vidriera-7fb21'), /proyecto viejo y la web usa vidriera-7fb21/)
  assert.equal(compararProyectos('vidriera-7fb21', 'vidriera-7fb21'), null)
  assert.equal(compararProyectos('vidriera-7fb21', ''), null)
})

test('separa Firestore apagado de falta de permiso', () => {
  const apagado = Object.assign(new Error('7 PERMISSION_DENIED: Cloud Firestore API has not been used in project'), {
    code: 7,
  })
  assert.match(diagnosticar(apagado, 'p'), /no está activado en p/)
  assert.match(
    diagnosticar(Object.assign(new Error('7 PERMISSION_DENIED: Missing'), { code: 7 }), 'p', 'sa@p'),
    /La cuenta sa@p no tiene permiso en p: .*Firebase Admin/,
  )
  assert.match(diagnosticar(Object.assign(new Error('5 NOT_FOUND'), { code: 5 })), /No existe la base/)
  assert.match(diagnosticar(new Error('Could not load the default credentials')), /Falta FIREBASE/)
})

test('el resumen de WhatsApp no muestra números completos', () => {
  const r = resumirWhatsApp({ resultado: 'Llegó un mensaje al número 1234567890123', error: null }, 2)
  assert.equal(r.resultado, 'Llegó un mensaje al número 12…0123')
  assert.equal(r.tiendasConectadas, 2)
  assert.equal(r.ultimoAvisoDeMeta, null)
  assert.deepEqual(resumirWhatsApp(undefined).resultado, null)
})
