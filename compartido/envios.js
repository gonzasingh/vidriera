import { formatearPrecio } from './precios.js'

export const TRANSPORTISTAS = {
  andreani: {
    nombre: 'Andreani',
    formas: [
      {
        id: 'cuenta',
        nombre: 'Cuenta gratuita',
        ayuda:
          'Creá tu cuenta en andreani.com, entrá a Integraciones, elegí WooCommerce y copiá el Credential ID. No hace falta tener WooCommerce ni un contrato.',
        enlace: { url: 'https://pymes.andreani.com/integraciones/', texto: 'Abrir Integraciones de Andreani' },
        campos: [{ clave: 'credencial', etiqueta: 'Credential ID', secreto: true, ancho: true }],
      },
      {
        id: 'contrato',
        nombre: 'Con contrato',
        ayuda: 'Te los da tu ejecutivo de cuentas cuando contratás Andreani para e-commerce.',
        campos: [
          { clave: 'usuario', etiqueta: 'Usuario de la API' },
          { clave: 'clave', etiqueta: 'Contraseña de la API', secreto: true },
          { clave: 'cliente', etiqueta: 'Número de cliente' },
          { clave: 'contratoDomicilio', etiqueta: 'Contrato de envío a domicilio' },
          { clave: 'contratoSucursal', etiqueta: 'Contrato de envío a sucursal', opcional: true },
          { clave: 'sucursalOrigen', etiqueta: 'Sucursal desde donde despachás', opcional: true },
        ],
      },
    ],
  },
  correo: {
    nombre: 'Correo Argentino',
    ayuda:
      'Pedí el acceso a la API desde tu cuenta de MiCorreo. El usuario y la contraseña de la API son distintos de los de tu cuenta.',
    campos: [
      { clave: 'usuario', etiqueta: 'Usuario de la API MiCorreo' },
      { clave: 'clave', etiqueta: 'Contraseña de la API MiCorreo', secreto: true },
      { clave: 'email', etiqueta: 'Email de tu cuenta MiCorreo', soloAlConectar: true },
      { clave: 'claveCuenta', etiqueta: 'Contraseña de tu cuenta MiCorreo', secreto: true, soloAlConectar: true },
    ],
  },
  oca: {
    nombre: 'OCA',
    ayuda: 'Las operativas te las asigna OCA cuando abrís tu cuenta e-Pak.',
    campos: [
      { clave: 'cuit', etiqueta: 'CUIT' },
      { clave: 'operativaDomicilio', etiqueta: 'Operativa puerta a puerta' },
      { clave: 'operativaSucursal', etiqueta: 'Operativa puerta a sucursal', opcional: true },
    ],
  },
}

export const formaDeConectar = (id, forma) => {
  const definicion = TRANSPORTISTAS[id]
  return definicion?.formas?.find((f) => f.id === forma) ?? definicion?.formas?.[0] ?? definicion
}

export const SERVICIOS = { domicilio: 'a domicilio', sucursal: 'a sucursal' }

export const PAQUETE_BASE = { gramos: 500, largo: 20, ancho: 15, alto: 10 }

export const VIGENCIA_COTIZACION = 2 * 60 * 60 * 1000

export const normalizarCp = (valor) => {
  const t = String(valor ?? '')
    .toUpperCase()
    .replace(/[\s.-]/g, '')
  return t.match(/^[A-Z]?(\d{4})([A-Z]{3})?$/)?.[1] ?? ''
}

const entero = (valor, min, max, problema) => {
  const n = Math.round(Number(valor))
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(problema)
  return n
}

const coordenada = (valor, limite) => {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isFinite(n) && Math.abs(n) <= limite ? Math.round(n * 1e6) / 1e6 : null
}

export function leerConfigEnvio(entrada = {}, actual = {}) {
  const cp = normalizarCp(entrada.cp)
  const activo = Boolean(entrada.activo)
  if (activo && !cp) throw new Error('Escribí el código postal desde donde despachás: 4 números, por ejemplo 4700')
  const p = entrada.paquete ?? {}
  const paquete = {
    gramos: entero(p.gramos ?? PAQUETE_BASE.gramos, 1, 30000, 'El peso por unidad va de 1 a 30.000 gramos'),
    largo: entero(p.largo ?? PAQUETE_BASE.largo, 1, 150, 'Cada medida del paquete va de 1 a 150 cm'),
    ancho: entero(p.ancho ?? PAQUETE_BASE.ancho, 1, 150, 'Cada medida del paquete va de 1 a 150 cm'),
    alto: entero(p.alto ?? PAQUETE_BASE.alto, 1, 150, 'Cada medida del paquete va de 1 a 150 cm'),
  }
  const uber = entrada.uber ?? {}
  const cps = [
    ...new Set(
      (Array.isArray(uber.cps) ? uber.cps : String(uber.cps ?? '').split(/[\s,;]+/)).map(normalizarCp).filter(Boolean),
    ),
  ].slice(0, 20)
  const transportistas = {}
  for (const id of Object.keys(TRANSPORTISTAS)) {
    const antes = actual.transportistas?.[id] ?? {}
    transportistas[id] = {
      conectado: Boolean(antes.conectado),
      sucursal: Boolean(antes.sucursal),
      activo: Boolean(antes.conectado && entrada.transportistas?.[id]?.activo),
    }
  }
  return {
    activo,
    cp,
    ciudad: String(entrada.ciudad ?? '')
      .trim()
      .slice(0, 80),
    paquete,
    retiro: Boolean(entrada.retiro),
    uber: {
      activo: Boolean(uber.activo),
      cps: cps.length > 0 ? cps : cp ? [cp] : [],
      lat: coordenada(uber.lat, 90),
      lng: coordenada(uber.lng, 180),
    },
    transportistas,
  }
}

export function armarPaquete(paquete = PAQUETE_BASE, unidades = 1, valor = 0) {
  const n = Math.max(1, Math.round(unidades))
  const { gramos, largo, ancho, alto } = { ...PAQUETE_BASE, ...paquete }
  return {
    unidades: n,
    gramos: gramos * n,
    kilos: Math.round(gramos * n) / 1000,
    largo,
    ancho,
    alto: Math.min(150, alto * n),
    volumenCm3: largo * ancho * alto * n,
    valorDeclarado: Math.max(0, Math.round(valor)),
  }
}

export const nombreDeOpcion = (id) => {
  if (id === 'retiro') return 'Retiro por el local'
  if (id === 'uber') return 'Uber Moto'
  if (id === 'coordinar') return 'Envío a coordinar'
  const [transportista, servicio] = String(id).split('-')
  if (!TRANSPORTISTAS[transportista] || !SERVICIOS[servicio]) return null
  return `${TRANSPORTISTAS[transportista].nombre} ${SERVICIOS[servicio]}`
}

export const tipoDeOpcion = (id) => (['retiro', 'uber', 'coordinar'].includes(id) ? id : 'transporte')

export const necesitaDireccion = (id) => id === 'uber' || id === 'coordinar' || String(id).endsWith('-domicilio')

export const OPCION_COORDINAR = {
  id: 'coordinar',
  precio: 0,
  detalle: 'No pudimos calcularlo para tu código postal. Te pasamos el precio por WhatsApp',
}

export const textoAFirmar = ({ tiendaId, cp, unidades, id, precio, expira }) =>
  [tiendaId, cp, unidades, id, precio, expira].join('|')

export function opcionesLocales(config, cp) {
  const opciones = []
  if (config?.retiro) {
    opciones.push({ id: 'retiro', precio: 0, detalle: 'Coordinás el horario por WhatsApp' })
  }
  if (config?.uber?.activo && config.uber.cps?.includes(cp)) {
    opciones.push({
      id: 'uber',
      precio: 0,
      detalle: 'Cuando esté listo te avisamos y lo pedís desde tu celular',
    })
  }
  return opciones
}

export const describirPlazo = (plazo) => {
  if (!plazo?.max) return ''
  if (!plazo.min || plazo.min === plazo.max)
    return `Llega en ${plazo.max} ${plazo.max === 1 ? 'día hábil' : 'días hábiles'}`
  return `Llega en ${plazo.min} a ${plazo.max} días hábiles`
}

export function lineasDeEnvio(envio) {
  if (!envio) return []
  if (envio.id === 'retiro') return ['*Entrega:* Retiro por el local']
  if (envio.id === 'coordinar') return [`*Envío:* a coordinar (CP ${envio.cp})`]
  if (envio.id === 'uber') {
    return ['*Envío:* Uber Moto. Lo pido yo desde la app de Uber cuando me avisen que está listo.']
  }
  return [`*Envío:* ${envio.nombre} (CP ${envio.cp}): ${formatearPrecio(envio.precio)}`]
}

export function urlUber({ direccion, lat, lng, nombre }, destino = '') {
  const p = new URLSearchParams({ action: 'setPickup' })
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    p.set('pickup[latitude]', String(lat))
    p.set('pickup[longitude]', String(lng))
  }
  if (nombre) p.set('pickup[nickname]', nombre)
  if (direccion) p.set('pickup[formatted_address]', direccion)
  if (destino) p.set('dropoff[formatted_address]', destino)
  return `https://m.uber.com/ul/?${p.toString()}`
}
