import { precioDeVenta } from './precios.js'

const VACIAS = new Set([
  'de',
  'del',
  'la',
  'las',
  'el',
  'los',
  'un',
  'una',
  'unos',
  'unas',
  'con',
  'sin',
  'para',
  'por',
  'que',
  'en',
  'y',
  'o',
  'me',
  'tienen',
  'tenes',
  'tienes',
  'hay',
  'algo',
  'busco',
  'quiero',
  'parecido',
  'parecida',
  'similar',
  'color',
  'talle',
])

export const normalizar = (texto = '') =>
  String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const raiz = (palabra) =>
  palabra.length > 4
    ? palabra.replace(/(es|s)$/, '').replace(/[oa]$/, '')
    : palabra.length > 3
      ? palabra.replace(/s$/, '')
      : palabra

export const palabrasDe = (texto) =>
  normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !VACIAS.has(p))
    .map(raiz)

const contiene = (campo, palabra) => campo.some((p) => p === palabra || (palabra.length > 3 && p.startsWith(palabra)))

export function buscarProductos(
  productos,
  { consulta = '', categoria = '', precioMaximo = null } = {},
  nombreCategoria = () => '',
) {
  const palabras = palabrasDe(consulta)
  const enCategoria = normalizar(categoria)

  return productos
    .filter((p) => !precioMaximo || precioDeVenta(p) <= precioMaximo)
    .filter(
      (p) =>
        !enCategoria ||
        normalizar(p.category) === enCategoria ||
        normalizar(nombreCategoria(p.category)) === enCategoria,
    )
    .map((p) => {
      if (palabras.length === 0) return { producto: p, puntos: 1 }
      const campos = [
        [palabrasDe(p.name), 4],
        [palabrasDe(nombreCategoria(p.category)), 3],
        [(p.tags ?? []).flatMap(palabrasDe), 3],
        [(p.options ?? []).flatMap((o) => o.choices ?? []).flatMap(palabrasDe), 2],
        [palabrasDe(`${p.description ?? ''} ${p.presentation ?? ''} ${(p.features ?? []).join(' ')}`), 1],
      ]
      const puntos = palabras.reduce(
        (suma, palabra) => suma + Math.max(0, ...campos.map(([campo, peso]) => (contiene(campo, palabra) ? peso : 0))),
        0,
      )
      return { producto: p, puntos }
    })
    .filter((r) => r.puntos > 0)
    .sort(
      (a, b) =>
        Number(b.producto.stock > 0) - Number(a.producto.stock > 0) ||
        b.puntos - a.puntos ||
        (a.producto.order ?? 0) - (b.producto.order ?? 0),
    )
    .map((r) => r.producto)
}
