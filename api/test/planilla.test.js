import assert from 'node:assert/strict'
import test from 'node:test'
import { aNumero, filasParaExportar, leerCsv, leerPlanilla } from '../../compartido/planilla.js'

const CATEGORIAS = [
  { id: 'abrigos', nombre: 'Abrigos' },
  { id: 'remeras', nombre: 'Remeras' },
]
const PRODUCTOS = [
  {
    id: '1',
    name: 'Campera oversize',
    category: 'abrigos',
    price: 89000,
    stock: 4,
    options: [
      { id: 'talle', label: 'Talle', choices: ['S', 'M'] },
      { id: 'aroma', label: 'Aroma', choices: ['Coco'] },
    ],
  },
  { id: '2', name: 'Remera básica', category: 'remeras', price: 12000, stock: 40, options: [] },
]

test('lee números como los escribe un comercio argentino', () => {
  assert.equal(aNumero('$ 12.500'), 12500)
  assert.equal(aNumero('12.500,50'), 12500.5)
  assert.equal(aNumero('12,5'), 12.5)
  assert.equal(aNumero('12,500.75'), 12500.75)
  assert.equal(aNumero(9900), 9900)
  assert.equal(aNumero(''), null)
  assert.ok(Number.isNaN(aNumero('consultar')))
})

test('crea productos nuevos con todos sus datos y crea la categoría que falta', () => {
  const r = leerPlanilla(
    [
      ['Lista de precios'],
      [
        'Nombre',
        'Categoría',
        'Precio al público',
        'Precio de promoción',
        'Precio de costo ($)',
        'Stock',
        'Descripción',
        'Características',
        'Talles',
        'Colores',
        'Otras opciones',
        'Proveedor',
      ],
      [
        'Buzo frisa',
        'Buzos',
        '$ 54.000',
        45000,
        30000,
        10,
        'Frisa peinada',
        'Capucha doble; Bolsillo canguro',
        'S, M, L',
        'Gris, Negro',
        'Estampa: Lisa, Logo',
        'Juan',
      ],
      [],
      ['Remera lisa', 'remeras', 15000, '', '', '', '', '', '', '', '', ''],
    ],
    { productos: PRODUCTOS, categorias: CATEGORIAS },
  )
  assert.deepEqual(r.errores, [])
  assert.deepEqual(r.ignoradas, ['Proveedor'])
  assert.deepEqual(r.categoriasNuevas, [{ id: 'buzos', nombre: 'Buzos' }])
  const [buzo, remera] = r.filas
  assert.equal(buzo.fila, 3)
  assert.equal(buzo.accion, 'crear')
  assert.equal(buzo.costo, 30000)
  assert.deepEqual(buzo.campos, {
    name: 'Buzo frisa',
    category: 'buzos',
    price: 54000,
    promo: 45000,
    stock: 10,
    description: 'Frisa peinada',
    presentation: '',
    container: '',
    features: ['Capucha doble', 'Bolsillo canguro'],
    tags: [],
    options: [
      { id: 'talle', label: 'Talle', choices: ['S', 'M', 'L'] },
      { id: 'color', label: 'Color', choices: ['Gris', 'Negro'] },
      { id: 'estampa', label: 'Estampa', choices: ['Lisa', 'Logo'] },
    ],
  })
  assert.equal(remera.campos.promo, null)
  assert.equal(remera.campos.stock, 0)
  assert.equal(remera.campos.category, 'remeras')
})

test('actualiza por código o por nombre y solo toca las columnas que trae la planilla', () => {
  const r = leerPlanilla(
    [
      ['Código', 'Nombre', 'Precio', 'Talles'],
      ['1', 'Campera oversize', 85000, 'S, M, L, XL'],
      ['', 'remera basica', 13000, ''],
    ],
    { productos: PRODUCTOS, categorias: CATEGORIAS },
  )
  assert.deepEqual(r.errores, [])
  assert.deepEqual(
    r.filas.map((f) => [f.accion, f.id]),
    [
      ['actualizar', '1'],
      ['actualizar', '2'],
    ],
  )
  assert.deepEqual(r.filas[0].campos, {
    price: 85000,
    options: [
      { id: 'talle', label: 'Talle', choices: ['S', 'M', 'L', 'XL'] },
      { id: 'aroma', label: 'Aroma', choices: ['Coco'] },
    ],
  })
  assert.equal(r.filas[0].costo, null)
  assert.equal('stock' in r.filas[0].campos, false)
  assert.deepEqual(r.filas[1].campos, { price: 13000 })
})

test('marca cada fila con error y sigue con las demás', () => {
  const r = leerPlanilla(
    [
      ['Código', 'Nombre', 'Categoría', 'Precio al público', 'Precio de promoción'],
      ['', 'Sin precio', 'Abrigos', '', ''],
      ['', 'Promo cara', 'Abrigos', 1000, 1500],
      ['99', 'Fantasma', 'Abrigos', 1000, ''],
      ['', 'Gorra', 'Accesorios', 'a consultar', ''],
      ['', 'Gorra', 'Accesorios', 5000, ''],
      ['', 'gorra', 'Accesorios', 5000, ''],
    ],
    { productos: PRODUCTOS, categorias: CATEGORIAS },
  )
  assert.deepEqual(
    r.errores.map((e) => e.fila),
    [2, 3, 4, 5, 7],
  )
  assert.match(r.errores[0].mensaje, /Falta el precio/)
  assert.match(r.errores[1].mensaje, /menor al precio/)
  assert.match(r.errores[2].mensaje, /código 99/)
  assert.match(r.errores[3].mensaje, /no es un número/)
  assert.match(r.errores[4].mensaje, /fila 6/)
  assert.deepEqual(r.categoriasNuevas, [{ id: 'accesorios', nombre: 'Accesorios' }])
  assert.equal(r.filas.length, 1)
})

test('no pasa del máximo de categorías', () => {
  const r = leerPlanilla(
    [
      ['Nombre', 'Categoría', 'Precio'],
      ['Gorra', 'Accesorios', 5000],
      ['Medias', 'Medias', 2000],
    ],
    { productos: [], categorias: CATEGORIAS, maxCategorias: 3 },
  )
  assert.equal(r.filas.length, 1)
  assert.match(r.errores[0].mensaje, /máximo/)
})

test('avisa si no encuentra los títulos', () => {
  assert.match(leerPlanilla([['hola'], ['chau']]).error, /títulos/)
  assert.match(leerPlanilla([['Precio', 'Stock']]).error, /Nombre/)
})

test('la planilla descargada se vuelve a subir sin cambios', () => {
  const productos = [
    {
      ...PRODUCTOS[0],
      promo: 80000,
      cost: 47000,
      features: ['Bolsillos'],
      tags: ['beige'],
      options: [{ id: 'color', label: 'Color', choices: ['Gris'] }, ...PRODUCTOS[0].options],
    },
  ]
  const filas = filasParaExportar(productos, (id) => CATEGORIAS.find((c) => c.id === id)?.nombre)
  assert.equal(filas[1][filas[0].indexOf('Otras opciones')], 'Aroma: Coco')
  const r = leerPlanilla(filas, { productos, categorias: CATEGORIAS })
  assert.deepEqual(r.errores, [])
  assert.deepEqual(r.filas, [])
  assert.equal(r.sinCambios, 1)
  filas[1][filas[0].indexOf('Precio de promoción')] = 75000
  filas[1][filas[0].indexOf('Precio de costo')] = 47000
  const cambio = leerPlanilla(filas, { productos, categorias: CATEGORIAS })
  assert.deepEqual(cambio.filas[0].campos, { promo: 75000 })
  assert.equal(cambio.filas[0].costo, null)
})

test('lee CSV de Excel en castellano, con punto y coma y comillas', () => {
  const filas = leerCsv(
    '\uFEFFNombre;Categoría;Precio al público;Descripción\r\n"Buzo; frisa";Buzos;54.000;"Dice ""hola""\ny sigue"\r\n',
  )
  assert.deepEqual(filas, [
    ['Nombre', 'Categoría', 'Precio al público', 'Descripción'],
    ['Buzo; frisa', 'Buzos', '54.000', 'Dice "hola"\ny sigue'],
  ])
  assert.deepEqual(leerCsv('Nombre,Precio\nGorra,5000'), [
    ['Nombre', 'Precio'],
    ['Gorra', '5000'],
  ])
})
