import { nuevaTienda, categoriasDe } from '../../../compartido/tienda.js'
import { calcularPrecios } from '../../../compartido/precios.js'
import { ID_EJEMPLO } from '../modo'
import buzoDelMonte from './fotos/buzo-del-monte.webp'
import buzoDeportivo from './fotos/buzo-deportivo.webp'
import camperaOversize from './fotos/campera-oversize.webp'
import camperaRompevientos from './fotos/campera-rompevientos.webp'
import camperaRunning from './fotos/campera-running.webp'
import gorra from './fotos/gorra.webp'
import pantalonDeportivo from './fotos/pantalon-deportivo.webp'
import remeraTecnica from './fotos/remera-tecnica.webp'

const DIA = 86400000
const HORA = 3600000

export const CUENTAS = [
  { uid: 'maestra', rol: 'admin', email: 'admin@tiendas.local', password: 'demo1234' },
  { uid: 'duenio', rol: 'dueño', email: 'algarrobo@tiendas.local', password: 'demo1234' },
]

const talles = (...choices) => ({ id: 'talle', label: 'Talle', choices })
const colores = (...choices) => ({ id: 'color', label: 'Color', choices })
const prod = (id, name, category, price, stock, img, resto = {}) => ({
  id,
  name,
  category,
  price,
  stock,
  img,
  priceX10: null,
  options: [talles('S', 'M', 'L', 'XL')],
  tags: [],
  features: [],
  description: '',
  presentation: '',
  container: '',
  order: Number(id),
  fotos: 0,
  ...resto,
})

const PRODUCTOS = [
  prod('2', 'Campera rompevientos', 'camperas', 68000, 7, camperaRompevientos, {
    order: 1,
    tags: ['azul', 'nylon', 'capucha', 'running', 'deportiva', 'impermeable'],
    description:
      'Nylon liviano en dos tonos de azul. Corta el viento y la llovizna, y se guarda en su propio bolsillo.',
    features: ['Capucha con cordón', 'Bolsillos con cierre', 'Puños elastizados'],
  }),
  prod('4', 'Buzo deportivo', 'buzos', 54000, 18, buzoDeportivo, {
    order: 2,
    tags: ['azul', 'gris', 'capucha', 'hoodie', 'frisa', 'canguro'],
    description: 'Frisa peinada por dentro, capucha doble y bolsillo canguro. Puño con pasadedo.',
    options: [colores('Azul', 'Gris'), talles('S', 'M', 'L', 'XL')],
  }),
  prod('6', 'Remera técnica', 'remeras', 28000, 48, remeraTecnica, {
    order: 3,
    priceX10: 21000,
    tags: ['azul', 'gris', 'negra', 'dry fit', 'running', 'deportiva', 'lisa'],
    description: 'Tela de secado rápido que no se pega al cuerpo. Costuras planas para que no rocen.',
    options: [colores('Azul', 'Gris', 'Negro'), talles('S', 'M', 'L', 'XL')],
  }),
  prod('8', 'Pantalón deportivo', 'pantalones', 46000, 15, pantalonDeportivo, {
    order: 4,
    tags: ['negro', 'jogger', 'jogging', 'frisa', 'cierre'],
    description: 'Cintura ancha con cordón, bolsillos con cierre y puño en el tobillo.',
  }),
  prod('1', 'Campera oversize', 'camperas', 89000, 12, camperaOversize, {
    order: 5,
    tags: ['camel', 'beige', 'gamuza', 'corderito', 'oversize'],
    description: 'Gamuza sintética con cuello de corderito. Calce amplio para usar arriba de un buzo.',
    features: ['Dos bolsillos con solapa', 'Cierre metálico', 'Interior de corderito'],
  }),
  prod('3', 'Campera running', 'camperas', 72000, 3, camperaRunning, {
    order: 6,
    tags: ['azul', 'negra', 'reflectiva', 'rompevientos', 'running', 'deportiva'],
    description: 'Rompevientos con vivos reflectivos para salir a correr de noche.',
    features: ['Vivos reflectivos', 'Capucha ajustable', 'Bolsillo en el pecho'],
  }),
  prod('5', 'Buzo del monte', 'buzos', 58000, 4, buzoDelMonte, {
    order: 7,
    promo: 49000,
    tags: ['verde', 'capucha', 'hoodie'],
    description: 'El canguro de siempre en verde, con cordones al tono.',
  }),
  prod('10', 'Gorra de gabardina', 'accesorios', 16000, 0, gorra, {
    order: 8,
    tags: ['verde', 'gorro', 'visera', 'cap'],
    options: [],
    description: 'Gabardina lavada con parche bordado. Regulable atrás, talle único.',
  }),
]

const COSTOS = {
  1: 47000,
  2: 36000,
  3: 39000,
  4: 27000,
  5: 29500,
  6: 12500,
  8: 22500,
  10: 6800,
}

const BANNERS = [
  {
    id: 'deportiva',
    title: 'Ropa deportiva para dar tu máximo',
    text: 'Remeras técnicas, buzos, pantalones y camperas rompevientos.',
    buttonText: 'Ver ropa deportiva',
    link: '/categoria/camperas',
    image: camperaRunning,
    imageAlt: 'Campera rompevientos azul noche con capucha',
    imageFit: 'contain',
    theme: 'principal',
  },
  {
    id: 'mayor',
    title: 'Remeras desde 10, a precio por mayor',
    text: 'Combiná colores y talles y pagá menos por unidad.',
    buttonText: 'Ver remeras',
    link: '/categoria/remeras',
    image: remeraTecnica,
    imageAlt: 'Remera técnica azul jaspeada',
    imageFit: 'contain',
    theme: 'acento',
  },
  {
    id: 'pantalones',
    title: 'Pantalones para entrenar cómodo',
    text: 'Cintura con cordón, bolsillos con cierre y puño en el tobillo.',
    buttonText: 'Ver pantalones',
    link: '/producto/8',
    image: pantalonDeportivo,
    imageAlt: 'Pantalón deportivo negro con bolsillos con cierre',
    imageFit: 'contain',
    theme: 'secundario',
  },
]

const linea = (id, quantity, ...valores) => {
  const p = PRODUCTOS.find((x) => x.id === id)
  return {
    id,
    name: p.name,
    quantity,
    price: p.price,
    priceX10: p.priceX10,
    selection: p.options.map((o, i) => ({ label: o.label, value: valores[i] ?? o.choices[0] })),
  }
}

const venta = (
  ahora,
  dias,
  horas,
  nombre,
  lineas,
  { status = 'confirmada', source = 'web', pago = 1, medio = 'cuenta', ...comprador } = {},
) => {
  const { lines, subtotal, discount, totalPrice } = calcularPrecios(lineas)
  const fecha = ahora - dias * DIA - horas * HORA
  return {
    source,
    status,
    buyer: { name: nombre, ...comprador },
    items: lines.map((l) => ({
      id: l.id,
      name: l.name,
      selection: l.selection,
      quantity: l.quantity,
      price: l.price,
      priceX10: l.priceX10,
      packUnits: l.unidadesPack,
      subtotal: l.subtotal,
    })),
    subtotal,
    discount,
    total: totalPrice,
    payments:
      status === 'confirmada' && pago > 0
        ? [{ amount: Math.round(totalPrice * pago), method: medio, at: fecha + HORA, by: 'Algarrobo' }]
        : [],
    date: new Date(fecha),
  }
}

const VENTAS = (ahora) => ({
  K7QF2M: venta(ahora, 0, 1, 'Rocío Albornoz', [linea('8', 1, 'M'), linea('6', 2, 'Azul', 'M')], {
    status: 'generada',
    phone: '383 455-2190',
    address: 'San Martín 742',
    city: 'San Fernando del Valle de Catamarca',
    notes: 'Pago por transferencia',
  }),
  H3TNP8: venta(ahora, 0, 4, 'Tobías Quinteros', [linea('6', 12, 'Negro', 'L')], {
    status: 'generada',
    source: 'whatsapp',
    phone: '381 560-4417',
    address: 'Av. Aconquija 1890',
    city: 'Yerba Buena',
  }),
  D9WXA4: venta(ahora, 1, 2, 'Mariela Segura', [linea('4', 1, 'Gris', 'M'), linea('8', 1, 'M')], {
    phone: '383 412-7788',
    address: 'Junín 310',
    city: 'Catamarca',
  }),
  V2LMC6: venta(ahora, 2, 5, 'Feria del Paseo', [linea('6', 3, 'Gris', 'M'), linea('10', 2)], {
    source: 'local',
    medio: 'efectivo',
  }),
  P5GRE7: venta(ahora, 3, 3, 'Joaquín Bazán', [linea('2', 1, 'L')], {
    pago: 0.5,
    phone: '383 477-0021',
    address: 'Tucumán 98',
    city: 'Catamarca',
  }),
  B8YKD3: venta(ahora, 8, 2, 'Carla Nieva', [linea('5', 1, 'S'), linea('6', 2, 'Gris', 'S')], {
    source: 'whatsapp',
    phone: '385 430-1175',
    address: 'Belgrano 55',
    city: 'Santiago del Estero',
  }),
  F4JTS9: venta(ahora, 10, 6, 'Local', [linea('10', 6)], { source: 'local', medio: 'efectivo' }),
})

const MOVIMIENTOS = (ahora) => ({
  m1: {
    type: 'egreso',
    amount: 64000,
    method: 'cuenta',
    category: 'reinversion',
    note: 'Tela de frisa y nylon',
    date: new Date(ahora - 2 * DIA),
    by: 'Algarrobo',
  },
  m2: {
    type: 'egreso',
    amount: 18500,
    method: 'efectivo',
    category: 'gastos',
    note: 'Bolsas y etiquetas',
    date: new Date(ahora - 4 * DIA),
    by: 'Algarrobo',
  },
  m3: {
    type: 'egreso',
    amount: 40000,
    method: 'cuenta',
    category: 'retiro',
    note: '',
    date: new Date(ahora - 9 * DIA),
    by: 'Algarrobo',
  },
})

const charla = (ahora, horas, datos, mensajes) => ({
  ficha: {
    etapa: 'nuevo',
    atiende: 'agente',
    interes: '',
    resumen: '',
    monto: null,
    motivo: '',
    pedidoId: null,
    seguimientos: 0,
    proximoSeguimiento: null,
    sinLeer: 0,
    ultimoTexto: mensajes.at(-1)[1],
    ultimoDe: mensajes.at(-1)[0],
    ultimoEntrante: new Date(ahora - horas * HORA),
    actualizado: new Date(ahora - horas * HORA),
    creado: new Date(ahora - (horas + 1) * HORA),
    ...datos,
  },
  mensajes: mensajes.map(([de, texto, extra = {}], i) => ({
    de,
    texto,
    ...extra,
    creado: new Date(ahora - horas * HORA - (mensajes.length - i) * 70000),
  })),
})

const CHARLAS = (ahora) => ({
  5493815604417: charla(
    ahora,
    4,
    {
      nombre: 'Tobías Quinteros',
      etapa: 'listo',
      interes: '12 remeras técnicas negras',
      resumen: 'Compró 12 remeras técnicas negras talle L con precio por cantidad. Falta que mande el comprobante.',
      monto: 266000,
      pedidoId: 'H3TNP8',
    },
    [
      ['cliente', 'Hola, si llevo 12 remeras negras hay descuento?'],
      ['agente', 'Hola Tobías. Sí: de a 10 te quedan a $21.000 cada una y las otras 2 a $28.000. ¿En qué talle?'],
      ['cliente', 'Todas L. Pasame como pago'],
      [
        'agente',
        'Listo, tu pedido es el H3TNP8 por $266.000. Podés transferir al alias que figura en la tienda y me mandás el comprobante por acá.',
      ],
    ],
  ),
  5493834770310: charla(
    ahora,
    1,
    {
      nombre: 'Estudio Pucará',
      etapa: 'interesado',
      atiende: 'persona',
      motivo: 'Precio especial por 200 remeras con logo',
      interes: '200 remeras estampadas',
      resumen:
        'Empresa de Catamarca. Necesita 200 remeras con su logo para el 20 y pide precio por volumen. Talles M y L.',
      monto: 2700000,
      sinLeer: 1,
    },
    [
      ['cliente', 'Buen día, necesitamos 200 remeras con nuestro logo para un evento'],
      [
        'agente',
        'Buen día. Para esa cantidad te paso con alguien del equipo que arma precios especiales. ¿Para qué fecha las necesitan?',
      ],
      ['cliente', 'Para el 20. Talles M y L mitad y mitad'],
    ],
  ),
  5493834662048: charla(
    ahora,
    20,
    {
      nombre: 'Agustina Leiva',
      etapa: 'seguimiento',
      interes: 'campera rompevientos',
      resumen: 'Vio la rompevientos y la running. Dijo que lo va a pensar.',
      monto: 68000,
      proximoSeguimiento: new Date(ahora + 4 * HORA),
    },
    [
      ['cliente', '¿Tienen algo parecido a esta?', { foto: camperaRunning }],
      [
        'agente',
        'Muy parecida es nuestra campera running, con vivos reflectivos, y también tenemos la rompevientos en dos azules. Mirá:',
        {
          productos: [
            { id: '3', name: 'Campera running', price: 72000 },
            { id: '2', name: 'Campera rompevientos', price: 68000 },
          ],
        },
      ],
      ['cliente', 'Son hermosas. Lo voy a pensar'],
      ['agente', 'Dale, sin apuro. De la running quedan 3, cualquier cosa me escribís.'],
    ],
  ),
  5493885219930: charla(
    ahora,
    6,
    {
      nombre: 'Nahuel Tolaba',
      etapa: 'interesado',
      interes: 'pantalón deportivo talle XL',
      resumen: 'Pregunta por envíos a Jujuy.',
      monto: 46000,
      proximoSeguimiento: new Date(ahora + 18 * HORA),
    },
    [
      ['cliente', 'Hacen envíos a Jujuy?'],
      ['agente', 'Sí, por Andreani a todo el país. ¿Qué te gustaría llevar?'],
      ['cliente', 'El pantalón deportivo en XL'],
      ['agente', 'Hay en XL, sale $46.000. ¿Te lo mando a domicilio o a sucursal?'],
    ],
  ),
  5493834118265: charla(ahora, 0.3, { nombre: 'Milagros', etapa: 'nuevo' }, [
    ['cliente', 'Holaa'],
    ['agente', 'Hola Milagros, soy Jacinta, la asistente de Algarrobo. ¿Buscás algo en particular?'],
  ]),
  5493854301175: charla(
    ahora,
    190,
    {
      nombre: 'Carla Nieva',
      etapa: 'vendido',
      interes: 'buzo del monte',
      resumen: 'Compró el buzo del monte en S y dos remeras técnicas. Recibió todo.',
      monto: 114000,
      pedidoId: 'B8YKD3',
    },
    [
      ['cliente', 'Me llegó todo, gracias!'],
      ['agente', 'Qué bueno, Carla. Que la disfrutes.'],
    ],
  ),
})

const ALGARROBO = {
  ...nuevaTienda({ id: ID_EJEMPLO, nombre: 'Algarrobo', rubro: 'indumentaria', plan: 'pro' }),
  descripcion: 'Ropa deportiva y de abrigo cosida en Catamarca, en tandas chicas.',
  direccion: 'República 450, San Fernando del Valle de Catamarca',
  horarios: 'Lunes a sábado de 9:30 a 13 y de 18 a 21:30',
  envios: 'Andreani a todo el país, entre 3 y 6 días. En Catamarca capital se puede retirar por el local.',
  pagos: 'Transferencia, efectivo en el local y tarjeta de crédito o débito con link de pago.',
  instagram: 'algarrobo.ejemplo',
  colores: { principal: '#1f5a41', secundario: '#c14f2c', acento: '#e9b93f', fondo: '#e9ede4' },
  whatsapp: { numero: '5493834000000', via: 'web', conectado: true },
  envio: {
    activo: true,
    cp: '4700',
    ciudad: 'San Fernando del Valle de Catamarca',
    paquete: { gramos: 600, largo: 30, ancho: 25, alto: 8 },
    retiro: true,
    uber: { activo: true, cps: ['4700'], lat: -28.469581, lng: -65.779544 },
    transportistas: {
      andreani: { conectado: true, activo: true, sucursal: true },
      correo: { conectado: true, activo: true, sucursal: true },
      oca: { conectado: false, activo: false, sucursal: false },
    },
  },
  mercadopago: { conectado: true, activo: true, falla: false, desde: 0 },
}

const CATEGORIAS = categoriasDe('indumentaria').map((c) =>
  c.id === 'abrigos' ? { id: 'camperas', nombre: 'Camperas' } : c,
)

const poner = (destino, ruta, lista) =>
  Object.entries(lista).forEach(([id, datos]) => (destino[`${ruta}/${id}`] = datos))

export function datosIniciales(ahora = Date.now()) {
  const base = `tiendas/${ID_EJEMPLO}`
  const docs = {
    'usuarios/maestra': {
      rol: 'admin',
      usuario: 'admin',
      nombre: 'Cuenta maestra',
      email: 'admin@tiendas.local',
      tiendaId: '*',
    },
    'usuarios/duenio': {
      rol: 'dueño',
      usuario: 'algarrobo',
      nombre: 'Algarrobo',
      email: 'algarrobo@tiendas.local',
      tiendaId: ID_EJEMPLO,
    },
    [base]: { ...ALGARROBO, creado: new Date(ahora - 60 * DIA) },
    [`${base}/config/categorias`]: { lista: CATEGORIAS },
    [`${base}/config/caja`]: {
      initial: { efectivo: 35000, cuenta: 120000 },
      counted: { efectivo: null, cuenta: null },
    },
    [`${base}/config/mercadopago`]: { cuenta: 'ALGARROBO.EJEMPLO', prueba: false, conPermiso: false },
    [`${base}/config/agente`]: {
      activo: true,
      nombre: 'Jacinta',
      tono: 'cercano',
      claveCargada: true,
      terminaEn: 'demo',
      modelo: 'gemini-3.8-flash',
      avisarA: '3834000000',
      preguntas:
        'Cambios: dentro de los 30 días, sin uso y con etiqueta.\nLa tabla de talles está en la foto de cada producto.',
      instrucciones: 'Si preguntan por una campera, ofrecé también el buzo deportivo.',
      seguimiento: { activo: true, horas: 24, maximo: 2 },
    },
    [`${base}/privado/gemini`]: { clave: 'demo' },
    [`${base}/privado/mercadopago`]: { credencial: JSON.stringify({ token: 'demo' }) },
    [`${base}/privado/envios`]: {
      andreani: JSON.stringify({ usuario: 'demo', clave: 'demo', cliente: '0000', contratoDomicilio: '0000' }),
      correo: JSON.stringify({ usuario: 'demo', clave: 'demo', customerId: '0000' }),
    },
    [`${base}/privado/whatsapp`]: {
      estado: 'conectado',
      numero: '5493834000000',
      latido: new Date(ahora + 365 * DIA),
      conectadoEn: new Date(ahora - 9 * DIA),
    },
    'tiendas/barro-y-luna': {
      ...nuevaTienda({
        id: 'barro-y-luna',
        nombre: 'Barro y Luna',
        rubro: 'deco',
        plan: 'prueba',
        ahora: ahora - 19 * DIA,
      }),
      estilo: 'neumorfismo',
      colores: { principal: '#8a4b2f', secundario: '#5c6b54', acento: '#d9a05b', fondo: '#ece5dc' },
      creado: new Date(ahora - 19 * DIA),
    },
    'tiendas/barro-y-luna/config/categorias': { lista: categoriasDe('deco') },
    'tiendas/kiwi-mascotas': {
      ...nuevaTienda({ id: 'kiwi-mascotas', nombre: 'Kiwi Mascotas', rubro: 'mascotas', plan: 'basico' }),
      estilo: 'material',
      colores: { principal: '#4b7a1f', secundario: '#e2703a', acento: '#f6cf4f', fondo: '#eef2e4' },
      creado: new Date(ahora - 41 * DIA),
    },
    'tiendas/kiwi-mascotas/config/categorias': { lista: categoriasDe('mascotas') },
    'solicitudes/5493834905512': {
      nombre: 'Valentina Ocampo',
      negocio: 'Dulce Ocampo',
      rubro: 'alimentos',
      telefono: '5493834905512',
      plan: 'pro',
      mensaje: 'Vendo por Instagram y no llego a contestar todos los mensajes.',
      creado: new Date(ahora - 5 * HORA),
    },
  }
  PRODUCTOS.forEach(({ id, ...datos }) => {
    docs[`${base}/products/${id}`] = datos
    docs[`${base}/costs/${id}`] = { cost: COSTOS[id] }
  })
  BANNERS.forEach(({ id, ...datos }, order) => {
    docs[`${base}/banners/${id}`] = { ...datos, order, active: true, from: '', to: '' }
  })
  poner(docs, `${base}/orders`, VENTAS(ahora))
  poner(docs, `${base}/movements`, MOVIMIENTOS(ahora))
  Object.entries(CHARLAS(ahora)).forEach(([telefono, { ficha, mensajes }]) => {
    docs[`${base}/conversaciones/${telefono}`] = { telefono, ...ficha }
    mensajes.forEach((m, i) => (docs[`${base}/conversaciones/${telefono}/mensajes/m${i}`] = m))
  })
  return docs
}

export const muestra = {
  tienda: ALGARROBO,
  categorias: CATEGORIAS,
  productos: PRODUCTOS,
  banners: BANNERS,
}
