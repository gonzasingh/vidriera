import { db, deleteDoc, doc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from '../firebase/sdk'
import { coleccion, documento } from './rutas'

export const MAX_BANNERS = 10
export const TEMAS = { principal: 'Principal', secundario: 'Secundario', acento: 'Acento' }
export const AJUSTES = {
  contain: 'Recortada, apoyada abajo a la derecha',
  cover: 'Foto completa en la mitad derecha',
}

export const esEnlaceSeguro = (valor) =>
  typeof valor === 'string' && (/^\/(?!\/)/.test(valor) || /^#[\w-]+$/.test(valor) || /^https:\/\//i.test(valor))

const esImagenSegura = (valor) =>
  typeof valor === 'string' &&
  (/^\/(?!\/)/.test(valor) || /^https:\/\//i.test(valor) || /^data:image\/(jpeg|png|webp);base64,/.test(valor))

const fechaDe = (texto, hora) => {
  const fecha = texto ? new Date(`${texto}T${hora}`) : null
  return fecha && !Number.isNaN(fecha.getTime()) ? fecha : null
}

export const estadoBanner = (slide, hoy = new Date()) => {
  if (slide.active === false) return 'oculto'
  const desde = fechaDe(slide.from, '00:00:00')
  const hasta = fechaDe(slide.to, '23:59:59')
  if (desde && hoy < desde) return 'programado'
  if (hasta && hoy > hasta) return 'vencido'
  return 'visible'
}

export const limpiarDiapositiva = (slide, indice = 0) => ({
  id: String(slide.id ?? `slide-${indice}`),
  title: typeof slide.title === 'string' ? slide.title.trim() : '',
  text: typeof slide.text === 'string' ? slide.text : '',
  buttonText: typeof slide.buttonText === 'string' ? slide.buttonText : '',
  link: esEnlaceSeguro(slide.link) ? slide.link : '',
  image: esImagenSegura(slide.image) ? slide.image : '',
  imageAlt: typeof slide.imageAlt === 'string' ? slide.imageAlt : '',
  imageFit: slide.imageFit in AJUSTES ? slide.imageFit : 'contain',
  theme: slide.theme in TEMAS ? slide.theme : 'principal',
})

export const getBanners = async () => {
  const respuesta = await getDocs(coleccion('banners'))
  return respuesta.docs
    .map((d) => ({ ...d.data(), id: d.id }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .filter((slide) => typeof slide.title === 'string' && slide.title.trim() && estadoBanner(slide) === 'visible')
    .slice(0, MAX_BANNERS)
    .map(limpiarDiapositiva)
}

const datosBanner = (banner) => ({
  title: banner.title.trim(),
  text: banner.text.trim(),
  buttonText: banner.buttonText.trim(),
  link: banner.buttonText.trim() ? banner.link.trim() : '',
  image: banner.image,
  imageAlt: banner.image ? banner.imageAlt.trim() : '',
  imageFit: banner.imageFit,
  theme: banner.theme,
  active: banner.active,
  from: banner.from || '',
  to: banner.to || '',
})

export const crearBanner = async (banner, orden) => {
  const referencia = doc(coleccion('banners'))
  await setDoc(referencia, { ...datosBanner(banner), order: orden, updatedAt: serverTimestamp() })
}

export const actualizarBanner = async (id, banner) => {
  await updateDoc(documento('banners', id), { ...datosBanner(banner), updatedAt: serverTimestamp() })
}

export const eliminarBanner = async (id) => {
  await deleteDoc(documento('banners', id))
}

export const ordenarBanners = async (ids) => {
  const lote = writeBatch(db)
  ids.forEach((id, posicion) => lote.update(documento('banners', id), { order: posicion }))
  await lote.commit()
}
