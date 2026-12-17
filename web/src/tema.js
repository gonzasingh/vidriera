import { Hct, argbFromHex, hexFromArgb } from '@material/material-color-utilities'

const hct = (hex) => Hct.fromInt(argbFromHex(hex))
const tono = (color, t, croma = color.chroma) =>
  hexFromArgb(Hct.from(color.hue, croma, Math.min(100, Math.max(0, t))).toInt())

const canal = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const luminancia = (hex) => {
  const n = argbFromHex(hex)
  return (
    0.2126 * canal(((n >> 16) & 255) / 255) + 0.7152 * canal(((n >> 8) & 255) / 255) + 0.0722 * canal((n & 255) / 255)
  )
}
export const contraste = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

const sobre = (hex) => {
  const opciones = ['#ffffff', tono(hct(hex), 8, 12), '#0a0a0a']
  return (
    opciones.find((o) => contraste(hex, o) >= 4.5) ??
    opciones.reduce((mejor, o) => (contraste(hex, o) > contraste(hex, mejor) ? o : mejor))
  )
}

const legible = (hex, fondo, minimo = 4.5) => {
  const color = hct(hex)
  const paso = hct(fondo).tone >= 50 ? -2 : 2
  let t = color.tone
  let actual = hex
  while (contraste(actual, fondo) < minimo && t > 0 && t < 100) {
    t += paso
    actual = tono(color, t)
  }
  return actual
}

const FONDO_RELIEVE = [17, 92]

export function tokensDe(colores, estilo) {
  const base = hct(colores.fondo)
  const oscuro = base.tone < 50
  const t = estilo === 'neumorfismo' ? Math.min(FONDO_RELIEVE[1], Math.max(FONDO_RELIEVE[0], base.tone)) : base.tone
  const croma = Math.min(base.chroma, 16)
  const fondo = t === base.tone ? colores.fondo.toLowerCase() : tono(base, t)
  const signo = oscuro ? 1 : -1
  const gris = (n) => tono(base, n, croma)

  const suave = (hex) => {
    const color = hct(hex)
    return oscuro ? tono(color, 30, Math.min(color.chroma, 34)) : tono(color, 88, Math.min(color.chroma, 22))
  }
  const papeles = Object.fromEntries(
    ['principal', 'secundario', 'acento'].flatMap((papel) => {
      const color = colores[papel].toLowerCase()
      const contenedor = suave(color)
      return [
        [`--${papel}`, color],
        [`--sobre-${papel}`, sobre(color)],
        [`--${papel}-suave`, contenedor],
        [
          `--sobre-${papel}-suave`,
          legible(tono(hct(color), oscuro ? 92 : 16, Math.min(hct(color).chroma, 40)), contenedor, 7),
        ],
        [`--${papel}-texto`, legible(color, fondo)],
      ]
    }),
  )

  return {
    oscuro,
    fondo,
    vars: {
      ...papeles,
      '--fondo': fondo,
      '--texto': gris(oscuro ? 95 : 11),
      '--texto-suave': legible(gris(oscuro ? 78 : 36), fondo, 5.2),
      '--superficie': oscuro ? gris(t + 5) : gris(Math.min(100, t + 5)),
      '--superficie-alta': gris(t + signo * 4),
      '--superficie-maxima': gris(t + signo * 9),
      '--borde': gris(t + signo * 14),
      '--luz': gris(oscuro ? t + 7 : Math.min(100, t + 8)),
      '--sombra': gris(oscuro ? Math.max(2, t - 9) : t - 15),
      '--error': legible(oscuro ? '#ffb4ab' : '#a8211a', fondo),
      '--sobre-error': oscuro ? '#690005' : '#ffffff',
      '--ok': legible(oscuro ? '#8fd9a8' : '#1b6538', fondo),
      '--mancha-1': tono(hct(colores.principal), oscuro ? 34 : 78, Math.min(60, hct(colores.principal).chroma + 8)),
      '--mancha-2': tono(hct(colores.secundario), oscuro ? 30 : 82, Math.min(60, hct(colores.secundario).chroma + 4)),
      '--mancha-3': tono(hct(colores.acento), oscuro ? 34 : 88, Math.min(60, hct(colores.acento).chroma + 4)),
      colorScheme: oscuro ? 'dark' : 'light',
    },
  }
}

export function revisarColores(colores) {
  const avisos = []
  const fondo = hct(colores.fondo)
  if (contraste(colores.principal, colores.fondo) < 3) {
    avisos.push('El color principal se parece mucho al fondo: los botones se van a distinguir poco.')
  }
  if (fondo.chroma > 30) avisos.push('El fondo es muy intenso. Uno más apagado hace que se luzcan los productos.')
  if (fondo.tone > 40 && fondo.tone < 70)
    avisos.push('El fondo es de un tono medio. Se lee mejor con uno bien claro o bien oscuro.')
  return avisos
}
