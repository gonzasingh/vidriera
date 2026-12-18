import { strFromU8, unzipSync } from 'fflate'
import { ubicarFotos } from '../../../compartido/fotosExcel.js'

export const MAX_FOTOS = 4

const TIPOS = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
}

const NECESARIOS = /^xl\/(workbook\.xml|_rels\/|worksheets\/|drawings\/|media\/|metadata\.xml|richData\/)/

export async function fotosDelExcel(archivo) {
  const contenido = unzipSync(new Uint8Array(await archivo.arrayBuffer()), {
    filter: (f) => NECESARIOS.test(f.name),
  })
  const textos = new Map()
  const leer = (ruta) => {
    if (!textos.has(ruta)) textos.set(ruta, contenido[ruta] ? strFromU8(contenido[ruta]) : null)
    return textos.get(ruta)
  }

  const porFila = new Map()
  let omitidas = 0
  for (const { fila, ruta } of ubicarFotos(leer)) {
    const tipo = TIPOS[ruta.split('.').pop().toLowerCase()]
    if (!tipo || !contenido[ruta]) {
      omitidas += 1
      continue
    }
    const fotos = porFila.get(fila) ?? []
    if (fotos.length >= MAX_FOTOS) continue
    fotos.push({ blob: new Blob([contenido[ruta]], { type: tipo }) })
    porFila.set(fila, fotos)
  }
  return { porFila, omitidas }
}
