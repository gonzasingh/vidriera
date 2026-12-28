import { createHash } from 'node:crypto'
import { permite } from '../compartido/planes.js'
import { ID_VALIDO } from '../compartido/tienda.js'

const ICONO = /^icono-(192|512)(-recortable)?\.png$/

const versionDe = ({ icono, logo, colores }) =>
  createHash('sha1')
    .update(JSON.stringify([icono || logo || null, colores ?? null]))
    .digest('hex')
    .slice(0, 10)

function manifiestoDe(tienda) {
  const panel = `/${tienda.id}/panel`
  const version = versionDe(tienda)
  const icono = (lado, recortable) => ({
    src: `/api/app/${tienda.id}/icono-${lado}${recortable ? '-recortable' : ''}.png?v=${version}`,
    sizes: `${lado}x${lado}`,
    type: 'image/png',
    purpose: recortable ? 'maskable' : 'any',
  })
  return {
    id: panel,
    name: `Panel de ${tienda.nombre}`,
    short_name: tienda.nombre,
    description: `Los pedidos, los chats y el stock de ${tienda.nombre}`,
    lang: 'es-AR',
    start_url: panel,
    scope: panel,
    display: 'standalone',
    background_color: '#eef4f8',
    theme_color: '#eef4f8',
    icons: [icono(192), icono(512), icono(192, true), icono(512, true)],
    shortcuts: [
      { name: 'Ventas', url: `${panel}/ventas` },
      ...(permite(tienda, 'agente') ? [{ name: 'Chats', url: `${panel}/oportunidades` }] : []),
      { name: 'Stock', url: `${panel}/stock` },
    ],
  }
}

export function crearInstalable({ db }) {
  return async function pedir(tiendaId, archivo, pedida) {
    const [, lado, recortable] = ICONO.exec(String(archivo ?? '')) ?? []
    if ((archivo !== 'manifiesto.json' && !lado) || !ID_VALIDO.test(String(tiendaId ?? ''))) return null
    const snap = await db.collection('tiendas').doc(tiendaId).get()
    if (!snap.exists) return null
    const tienda = { ...snap.data(), id: tiendaId }
    if (!lado) {
      return {
        tipo: 'application/manifest+json',
        cuerpo: JSON.stringify(manifiestoDe(tienda)),
        cache: 'public, max-age=300',
      }
    }
    const { iconoDe } = await import('./iconos.js')
    return {
      tipo: 'image/png',
      cuerpo: await iconoDe(tienda, Number(lado), { recortable: Boolean(recortable) }),
      cache:
        pedida === versionDe(tienda)
          ? 'public, max-age=86400, s-maxage=31536000, immutable'
          : 'public, max-age=3600, s-maxage=300',
    }
  }
}
