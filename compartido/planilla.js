import { enPromo } from './precios.js'

export const MAX_FILAS = 1000

export const COLUMNAS = [
  {
    clave: 'id',
    titulo: 'Código',
    nombres: ['codigo', 'cod', 'id'],
    ancho: 9,
    ayuda: 'Lo completa Vidriera. En los productos nuevos dejalo vacío; en los que ya existen no lo cambies.',
  },
  { clave: 'name', titulo: 'Nombre', nombres: ['nombre', 'producto', 'articulo'], ancho: 30, ayuda: 'Obligatorio.' },
  {
    clave: 'category',
    titulo: 'Categoría',
    nombres: ['categoria', 'rubro'],
    ancho: 16,
    ayuda: 'Obligatoria. Si todavía no existe en tu tienda, se crea.',
  },
  {
    clave: 'price',
    titulo: 'Precio al público',
    nombres: ['precio al publico', 'precio', 'precio de venta', 'precio publico', 'precio venta', 'precio de lista'],
    ancho: 15,
    ayuda: 'Obligatorio. Solo el número, sin el signo $.',
  },
  {
    clave: 'promo',
    titulo: 'Precio de promoción',
    nombres: [
      'precio de promocion',
      'precio promocion',
      'precio promocional',
      'promocional',
      'promocion',
      'promo',
      'precio promo',
      'oferta',
      'precio de oferta',
      'precio oferta',
      'precio con descuento',
      'precio rebajado',
    ],
    ancho: 15,
    ayuda: 'Opcional. Tiene que ser menor al precio al público. La tienda muestra el de antes tachado.',
  },
  {
    clave: 'cost',
    titulo: 'Precio de costo',
    nombres: ['precio de costo', 'costo', 'precio costo'],
    ancho: 15,
    ayuda: 'Opcional. Solo lo ves vos.',
  },
  {
    clave: 'priceX10',
    titulo: 'Precio por mayor',
    nombres: ['precio por mayor', 'por mayor', 'mayorista', 'precio mayorista'],
    ancho: 15,
    ayuda: 'Opcional. Precio de cada unidad cuando se llevan las que pusiste en Mi tienda.',
  },
  {
    clave: 'stock',
    titulo: 'Stock',
    nombres: ['stock', 'unidades', 'cantidad', 'unidades en stock'],
    ancho: 9,
    ayuda: 'Unidades disponibles. Vacío cuenta como 0.',
  },
  {
    clave: 'description',
    titulo: 'Descripción',
    nombres: ['descripcion', 'detalle', 'detalles'],
    ancho: 40,
    ayuda: 'Opcional. Hasta 1200 letras.',
  },
  {
    clave: 'features',
    titulo: 'Características',
    nombres: ['caracteristicas', 'caracteristica'],
    ancho: 34,
    ayuda: 'Opcional. Separadas por punto y coma o una por renglón: Algodón peinado; Cuello redondo.',
  },
  {
    clave: 'talles',
    titulo: 'Talles',
    nombres: ['talles', 'talle'],
    ancho: 16,
    ayuda: 'Opcional. Separados por coma: S, M, L, XL. Quien compra elige uno.',
  },
  {
    clave: 'colores',
    titulo: 'Colores',
    nombres: ['colores', 'color'],
    ancho: 18,
    ayuda: 'Opcional. Separados por coma: Negro, Blanco. Quien compra elige uno.',
  },
  {
    clave: 'options',
    titulo: 'Otras opciones',
    nombres: ['otras opciones', 'opciones', 'variantes'],
    ancho: 28,
    ayuda:
      'Opcional. Nombre, dos puntos y valores; varias separadas por |: Aroma: Vainilla, Coco | Tamaño: Chico, Grande.',
  },
  {
    clave: 'presentation',
    titulo: 'Presentación',
    nombres: ['presentacion'],
    ancho: 14,
    ayuda: 'Opcional. 50 cc, 90 g.',
  },
  { clave: 'container', titulo: 'Envase', nombres: ['envase'], ancho: 14, ayuda: 'Opcional.' },
  {
    clave: 'tags',
    titulo: 'Palabras clave',
    nombres: ['palabras clave', 'etiquetas', 'tags'],
    ancho: 26,
    ayuda: 'Opcional. Separadas por coma. No se muestran: las usan el buscador y el agente.',
  },
  {
    clave: 'foto',
    titulo: 'Foto',
    nombres: ['foto', 'fotos', 'imagen', 'imagenes', 'foto del producto'],
    ancho: 14,
    ayuda:
      'Opcional. Pegá la foto adentro de la fila del producto (en Excel: Insertar › Imágenes). Hasta 4 por producto. Si el producto ya tiene fotos, se conservan.',
  },
]

const SOLO_AL_SUBIR = [{ clave: 'order', titulo: 'Orden', nombres: ['orden', 'posicion', 'nro de orden'] }]
const SIN_DATOS = new Set(['foto'])

const VACIOS = {
  description: '',
  presentation: '',
  container: '',
  features: [],
  tags: [],
  options: [],
  promo: null,
  priceX10: null,
}

const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export const QUE_CAMBIA = {
  name: 'nombre',
  category: 'categoría',
  price: 'precio',
  promo: 'promoción',
  priceX10: 'precio por mayor',
  stock: 'stock',
  description: 'descripción',
  features: 'características',
  options: 'opciones',
  presentation: 'presentación',
  container: 'envase',
  tags: 'palabras clave',
}

const LIMITES = { name: 120, description: 1200, presentation: 60, container: 80 }
const MAX_OPCIONES = 5

export const normalizar = (texto = '') =>
  String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const claveDeTitulo = (titulo) => {
  const t = normalizar(titulo)
  if (!t) return null
  if (t.startsWith('precio desde')) return 'priceX10'
  return [...COLUMNAS, ...SOLO_AL_SUBIR].find((c) => c.nombres.includes(t))?.clave ?? null
}

const texto = (valor) => {
  if (valor === null || valor === undefined) return ''
  if (valor instanceof Date) return ''
  return String(valor).trim()
}

export const aNumero = (valor) => {
  if (valor === null || valor === undefined || valor === '') return null
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN
  let t = String(valor).replace(/\$|ars|\s/gi, '')
  if (t === '') return null
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '')
  else t = t.replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

const lista = (valor, separador) => [
  ...new Set(
    texto(valor)
      .split(separador)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
]

const leerOpciones = (valor) => {
  const grupos = lista(valor, /\||\r?\n|;/)
  return grupos.map((grupo) => {
    const corte = grupo.indexOf(':')
    if (corte <= 0) throw new Error('Escribí las opciones así: Aroma: Vainilla, Coco | Tamaño: Chico, Grande')
    const label = grupo
      .slice(0, corte)
      .replace(/\s*\(\s*\d+\s*\)\s*$/, '')
      .trim()
      .slice(0, 30)
    if (!label) throw new Error('Escribí las opciones así: Aroma: Vainilla, Coco | Tamaño: Chico, Grande')
    const choices = lista(grupo.slice(corte + 1), ',')
    if (choices.length === 0) throw new Error(`La opción ${label} no tiene valores`)
    return { id: label.toLowerCase(), label, choices }
  })
}

const opcionFija = (label, valor) => {
  const choices = lista(valor, /[,;|\n]/)
  return choices.length > 0 ? [{ id: label.toLowerCase(), label, choices }] : []
}

const FIJAS = { Talle: ['talle', 'talles'], Color: ['color', 'colores'] }
const esFija = (opcion, label) => FIJAS[label].includes(normalizar(opcion.label))
const esOtra = (opcion) => !esFija(opcion, 'Talle') && !esFija(opcion, 'Color')

const armarOpciones = (presentes, celdas, actuales = []) => {
  const tocaTalle = presentes.has('talles')
  const tocaColor = presentes.has('colores')
  const tocaOtras = presentes.has('options')
  if (!tocaTalle && !tocaColor && !tocaOtras) return null
  const leidas = tocaOtras ? leerOpciones(celdas.options) : null
  const desde = leidas ?? actuales
  const talle = tocaTalle ? opcionFija('Talle', celdas.talles) : desde.filter((o) => esFija(o, 'Talle'))
  const color = tocaColor ? opcionFija('Color', celdas.colores) : desde.filter((o) => esFija(o, 'Color'))
  const otras = desde.filter(esOtra)
  const lugar = (o) => {
    const i = actuales.findIndex((a) => a.label.trim().toLowerCase() === o.label.trim().toLowerCase())
    return i === -1 ? Infinity : i
  }
  const todas = [...talle, ...color, ...otras].sort((a, b) => lugar(a) - lugar(b))
  if (todas.length > MAX_OPCIONES) throw new Error(`Puede tener hasta ${MAX_OPCIONES} opciones para elegir`)
  return todas
}

const buscarEncabezado = (filas) => {
  for (let i = 0; i < Math.min(filas.length, 15); i += 1) {
    const claves = (filas[i] ?? []).map(claveDeTitulo)
    if (claves.filter(Boolean).length >= 2) return { indice: i, claves }
  }
  return null
}

const esTotal = (nombre) => /^(sub)?total(es)?( general)?$/.test(normalizar(nombre))

const conMayuscula = (nombre) =>
  nombre === nombre.toLowerCase() ? nombre.charAt(0).toUpperCase() + nombre.slice(1) : nombre

const EN_CARACTERISTICAS = [
  ['presentation', /^presentaci[oó]n\s*:\s*(.+)$/i],
  ['container', /^envase\s*:\s*(.+)$/i],
]

export const idDeCategoria = (nombre, existentes) => {
  const base = normalizar(nombre).replace(/ /g, '-').slice(0, 40) || 'categoria'
  let id = base
  for (let n = 2; existentes.some((c) => c.id === id); n += 1) id = `${base}-${n}`
  return id
}

export function leerPlanilla(
  filas,
  { productos = [], categorias = [], maxCategorias = 10, filasConFoto = new Set() } = {},
) {
  const encabezado = buscarEncabezado(filas)
  if (!encabezado) {
    return {
      error:
        'No encontramos los títulos de las columnas. La primera fila tiene que decir Nombre, Categoría, Precio al público, etc.',
    }
  }
  const { indice, claves } = encabezado
  const presentes = new Set(claves.filter(Boolean))
  const repetida = claves.find((c, i) => c && !SIN_DATOS.has(c) && claves.indexOf(c) !== i)
  if (repetida) {
    const titulo = [...COLUMNAS, ...SOLO_AL_SUBIR].find((c) => c.clave === repetida).titulo
    return { error: `La columna ${titulo} aparece dos veces. Dejá una sola.` }
  }
  if (!presentes.has('name') && !presentes.has('id')) {
    return { error: 'Falta la columna Nombre.' }
  }
  const ignoradas = (filas[indice] ?? []).filter((t, i) => texto(t) && !claves[i]).map(texto)

  const porId = new Map(productos.map((p) => [String(p.id), p]))
  const porNombre = new Map(productos.map((p) => [normalizar(p.name), p]))
  const todas = [...categorias]
  const categoriasNuevas = []
  const vistas = new Map()
  const resultado = []
  const errores = []
  let sinCambios = 0
  let fotosConservadas = 0

  const cuerpo = filas.slice(indice + 1)
  if (cuerpo.length > MAX_FILAS) {
    return { error: `La planilla tiene ${cuerpo.length} filas. Se pueden cargar hasta ${MAX_FILAS} por vez.` }
  }

  cuerpo.forEach((fila, n) => {
    const numero = indice + n + 2
    const celdas = {}
    claves.forEach((clave, i) => {
      if (clave && !SIN_DATOS.has(clave)) celdas[clave] = fila?.[i] ?? null
    })
    if (Object.entries(celdas).every(([k, v]) => k === 'order' || texto(v) === '')) return
    if (!texto(celdas.id) && esTotal(texto(celdas.name)) && !texto(celdas.category)) return

    try {
      const codigo = texto(celdas.id)
      const nombre = texto(celdas.name)
      let existente = null
      if (codigo) {
        existente = porId.get(codigo)
        if (!existente)
          throw new Error(`No hay ningún producto con el código ${codigo}. Borrá el código para cargarlo como nuevo`)
      } else if (nombre) {
        existente = porNombre.get(normalizar(nombre)) ?? null
      }
      const clave = existente ? `id:${existente.id}` : `nombre:${normalizar(nombre)}`
      if (vistas.has(clave)) throw new Error(`Repite el producto de la fila ${vistas.get(clave)}`)

      const campos = {}
      const crear = !existente
      let nuevaCategoria = null

      if (presentes.has('name') || crear) {
        if (!nombre) throw new Error('Falta el nombre')
        if (nombre.length > LIMITES.name) throw new Error(`El nombre tiene más de ${LIMITES.name} letras`)
        if (crear || normalizar(nombre) !== normalizar(existente.name)) campos.name = nombre
      }

      if (presentes.has('category') || crear) {
        const nombreCategoria = texto(celdas.category)
        if (!nombreCategoria) throw new Error('Falta la categoría')
        let categoria = todas.find(
          (c) => normalizar(c.nombre) === normalizar(nombreCategoria) || c.id === nombreCategoria,
        )
        if (!categoria) {
          if (todas.length >= maxCategorias) {
            throw new Error(
              `No se puede crear la categoría ${conMayuscula(nombreCategoria)}: ya hay ${maxCategorias}, que es el máximo`,
            )
          }
          categoria = { id: idDeCategoria(nombreCategoria, todas), nombre: conMayuscula(nombreCategoria).slice(0, 40) }
          nuevaCategoria = categoria
        }
        campos.category = categoria.id
      }

      const numeroDe = (claveColumna, etiqueta, { obligatorio = false } = {}) => {
        const valor = aNumero(celdas[claveColumna])
        if (valor === null) {
          if (obligatorio) throw new Error(`Falta el ${etiqueta}`)
          return null
        }
        if (Number.isNaN(valor)) throw new Error(`El ${etiqueta} no es un número: ${texto(celdas[claveColumna])}`)
        if (valor < 0) throw new Error(`El ${etiqueta} no puede ser negativo`)
        return Math.round(valor)
      }

      if (presentes.has('price') || crear) campos.price = numeroDe('price', 'precio al público', { obligatorio: true })
      if (presentes.has('promo')) {
        const promo = numeroDe('promo', 'precio de promoción')
        const precio = campos.price ?? existente?.price ?? 0
        if (promo && promo >= precio) throw new Error('El precio de promoción tiene que ser menor al precio al público')
        campos.promo = promo || null
      }
      if (presentes.has('priceX10')) campos.priceX10 = numeroDe('priceX10', 'precio por mayor') || null
      if (presentes.has('stock') || crear) campos.stock = numeroDe('stock', 'stock') ?? 0

      for (const [claveTexto, etiqueta] of [
        ['description', 'La descripción'],
        ['presentation', 'La presentación'],
        ['container', 'El envase'],
      ]) {
        if (!presentes.has(claveTexto) && !crear) continue
        const valor = texto(celdas[claveTexto])
        if (valor.length > LIMITES[claveTexto])
          throw new Error(`${etiqueta} tiene más de ${LIMITES[claveTexto]} letras`)
        campos[claveTexto] = valor
      }
      if (presentes.has('features') || crear) {
        const sacadas = {}
        campos.features = lista(celdas.features, /\r?\n|;|\|/)
          .filter((renglon) => {
            for (const [claveTexto, patron] of EN_CARACTERISTICAS) {
              const valor = renglon.match(patron)?.[1]?.trim()
              if (!valor || texto(celdas[claveTexto]) || sacadas[claveTexto]) continue
              sacadas[claveTexto] = valor
              return false
            }
            return true
          })
          .slice(0, 20)
        for (const [claveTexto, valor] of Object.entries(sacadas)) {
          if (valor.length > LIMITES[claveTexto])
            throw new Error(
              `${claveTexto === 'container' ? 'El envase' : 'La presentación'} tiene más de ${LIMITES[claveTexto]} letras`,
            )
          campos[claveTexto] = valor
        }
      }
      if (presentes.has('tags') || crear) campos.tags = lista(celdas.tags, /[,;\n]/).slice(0, 20)
      const opciones = armarOpciones(presentes, celdas, existente?.options)
      if (opciones) campos.options = opciones
      else if (crear) campos.options = []

      let costo = presentes.has('cost') ? (numeroDe('cost', 'precio de costo') ?? 0) : crear ? 0 : null
      const orden = presentes.has('order') ? aNumero(celdas.order) : null
      const yaTieneFotos = existente && (existente.fotos > 0 || Boolean(existente.img))
      const foto = filasConFoto.has(numero) && !yaTieneFotos
      if (filasConFoto.has(numero) && yaTieneFotos) fotosConservadas += 1

      if (existente) {
        Object.keys(campos).forEach((k) => igual(campos[k], existente[k] ?? VACIOS[k]) && delete campos[k])
        if (costo === (existente.cost ?? 0)) costo = null
        if (Object.keys(campos).length === 0 && costo === null && !foto) {
          vistas.set(clave, numero)
          sinCambios += 1
          return
        }
      }

      if (nuevaCategoria) {
        todas.push(nuevaCategoria)
        categoriasNuevas.push(nuevaCategoria)
      }
      vistas.set(clave, numero)
      resultado.push({
        fila: numero,
        accion: crear ? 'crear' : 'actualizar',
        id: existente?.id ?? null,
        campos,
        costo,
        foto,
        orden: crear && Number.isFinite(orden) ? orden : null,
      })
    } catch (e) {
      errores.push({ fila: numero, mensaje: e.message })
    }
  })

  return {
    filas: resultado,
    errores,
    sinCambios,
    fotosConservadas,
    ignoradas,
    categoriasNuevas,
    columnas: [...presentes],
  }
}

const unir = (valores, separador) => (valores?.length ? valores.join(separador) : null)

export function filasParaExportar(productos, nombreCategoria = (id) => id) {
  const fila = (p) => {
    const opciones = p.options ?? []
    const fija = (label) => opciones.find((o) => esFija(o, label))?.choices
    const otras = opciones.filter(esOtra)
    const valores = {
      id: String(p.id),
      name: p.name,
      category: nombreCategoria(p.category) || p.category || null,
      price: p.price ?? 0,
      promo: enPromo(p) ? p.promo : null,
      cost: p.cost || null,
      priceX10: p.priceX10 || null,
      stock: Math.max(0, p.stock ?? 0),
      description: p.description || null,
      features: unir(p.features, '; '),
      talles: unir(fija('Talle'), ', '),
      colores: unir(fija('Color'), ', '),
      options: unir(
        otras.map((o) => `${o.label}: ${o.choices.join(', ')}`),
        ' | ',
      ),
      presentation: p.presentation || null,
      container: p.container || null,
      tags: unir(p.tags, ', '),
    }
    return COLUMNAS.map((c) => valores[c.clave] ?? null)
  }
  return [COLUMNAS.map((c) => c.titulo), ...productos.map(fila)]
}

export function leerCsv(contenido) {
  const texto = contenido.replace(/^\uFEFF/, '')
  const primera = texto.split(/\r?\n/, 1)[0] ?? ''
  const separador = [';', ',', '\t'].sort((a, b) => primera.split(b).length - primera.split(a).length)[0]
  const filas = []
  let fila = []
  let celda = ''
  let comillas = false
  for (let i = 0; i < texto.length; i += 1) {
    const c = texto[i]
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') {
        celda += '"'
        i += 1
      } else if (c === '"') comillas = false
      else celda += c
    } else if (c === '"') comillas = true
    else if (c === separador) {
      fila.push(celda)
      celda = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i += 1
      fila.push(celda)
      filas.push(fila)
      fila = []
      celda = ''
    } else celda += c
  }
  if (celda !== '' || fila.length > 0) filas.push([...fila, celda])
  return filas
}
