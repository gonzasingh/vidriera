import { finDePrueba } from './planes.js'

export const ID_VALIDO = /^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$/
export const IDS_RESERVADOS = [
  'admin',
  'api',
  'assets',
  'ejemplo',
  'ingresar',
  'panel',
  'privacidad',
  'terminos',
  'precios',
  'planes',
  'contacto',
  'ayuda',
  'blog',
  'tienda',
  'vidriera',
]
export const USUARIO_VALIDO = /^[a-z0-9][a-z0-9._-]{2,29}$/
export const USUARIO_ADMIN = 'admin'
export const CLAVE_MINIMA = 8
const DOMINIO_USUARIOS = 'tiendas.local'

export const correoDe = (usuario) => {
  const limpio = String(usuario ?? '')
    .trim()
    .toLowerCase()
  return limpio.includes('@') ? limpio : `${limpio}@${DOMINIO_USUARIOS}`
}

export const idDesde = (nombre) =>
  String(nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')

export const RUBROS = {
  indumentaria: { titulo: 'Indumentaria', categorias: ['Remeras', 'Buzos', 'Pantalones', 'Abrigos', 'Accesorios'] },
  joyeria: { titulo: 'Joyería y accesorios', categorias: ['Anillos', 'Aros', 'Cadenas', 'Pulseras', 'Dijes'] },
  cosmetica: { titulo: 'Cosmética natural', categorias: ['Jabones', 'Cremas', 'Aceites', 'Ducha', 'Hogar'] },
  deco: { titulo: 'Deco y hogar', categorias: ['Velas', 'Textiles', 'Cerámica', 'Iluminación'] },
  alimentos: { titulo: 'Alimentos', categorias: ['Dulces', 'Salados', 'Bebidas', 'Combos'] },
  mascotas: { titulo: 'Mascotas', categorias: ['Alimento', 'Snacks', 'Juguetes', 'Accesorios'] },
  tecnologia: { titulo: 'Tecnología', categorias: ['Celulares', 'Audio', 'Cargadores', 'Fundas'] },
  libreria: { titulo: 'Librería y regalos', categorias: ['Cuadernos', 'Escritura', 'Regalos', 'Papelería'] },
  general: { titulo: 'Otro rubro', categorias: ['Novedades', 'Productos'] },
}
export const RUBROS_VALIDOS = Object.keys(RUBROS)

export const ESTILOS = {
  material: {
    nombre: 'Material 3 Expressive',
    detalle: 'Bloques de color plenos, letra grande y botones que cambian de forma al tocarlos.',
  },
  vidrio: {
    nombre: 'Liquid Glass',
    detalle: 'Superficies de vidrio sobre un fondo en movimiento con tus colores.',
  },
  neumorfismo: {
    nombre: 'Neumorphism',
    detalle: 'Todo del mismo color, con relieves suaves que se hunden al apretarlos.',
  },
}
export const ESTILOS_VALIDOS = Object.keys(ESTILOS)

export const COLORES = {
  principal: 'Principal',
  secundario: 'Secundario',
  acento: 'Acento',
  fondo: 'Fondo',
}

export const COLORES_BASE = { principal: '#24398a', secundario: '#d8492c', acento: '#f2b233', fondo: '#e9edf4' }

export const PALETAS = {
  andina: { nombre: 'Andina', colores: COLORES_BASE },
  yerba: {
    nombre: 'Yerba',
    colores: { principal: '#2f5d3a', secundario: '#b5502b', acento: '#e3c04b', fondo: '#eaeee6' },
  },
  lila: {
    nombre: 'Lila',
    colores: { principal: '#3b2b73', secundario: '#b7a4fb', acento: '#f7b58e', fondo: '#f0ecfb' },
  },
  plata: {
    nombre: 'Plata',
    colores: { principal: '#2b2d31', secundario: '#8d8f96', acento: '#c8b27a', fondo: '#ededee' },
  },
  ceibo: {
    nombre: 'Ceibo',
    colores: { principal: '#b3203b', secundario: '#2a2f45', acento: '#f4a7a0', fondo: '#f5eaec' },
  },
  noche: {
    nombre: 'Noche',
    colores: { principal: '#8fb4ff', secundario: '#f08a6b', acento: '#ffd479', fondo: '#1b2030' },
  },
}

export const HEX = /^#[0-9a-f]{6}$/i

export const coloresValidos = (colores) =>
  Boolean(colores) && Object.keys(COLORES).every((clave) => HEX.test(colores[clave] ?? ''))

export const PACK_BASE = 10
export const MAX_CATEGORIAS = 10
export const MAX_FOTOS = 4

export const categoriasDe = (rubro) =>
  (RUBROS[rubro] ?? RUBROS.general).categorias.map((nombre) => ({ id: idDesde(nombre), nombre }))

export const nuevaTienda = ({ id, nombre, rubro, plan = 'prueba', ahora = Date.now() }) => ({
  id,
  nombre,
  rubro,
  activo: true,
  plan,
  pruebaHasta: plan === 'prueba' ? finDePrueba(ahora) : null,
  estilo: 'material',
  colores: COLORES_BASE,
  logo: '',
  icono: '',
  descripcion: '',
  direccion: '',
  horarios: '',
  envios: '',
  pagos: '',
  instagram: '',
  zonaHoraria: 'America/Argentina/Buenos_Aires',
  compra: { cuenta: 'opcional', pack: PACK_BASE },
  whatsapp: { numero: '', via: 'web', conectado: false },
})
