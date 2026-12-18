const elementos = (xml, nombre) => {
  const patron = new RegExp(
    `<(?:[\\w.-]+:)?${nombre}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${nombre}>)`,
    'g',
  )
  return [...(xml ?? '').matchAll(patron)].map((m) => ({ atributos: m[1], cuerpo: m[2] ?? '' }))
}

const atributo = (atributos, nombre) =>
  atributos?.match(new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${nombre}="([^"]*)"`))?.[1] ?? null

const numero = (xml, nombre) => {
  const valor = Number(elementos(xml, nombre)[0]?.cuerpo)
  return Number.isInteger(valor) ? valor : null
}

const resolver = (carpeta, destino) => {
  let ruta = destino
  try {
    ruta = decodeURIComponent(destino)
  } catch {
    ruta = destino
  }
  const salida = []
  for (const parte of (ruta.startsWith('/') ? ruta.slice(1) : carpeta + ruta).split('/')) {
    if (parte === '..') salida.pop()
    else if (parte && parte !== '.') salida.push(parte)
  }
  return salida.join('/')
}

const relaciones = (leer, ruta) => {
  const corte = ruta.lastIndexOf('/') + 1
  const carpeta = ruta.slice(0, corte)
  const mapa = new Map()
  for (const { atributos } of elementos(leer(`${carpeta}_rels/${ruta.slice(corte)}.rels`), 'Relationship')) {
    const id = atributo(atributos, 'Id')
    const destino = atributo(atributos, 'Target')
    if (id && destino && atributo(atributos, 'TargetMode') !== 'External') mapa.set(id, resolver(carpeta, destino))
  }
  return mapa
}

const columnaDe = (letras) =>
  [...letras.toUpperCase()].reduce((total, letra) => total * 26 + letra.charCodeAt(0) - 64, 0) - 1

const ANCLAS = ['twoCellAnchor', 'oneCellAnchor']

function sobreCeldas(leer, xmlHoja, relHoja) {
  const fotos = []
  for (const { atributos } of elementos(xmlHoja, 'drawing')) {
    const rutaDibujo = relHoja.get(atributo(atributos, 'id'))
    if (!rutaDibujo) continue
    const xmlDibujo = leer(rutaDibujo)
    const relDibujo = relaciones(leer, rutaDibujo)
    for (const ancla of ANCLAS.flatMap((nombre) => elementos(xmlDibujo, nombre))) {
      const desde = elementos(ancla.cuerpo, 'from')[0]?.cuerpo
      const fila = numero(desde, 'row')
      if (fila === null) continue
      const columna = numero(desde, 'col') ?? 0
      for (const blip of elementos(ancla.cuerpo, 'blip')) {
        const ruta = relDibujo.get(atributo(blip.atributos, 'embed'))
        if (ruta) fotos.push({ fila: fila + 1, columna, ruta })
      }
    }
  }
  return fotos
}

function dentroDeCeldas(leer, xmlHoja) {
  const celdas = elementos(xmlHoja, 'c')
    .map((c) => ({ ref: atributo(c.atributos, 'r'), vm: Number(atributo(c.atributos, 'vm')) }))
    .filter((c) => c.ref && c.vm > 0)
  if (celdas.length === 0) return []

  const metadatos = leer('xl/metadata.xml')
  const valores = elementos(elementos(metadatos, 'valueMetadata')[0]?.cuerpo, 'bk')
  const futuros = elementos(
    elementos(metadatos, 'futureMetadata').find((f) => atributo(f.atributos, 'name') === 'XLRICHVALUE')?.cuerpo,
    'bk',
  )
  const estructuras = elementos(leer('xl/richData/rdrichvaluestructure.xml'), 's').map((s) =>
    elementos(s.cuerpo, 'k').map((k) => atributo(k.atributos, 'n')),
  )
  const ricos = elementos(leer('xl/richData/rdrichvalue.xml'), 'rv')
  const enlaces = elementos(leer('xl/richData/richValueRel.xml'), 'rel').map((r) => atributo(r.atributos, 'id'))
  const relRicos = relaciones(leer, 'xl/richData/richValueRel.xml')

  const fotos = []
  for (const { ref, vm } of celdas) {
    const indiceFuturo = Number(atributo(elementos(valores[vm - 1]?.cuerpo, 'rc')[0]?.atributos, 'v'))
    const indiceRico = Number(atributo(elementos(futuros[indiceFuturo]?.cuerpo, 'rvb')[0]?.atributos, 'i'))
    const rico = ricos[indiceRico]
    if (!rico) continue
    const claves = estructuras[Number(atributo(rico.atributos, 's'))] ?? []
    const posicion = claves.indexOf('_rvRel:LocalImageIdentifier')
    if (posicion === -1) continue
    const enlace = enlaces[Number(elementos(rico.cuerpo, 'v')[posicion]?.cuerpo)]
    const ruta = relRicos.get(enlace)
    const partes = ref.match(/^\$?([A-Z]+)\$?(\d+)$/i)
    if (ruta && partes) fotos.push({ fila: Number(partes[2]), columna: columnaDe(partes[1]), ruta })
  }
  return fotos
}

export function ubicarFotos(leer, hoja = 0) {
  const libro = 'xl/workbook.xml'
  const rutaHoja = relaciones(leer, libro).get(atributo(elementos(leer(libro), 'sheet')[hoja]?.atributos, 'id'))
  if (!rutaHoja) return []
  const xmlHoja = leer(rutaHoja)
  const todas = [...sobreCeldas(leer, xmlHoja, relaciones(leer, rutaHoja)), ...dentroDeCeldas(leer, xmlHoja)]
  const vistas = new Set()
  return todas
    .sort((a, b) => a.fila - b.fila || a.columna - b.columna)
    .filter((f) => {
      const clave = `${f.fila}|${f.ruta}`
      if (vistas.has(clave)) return false
      vistas.add(clave)
      return true
    })
}
