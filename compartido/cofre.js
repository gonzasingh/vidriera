import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

export function crearCofre(secreto) {
  if (!secreto || secreto.length < 24) throw new Error('Falta CLAVE_CIFRADO (24 caracteres o más)')
  const llave = createHash('sha256').update(secreto).digest()
  return {
    cerrar(texto) {
      const iv = randomBytes(12)
      const cifrador = createCipheriv('aes-256-gcm', llave, iv)
      const datos = Buffer.concat([cifrador.update(texto, 'utf8'), cifrador.final()])
      return [iv, cifrador.getAuthTag(), datos].map((b) => b.toString('base64')).join('.')
    },
    abrir(guardado) {
      const [iv, sello, datos] = String(guardado)
        .split('.')
        .map((b) => Buffer.from(b, 'base64'))
      const descifrador = createDecipheriv('aes-256-gcm', llave, iv)
      descifrador.setAuthTag(sello)
      return Buffer.concat([descifrador.update(datos), descifrador.final()]).toString('utf8')
    },
  }
}
