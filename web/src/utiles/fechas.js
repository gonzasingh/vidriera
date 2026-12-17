export const aFecha = (valor) => {
  if (!valor) return null
  if (typeof valor.toDate === 'function') return valor.toDate()
  if (valor instanceof Date) return valor
  if (typeof valor === 'number') return new Date(valor)
  return null
}

const dosCifras = (n) => String(n).padStart(2, '0')

export const formatearFecha = (valor) => {
  const fecha = aFecha(valor)
  return fecha ? fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'
}

export const formatearFechaCorta = (valor) => {
  const fecha = aFecha(valor)
  return fecha ? `${dosCifras(fecha.getDate())}/${dosCifras(fecha.getMonth() + 1)}` : '—'
}

export const formatearHora = (valor) => {
  const fecha = aFecha(valor)
  return fecha ? `${dosCifras(fecha.getHours())}:${dosCifras(fecha.getMinutes())}` : ''
}

export const inicioSemana = (valor = new Date()) => {
  const fecha = aFecha(valor) ?? new Date()
  const lunes = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())
  lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7))
  return lunes
}

export const claveSemana = (valor) => inicioSemana(valor).getTime()

export const rangoSemana = (valor) => {
  const lunes = inicioSemana(valor)
  const domingo = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6)
  return `Semana del ${formatearFechaCorta(lunes)} al ${formatearFecha(domingo)}`
}

export const aInputFecha = (valor) => {
  const fecha = aFecha(valor) ?? new Date()
  return `${fecha.getFullYear()}-${dosCifras(fecha.getMonth() + 1)}-${dosCifras(fecha.getDate())}`
}

export const desdeInputFecha = (texto) => {
  const [anio, mes, dia] = texto.split('-').map(Number)
  return new Date(anio, mes - 1, dia, 12)
}
