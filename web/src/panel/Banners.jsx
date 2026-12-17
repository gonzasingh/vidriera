import { useState } from 'react'
import { useColeccion } from '../servicios/useFirestore'
import { estadoBanner, MAX_BANNERS, ordenarBanners } from '../servicios/banners'
import BannerEditor from './BannerEditor'
import { Etiqueta, Icono, useAccion } from './ui'

const fechaCorta = (texto) => (texto ? texto.split('-').reverse().slice(0, 2).join('/') : '')

const ESTADOS = {
  visible: (b) => ['ok', b.to ? `Se ve hasta el ${fechaCorta(b.to)}` : 'Se ve en la tienda'],
  programado: (b) => ['generada', `Aparece el ${fechaCorta(b.from)}`],
  vencido: (b) => ['apagado', `Terminó el ${fechaCorta(b.to)}`],
  oculto: () => ['apagado', 'Oculto'],
}

function Banners() {
  const { datos, cargando } = useColeccion('banners')
  const [abierto, setAbierto] = useState(null)
  const orden = useAccion()

  const banners = [...datos].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const lleno = banners.length >= MAX_BANNERS
  const visibles = banners.filter((b) => b.title && estadoBanner(b) === 'visible').length

  const mover = (indice, salto) => {
    const ids = banners.map((b) => b.id)
    const [id] = ids.splice(indice, 1)
    ids.splice(indice + salto, 0, id)
    orden.ejecutar(() => ordenarBanners(ids))
  }

  const bannerAbierto = abierto && abierto !== 'nuevo' && banners.find((b) => b.id === abierto)
  const siguienteOrden = banners.reduce((maximo, b) => Math.max(maximo, (b.order ?? 0) + 1), 0)

  return (
    <main className="panel__contenido">
      <header className="panel__encabezado">
        <div>
          <h1 className="panel__titulo">Banners</h1>
          <p className="panel__bajada">
            El carrusel de la portada. Se muestran en el orden de esta lista; los ocultos o fuera de fecha no aparecen.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => setAbierto('nuevo')} disabled={lleno}>
          <Icono nombre="mas" />
          Nuevo banner
        </button>
      </header>

      {lleno && <p className="aviso">Ya hay {MAX_BANNERS} banners, el máximo. Eliminá uno para crear otro.</p>}

      {cargando ? (
        <p className="conteo">Cargando banners…</p>
      ) : banners.length === 0 ? (
        <div className="vacio">
          <p className="vacio__titulo">Todavía no hay banners</p>
          <p>Mientras tanto, la portada muestra el nombre y la descripción de tu tienda.</p>
          <button type="button" className="btn" onClick={() => setAbierto('nuevo')}>
            Crear el primero
          </button>
        </div>
      ) : (
        <section className="seccion" aria-labelledby="titulo-banners">
          <div className="seccion__cabecera">
            <h2 className="seccion__titulo" id="titulo-banners">
              {visibles === 1 ? '1 banner visible' : `${visibles} banners visibles`} de {banners.length}
            </h2>
          </div>
          {orden.error && (
            <p className="aviso aviso--error" role="alert">
              {orden.error}
            </p>
          )}
          <ol className="lista lista--banners">
            {banners.map((banner, indice) => {
              const [tono, texto] = ESTADOS[estadoBanner(banner)](banner)
              return (
                <li key={banner.id} className="banner-fila">
                  <span className="banner-fila__posicion" aria-hidden="true">
                    {indice + 1}
                  </span>
                  <span className={`banner-fila__miniatura banner-fila__miniatura--${banner.theme ?? 'principal'}`}>
                    {banner.image && <img src={banner.image} alt="" loading="lazy" />}
                  </span>
                  <button type="button" className="banner-fila__texto" onClick={() => setAbierto(banner.id)}>
                    <span className="banner-fila__titulo">{banner.title || 'Sin título'}</span>
                    {banner.text && <span className="banner-fila__bajada">{banner.text}</span>}
                  </button>
                  <Etiqueta tono={tono}>{texto}</Etiqueta>
                  <div className="banner-fila__acciones">
                    <button
                      type="button"
                      className="icono-boton"
                      onClick={() => mover(indice, -1)}
                      disabled={indice === 0 || orden.ocupado}
                      aria-label={`Subir “${banner.title}”`}
                    >
                      <Icono nombre="arriba" />
                    </button>
                    <button
                      type="button"
                      className="icono-boton"
                      onClick={() => mover(indice, 1)}
                      disabled={indice === banners.length - 1 || orden.ocupado}
                      aria-label={`Bajar “${banner.title}”`}
                    >
                      <Icono nombre="abajo" />
                    </button>
                    <button
                      type="button"
                      className="icono-boton"
                      onClick={() => setAbierto(banner.id)}
                      aria-label={`Editar “${banner.title}”`}
                    >
                      <Icono nombre="lapiz" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {abierto === 'nuevo' && <BannerEditor banner={null} orden={siguienteOrden} onClose={() => setAbierto(null)} />}
      {bannerAbierto && <BannerEditor banner={bannerAbierto} onClose={() => setAbierto(null)} />}
    </main>
  )
}

export default Banners
