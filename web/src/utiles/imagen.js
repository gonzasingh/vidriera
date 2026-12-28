const leerImagen = (archivo) =>
  new Promise((resolve, reject) => {
    if (!archivo?.type?.startsWith('image/')) {
      reject(new Error('El archivo no es una imagen.'))
      return
    }
    const lector = new FileReader()
    lector.onerror = () => reject(new Error('No se pudo leer el archivo.'))
    lector.onload = () => {
      const imagen = new Image()
      imagen.onerror = () => reject(new Error('El archivo no es una imagen válida.'))
      imagen.onload = () => resolve(imagen)
      imagen.src = lector.result
    }
    lector.readAsDataURL(archivo)
  })

const dibujar = (imagen, anchoMaximo) => {
  const escala = Math.min(1, anchoMaximo / imagen.width)
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(imagen.width * escala))
  lienzo.height = Math.max(1, Math.round(imagen.height * escala))
  const contexto = lienzo.getContext('2d', { willReadFrequently: true })
  contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  return { lienzo, contexto }
}

const tieneTransparencia = ({ lienzo, contexto }) => {
  const { data } = contexto.getImageData(0, 0, lienzo.width, lienzo.height)
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) return true
  }
  return false
}

const MAX_CARACTERES = 600_000
const ANCHOS = [1000, 800, 640, 560, 480, 400, 320]

export const MINIATURA = { ancho: 560, maximo: 150_000 }

const codificar = (dibujo, puedeTenerAlfa) => {
  if (puedeTenerAlfa && tieneTransparencia(dibujo)) {
    const webp = dibujo.lienzo.toDataURL('image/webp', 0.86)
    return webp.startsWith('data:image/webp') ? webp : dibujo.lienzo.toDataURL('image/png')
  }
  return dibujo.lienzo.toDataURL('image/jpeg', 0.82)
}

const achicar = (imagen, puedeTenerAlfa, ancho, maximo) => {
  for (const a of ANCHOS.filter((x) => x <= ancho)) {
    const resultado = codificar(dibujar(imagen, a), puedeTenerAlfa)
    if (resultado.length <= maximo) return resultado
  }
  throw new Error('La foto pesa demasiado aun achicada. Probá con otra.')
}

export const prepararFoto = async (archivo, ancho = 1000, maximo = MAX_CARACTERES) =>
  achicar(await leerImagen(archivo), archivo.type !== 'image/jpeg', ancho, maximo)

export const miniaturaDe = async (origen) => {
  const imagen = new Image()
  imagen.src = origen
  await imagen.decode()
  return achicar(imagen, true, MINIATURA.ancho, MINIATURA.maximo)
}

export const ICONO = { lados: [192, 128, 96, 64], maximo: 60_000 }

export const prepararIcono = async (archivo) => {
  const imagen = await leerImagen(archivo)
  const ancho = imagen.naturalWidth || imagen.width || 512
  const alto = imagen.naturalHeight || imagen.height || 512
  for (const lado of ICONO.lados) {
    const lienzo = document.createElement('canvas')
    lienzo.width = lado
    lienzo.height = lado
    const escala = Math.min(lado / ancho, lado / alto)
    const w = Math.round(ancho * escala)
    const h = Math.round(alto * escala)
    const contexto = lienzo.getContext('2d')
    contexto.imageSmoothingQuality = 'high'
    contexto.drawImage(imagen, Math.round((lado - w) / 2), Math.round((lado - h) / 2), w, h)
    for (const tipo of ['image/png', 'image/webp']) {
      const resultado = lienzo.toDataURL(tipo, 0.9)
      if (resultado.startsWith(`data:${tipo}`) && resultado.length <= ICONO.maximo) return resultado
    }
  }
  throw new Error('El ícono pesa demasiado aun achicado. Probá con otra imagen.')
}
