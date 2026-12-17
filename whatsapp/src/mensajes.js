const envoltorios = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'documentWithCaptionMessage']

export const contenidoDe = (mensaje) => {
  let contenido = mensaje ?? {}
  for (let clave; (clave = envoltorios.find((e) => contenido[e]));) contenido = contenido[clave].message ?? {}
  return contenido
}

export const textoDe = (mensaje) => {
  const c = contenidoDe(mensaje)
  return (
    c.conversation ??
    c.extendedTextMessage?.text ??
    c.imageMessage?.caption ??
    c.buttonsResponseMessage?.selectedDisplayText ??
    ''
  )
}

export const adjuntoDe = (mensaje) => {
  const c = contenidoDe(mensaje)
  if (c.imageMessage)
    return {
      tipo: 'imagen',
      mime: (c.imageMessage.mimetype ?? 'image/jpeg').split(';')[0],
      miniatura: c.imageMessage.jpegThumbnail,
    }
  if (c.audioMessage) return { tipo: 'audio', mime: (c.audioMessage.mimetype ?? 'audio/ogg').split(';')[0] }
  return null
}

export const fotoParaEnviar = (foto) => {
  const datos = /^data:image\/(?:png|jpeg|webp);base64,(.+)$/.exec(foto ?? '')
  if (datos) return Buffer.from(datos[1], 'base64')
  return /^https:\/\//.test(foto ?? '') ? { url: foto } : null
}

export function crearAgrupador(espera, alCompletar) {
  const pendientes = new Map()
  return {
    sumar(clave, { texto, adjunto, ...resto }) {
      const previo = pendientes.get(clave)
      clearTimeout(previo?.reloj)
      const junto = {
        ...previo?.datos,
        ...resto,
        texto: [previo?.datos.texto, texto].filter(Boolean).join('\n'),
        adjunto: adjunto ?? previo?.datos.adjunto ?? null,
      }
      const reloj = setTimeout(() => {
        pendientes.delete(clave)
        alCompletar(junto)
      }, espera)
      pendientes.set(clave, { datos: junto, reloj })
    },
  }
}

export function crearTurnos() {
  const enCurso = new Map()
  return (clave, tarea) => {
    const siguiente = (enCurso.get(clave) ?? Promise.resolve()).then(tarea)
    const cola = siguiente
      .catch(() => {})
      .finally(() => {
        if (enCurso.get(clave) === cola) enCurso.delete(clave)
      })
    enCurso.set(clave, cola)
    return siguiente
  }
}
