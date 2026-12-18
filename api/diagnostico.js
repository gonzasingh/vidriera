export const leerCuentaDeServicio = (texto) => {
  if (!texto) return { problema: 'Falta FIREBASE_SERVICE_ACCOUNT en Vercel' }
  try {
    const datos = JSON.parse(texto)
    if (!datos?.private_key || !datos?.client_email) throw new Error('incompleta')
    return { datos, proyecto: datos.project_id ?? '' }
  } catch {
    return { problema: 'FIREBASE_SERVICE_ACCOUNT está mal copiada: pegá el contenido completo del archivo .json' }
  }
}

export const compararProyectos = (servidor, web) =>
  servidor && web && servidor !== web
    ? `La clave del servidor es del proyecto ${servidor} y la web usa ${web}: bajá la clave de ${web}`
    : null

export const diagnosticar = (e, proyecto = '', cuenta = '') => {
  const texto = String(e?.message ?? '')
  const en = proyecto ? ` en ${proyecto}` : ''
  if (/default credentials|project id/i.test(texto)) return 'Falta FIREBASE_SERVICE_ACCOUNT en Vercel'
  if (e?.code === 5) return `No existe la base de Firestore${en}: creala en Firebase › Firestore Database`
  if (e?.code === 7 && /has not been used|is disabled|SERVICE_DISABLED/i.test(texto))
    return `Firestore no está activado${en}: creá la base en Firebase › Firestore Database`
  if (e?.code === 7)
    return `La cuenta ${cuenta || 'de servicio'} no tiene permiso${en}: en Google Cloud › IAM agregale el rol Firebase Admin`
  if (e?.code === 9) return `La base${en} está en modo Datastore: tiene que ser Firestore en modo nativo`
  if (e?.code === 16) return 'La clave de la cuenta de servicio no sirve: bajá una nueva'
  return `Firestore respondió con error ${e?.code ?? 'desconocido'}`
}

const ocultar = (texto) =>
  texto
    ? String(texto)
        .replace(/\d{7,}/g, (n) => `${n.slice(0, 2)}…${n.slice(-4)}`)
        .slice(0, 300)
    : null

const fecha = (t) => t?.toDate?.().toISOString() ?? null

export const resumirWhatsApp = (datos = {}, conectadas = null) => ({
  tiendasConectadas: conectadas,
  verificacionDelWebhook: datos.verificacion ?? null,
  ultimaVerificacion: fecha(datos.ultimaVerificacion),
  ultimoAvisoDeMeta: fecha(datos.ultimoAviso),
  ultimoMensaje: fecha(datos.ultimoMensaje),
  resultado: ocultar(datos.resultado),
  error: ocultar(datos.error),
  firmaInvalida: fecha(datos.firmaInvalida),
})
