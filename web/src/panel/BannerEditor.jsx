import { useId, useState } from 'react'
import { Lamina } from '../tienda/Banner'
import Marco from '../tienda/Marco'
import { ProveedorTienda, useCategorias, useTienda } from '../contexto/Tienda'
import {
  actualizarBanner,
  AJUSTES,
  crearBanner,
  eliminarBanner,
  esEnlaceSeguro,
  limpiarDiapositiva,
  TEMAS,
} from '../servicios/banners'
import { prepararFoto } from '../utiles/imagen'
import Gota from '../vidrio/Gota'
import { Campo, Confirmar, Dialogo, Icono, useAccion, useDialogo } from './ui'

const OTRO = 'otro'

const VACIO = {
  title: '',
  text: '',
  buttonText: '',
  link: '#catalogo',
  image: '',
  imageAlt: '',
  imageFit: 'cover',
  theme: 'principal',
  active: true,
  from: '',
  to: '',
}

const aFormulario = (banner) => ({
  ...Object.fromEntries(Object.keys(VACIO).map((campo) => [campo, banner[campo] ?? VACIO[campo]])),
  link: banner.link || '#catalogo',
  active: banner.active !== false,
})

function FormularioBanner({ banner, orden }) {
  const { categorias } = useCategorias()
  const contexto = useTienda()
  const { cerrar } = useDialogo()
  const guardado = useAccion()
  const foto = useAccion()
  const idBase = useId()
  const [confirmando, setConfirmando] = useState(false)
  const [datos, setDatos] = useState(() => (banner ? aFormulario(banner) : VACIO))

  const destinos = [
    ['#catalogo', 'Todos los productos (más abajo en la portada)'],
    ...categorias.map((c) => [`/categoria/${c.id}`, `Categoría ${c.nombre}`]),
  ]
  const [destino, setDestino] = useState(() => (destinos.some(([valor]) => valor === datos.link) ? datos.link : OTRO))

  const ocupado = guardado.ocupado || foto.ocupado
  const cambiar = (campo) => (evento) => {
    const { type, checked, value } = evento.target
    setDatos((d) => ({ ...d, [campo]: type === 'checkbox' ? checked : value }))
  }

  const elegirDestino = (evento) => {
    const valor = evento.target.value
    setDestino(valor)
    setDatos((d) => ({ ...d, link: valor === OTRO ? '' : valor }))
  }

  const subirFoto = async (evento) => {
    const archivo = evento.target.files[0]
    evento.target.value = ''
    if (!archivo) return
    await foto.ejecutar(async () => {
      const image = await prepararFoto(archivo, 1000)
      setDatos((d) => ({ ...d, image }))
    })
  }

  const enlaceInvalido = datos.buttonText.trim() !== '' && !esEnlaceSeguro(datos.link.trim())
  const fechasCruzadas = datos.from && datos.to && datos.from > datos.to
  const vista = limpiarDiapositiva({
    ...datos,
    title: datos.title.trim() || 'Título del banner',
    link: datos.link.trim() || '#',
  })

  const guardar = async (evento) => {
    evento.preventDefault()
    if (enlaceInvalido || fechasCruzadas) return
    const ok = await guardado.ejecutar(() => (banner ? actualizarBanner(banner.id, datos) : crearBanner(datos, orden)))
    if (ok) cerrar()
  }

  const eliminar = async () => {
    if (await guardado.ejecutar(() => eliminarBanner(banner.id))) cerrar()
  }

  return (
    <form className="formulario" onSubmit={guardar}>
      <div className="vista-banner" inert>
        <p className="vista-banner__rotulo">Vista previa</p>
        <ProveedorTienda valor={{ ...contexto, muestra: true }}>
          <div className="muestra vista-banner__marco">
            <Marco tienda={contexto.tienda}>
              <div className="vista-banner__aire">
                <Lamina slide={vista} titulo="p" />
              </div>
            </Marco>
          </div>
        </ProveedorTienda>
      </div>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Texto</legend>
        <div className="campos">
          <Campo etiqueta="Título" className="campo--ancho">
            <input required maxLength={70} value={datos.title} onChange={cambiar('title')} />
          </Campo>
          <Campo etiqueta="Bajada" className="campo--ancho" ayuda="Una o dos oraciones. Opcional.">
            <textarea rows={2} maxLength={220} value={datos.text} onChange={cambiar('text')} />
          </Campo>
          <Campo etiqueta="Texto del botón" ayuda="Vacío: el banner no lleva botón.">
            <input maxLength={30} value={datos.buttonText} onChange={cambiar('buttonText')} />
          </Campo>
          <Campo etiqueta="El botón lleva a">
            <select value={destino} onChange={elegirDestino} disabled={!datos.buttonText.trim()}>
              {destinos.map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
              <option value={OTRO}>Otra dirección…</option>
            </select>
          </Campo>
          {destino === OTRO && datos.buttonText.trim() && (
            <Campo
              etiqueta="Dirección"
              className="campo--ancho"
              ayuda="Una página de la tienda (/producto/3) o un sitio con https://"
            >
              <input
                required
                value={datos.link}
                onChange={cambiar('link')}
                aria-invalid={enlaceInvalido}
                placeholder="https://"
              />
            </Campo>
          )}
        </div>
        {enlaceInvalido && destino === OTRO && (
          <p className="aviso aviso--error" role="alert">
            La dirección tiene que empezar con / (una página de la tienda) o con https://
          </p>
        )}
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Foto</legend>
        <div className="foto-editor">
          {datos.image ? (
            <img className="foto-editor__imagen" src={datos.image} alt="" />
          ) : (
            <span className="foto-editor__imagen foto-editor__imagen--vacia">
              <Icono nombre="foto" />
            </span>
          )}
          <div className="foto-editor__acciones">
            <label className="btn btn--suave btn--chico btn--archivo">
              <Icono nombre="foto" />
              {datos.image ? 'Reemplazar foto' : 'Subir foto'}
              <input type="file" accept="image/*" onChange={subirFoto} disabled={ocupado} />
            </label>
            {datos.image && (
              <button
                type="button"
                className="btn btn--peligro-suave btn--chico"
                onClick={() => setDatos((d) => ({ ...d, image: '' }))}
                disabled={ocupado}
              >
                Quitar foto
              </button>
            )}
            <p className="campo__ayuda">
              {foto.ocupado ? 'Preparando la foto…' : 'Sin foto, el texto ocupa todo el ancho.'}
            </p>
            {foto.error && (
              <p className="aviso aviso--error" role="alert">
                {foto.error}
              </p>
            )}
          </div>
        </div>
        {datos.image && (
          <div className="campos">
            <Campo etiqueta="Cómo se ubica">
              <select value={datos.imageFit} onChange={cambiar('imageFit')}>
                {Object.entries(AJUSTES).map(([id, texto]) => (
                  <option key={id} value={id}>
                    {texto}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Qué se ve en la foto" ayuda="Para quien usa lector de pantalla.">
              <input required maxLength={140} value={datos.imageAlt} onChange={cambiar('imageAlt')} />
            </Campo>
          </div>
        )}
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Color</legend>
        <div className="segmentado" role="radiogroup" aria-label="Color del banner">
          <Gota hacia="input:checked + span" clave={datos.theme} />
          {Object.entries(TEMAS).map(([id, nombre]) => (
            <label key={id} className="segmentado__opcion">
              <input
                type="radio"
                name={`${idBase}-tema`}
                value={id}
                checked={datos.theme === id}
                onChange={cambiar('theme')}
              />
              <span>
                <span className={`muestra-tema muestra-tema--${id}`} aria-hidden="true" />
                {nombre}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Cuándo se ve</legend>
        <label className="casilla">
          <input type="checkbox" checked={datos.active} onChange={cambiar('active')} />
          <span>Mostrar en la tienda</span>
        </label>
        <div className="campos">
          <Campo etiqueta="Desde" ayuda="Opcional.">
            <input type="date" value={datos.from} onChange={cambiar('from')} disabled={!datos.active} />
          </Campo>
          <Campo etiqueta="Hasta" ayuda="Opcional. Pasada la fecha se oculta solo.">
            <input type="date" value={datos.to} onChange={cambiar('to')} disabled={!datos.active} />
          </Campo>
        </div>
        {fechasCruzadas && (
          <p className="aviso aviso--error" role="alert">
            La fecha “hasta” es anterior a la fecha “desde”.
          </p>
        )}
      </fieldset>

      {guardado.error && (
        <p className="aviso aviso--error" role="alert">
          {guardado.error}
        </p>
      )}

      {confirmando ? (
        <Confirmar textoSi="Sí, eliminar" onSi={eliminar} onNo={() => setConfirmando(false)} ocupado={ocupado}>
          <p>
            <b>¿Eliminar este banner?</b> Deja de verse en la tienda y no se puede deshacer.
          </p>
        </Confirmar>
      ) : (
        <div className="acciones acciones--pie">
          {banner && (
            <button
              type="button"
              className="btn btn--peligro-suave"
              onClick={() => setConfirmando(true)}
              disabled={ocupado}
            >
              <Icono nombre="papelera" />
              Eliminar
            </button>
          )}
          <span className="acciones__relleno" />
          <button type="button" className="btn btn--suave" onClick={cerrar} disabled={ocupado}>
            Cancelar
          </button>
          <button className="btn" disabled={ocupado || enlaceInvalido || fechasCruzadas}>
            {guardado.ocupado ? 'Guardando…' : banner ? 'Guardar cambios' : 'Crear banner'}
          </button>
        </div>
      )}
    </form>
  )
}

function BannerEditor({ banner, orden, onClose }) {
  return (
    <Dialogo
      titulo={banner ? 'Editar banner' : 'Nuevo banner'}
      subtitulo="Los cambios se ven en la portada de la tienda apenas se guardan."
      onClose={onClose}
      ancho
    >
      <FormularioBanner banner={banner} orden={orden} />
    </Dialogo>
  )
}

export default BannerEditor
