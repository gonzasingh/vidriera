export const DIAS_PRUEBA = 30

export const PLANES = {
  basico: { nombre: 'Básico', precio: null, agente: false },
  pro: { nombre: 'Pro', precio: null, agente: true },
}

export const PLANES_VALIDOS = ['prueba', 'basico', 'pro']

const DIA = 86400000

export const enMs = (valor) => {
  if (valor == null) return null
  if (typeof valor === 'number') return valor
  if (valor instanceof Date) return valor.getTime()
  if (typeof valor.toMillis === 'function') return valor.toMillis()
  if (typeof valor.seconds === 'number') return valor.seconds * 1000
  return null
}

export const finDePrueba = (desde = Date.now()) => new Date(desde + DIAS_PRUEBA * DIA)

export const planDe = (tienda, ahora = Date.now()) => {
  const id = PLANES_VALIDOS.includes(tienda?.plan) ? tienda.plan : 'basico'
  if (id !== 'prueba') return { id, ...PLANES[id], prueba: false }
  const vence = enMs(tienda.pruebaHasta)
  const dias = vence === null ? null : Math.ceil((vence - ahora) / DIA)
  return { id, ...PLANES.pro, nombre: 'Prueba', prueba: true, vence, dias, vencida: dias !== null && dias <= 0 }
}

export const permite = (tienda, funcion) => Boolean(planDe(tienda)[funcion])

export const precioTexto = (precio) => (Number.isFinite(precio) ? `$${precio.toLocaleString('es-AR')}` : 'A consultar')
