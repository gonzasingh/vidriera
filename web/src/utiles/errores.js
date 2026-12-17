const CONOCIDOS = {
  'permission-denied': 'No tenés permiso para hacer eso.',
  unavailable: 'Sin conexión. Revisá internet y probá de nuevo.',
  'functions/unavailable': 'Sin conexión. Revisá internet y probá de nuevo.',
  'functions/internal': 'Algo falló de nuestro lado. Probá de nuevo en un rato.',
}

export const mensajeDeError = (error) => {
  if (CONOCIDOS[error?.code]) return CONOCIDOS[error.code]
  const mensaje = error?.message?.replace(/ \[\d{3}\]$/, '')
  return mensaje && !/^[A-Z_]+$/.test(mensaje) ? mensaje : 'Algo falló. Probá de nuevo.'
}
