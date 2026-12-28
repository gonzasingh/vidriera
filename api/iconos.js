import sharp from 'sharp'
import { ISOTIPO } from '../compartido/isotipo.js'
import { COLORES_BASE, coloresValidos } from '../compartido/tienda.js'

const LOGO = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/

const aRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const aHex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`

const esClaro = (hex) => {
  const [r, g, b] = aRgb(hex).map((c) => c / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55
}

const enBlanco = (hex) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 152.1 147.9"><path fill="${hex}" d="${ISOTIPO}"/></svg>`,
  )

const redondeado = (lado) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}"><rect width="${lado}" height="${lado}" rx="${Math.round(lado * 0.23)}"/></svg>`,
  )

async function leerLogo(tienda, fondo) {
  const datos = LOGO.exec(tienda.icono || tienda.logo || '')?.[1]
  if (!datos) return null
  try {
    const original = Buffer.from(datos, 'base64')
    const { data } = await sharp(original)
      .ensureAlpha()
      .extract({ left: 0, top: 0, width: 1, height: 1 })
      .raw()
      .toBuffer({
        resolveWithObject: true,
      })
    const [r, g, b, a] = data
    const imagen = await sharp(original)
      .trim()
      .png()
      .toBuffer()
      .catch(() => original)
    return { imagen, fondo: a > 250 ? aHex([r, g, b]) : fondo }
  } catch {
    return null
  }
}

export async function iconoDe(tienda, lado, { recortable = false } = {}) {
  const colores = coloresValidos(tienda.colores) ? tienda.colores : COLORES_BASE
  const logo = await leerLogo(tienda, colores.fondo)
  const fondo = logo?.fondo ?? colores.principal
  const adentro = Math.round(lado * (logo ? (recortable ? 0.66 : 0.8) : recortable ? 0.5 : 0.62))
  const dibujo = await sharp(logo?.imagen ?? enBlanco(esClaro(fondo) ? '#14172b' : '#ffffff'), {
    ...(logo ? {} : { density: 400 }),
  })
    .resize(adentro, adentro, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()
  const icono = await sharp({ create: { width: lado, height: lado, channels: 4, background: fondo } })
    .composite([{ input: dibujo, gravity: 'center' }])
    .png()
    .toBuffer()
  if (recortable) return icono
  return sharp(icono)
    .composite([{ input: redondeado(lado), blend: 'dest-in' }])
    .png()
    .toBuffer()
}
