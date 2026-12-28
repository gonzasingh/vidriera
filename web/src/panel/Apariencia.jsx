import { useMemo, useState } from 'react'
import { useCategorias, useTienda } from '../contexto/Tienda'
import { guardarIcono, guardarTienda } from '../servicios/tienda'
import { revisarColores, tokensDe } from '../tema'
import Muestra from '../tienda/Muestra'
import { prepararFoto, prepararIcono } from '../utiles/imagen'
import { COLORES, ESTILOS, HEX, PALETAS } from '../../../compartido/tienda.js'
import { useDatos } from './datos'
import { Icono, useAccion } from './ui'

const RELLENO = ['Primer producto', 'Segundo producto', 'Tercer producto', 'Cuarto producto'].map((name, i) => ({
  id: `relleno-${i}`,
  name,
  price: 12000 + i * 5500,
  stock: 10,
  options: [{ label: 'Talle', choices: ['M'] }],
}))

const BANNER = {
  title: 'Así se ve tu portada',
  text: 'Cambiá los colores y mirá cómo queda.',
  buttonText: 'Ver productos',
  link: '#catalogo',
  theme: 'principal',
}

const iguales = (a, b) => Object.keys(COLORES).every((k) => a[k].toLowerCase() === b[k].toLowerCase())

function SelectorColor({ nombre, valor, onChange }) {
  const [texto, setTexto] = useState(valor)
  const [anterior, setAnterior] = useState(valor)
  if (valor !== anterior) {
    setAnterior(valor)
    setTexto(valor)
  }
  const escribir = (e) => {
    const limpio = `#${e.target.value.replace(/[^0-9a-f]/gi, '').slice(0, 6)}`
    setTexto(limpio)
    if (HEX.test(limpio)) onChange(limpio.toLowerCase())
  }
  return (
    <div className="selector-color">
      <label style={{ background: valor }}>
        <span className="sr-only">Elegir color {nombre.toLowerCase()}</span>
        <input type="color" value={valor} onChange={(e) => onChange(e.target.value)} />
      </label>
      <label className="campo">
        <span className="campo__etiqueta">{nombre}</span>
        <input
          value={texto}
          spellCheck={false}
          autoCapitalize="none"
          onChange={escribir}
          onBlur={() => setTexto(valor)}
          aria-invalid={!HEX.test(texto)}
        />
      </label>
    </div>
  )
}

const borradorDe = (tienda) => ({
  estilo: tienda.estilo,
  colores: tienda.colores,
  logo: tienda.logo ?? '',
  icono: tienda.icono ?? '',
})

export default function Apariencia() {
  const { tienda } = useTienda()
  const { categorias } = useCategorias()
  const { productos } = useDatos()
  const guardado = useAccion()
  const foto = useAccion()
  const icono = useAccion()
  const [borrador, setBorrador] = useState(() => borradorDe(tienda))
  const cambiar = (cambios) => setBorrador((b) => ({ ...b, ...cambios }))

  const sinCambios =
    borrador.estilo === tienda.estilo &&
    borrador.logo === (tienda.logo ?? '') &&
    borrador.icono === (tienda.icono ?? '') &&
    iguales(borrador.colores, tienda.colores)
  const avisos = revisarColores(borrador.colores)
  const vista = useMemo(() => ({ ...tienda, ...borrador }), [tienda, borrador])
  const enVista = useMemo(
    () => [...productos.filter((p) => p.img), ...productos.filter((p) => !p.img), ...RELLENO].slice(0, 4),
    [productos],
  )
  const banner = useMemo(() => ({ ...BANNER, image: enVista[0].img ?? '', imageFit: 'contain' }), [enVista])

  const subirLogo = async (e) => {
    const archivo = e.target.files[0]
    e.target.value = ''
    if (archivo) await foto.ejecutar(async () => cambiar({ logo: await prepararFoto(archivo, 480, 190_000) }))
  }

  const subirIcono = async (e) => {
    const archivo = e.target.files[0]
    e.target.value = ''
    if (archivo) await icono.ejecutar(async () => cambiar({ icono: await prepararIcono(archivo) }))
  }

  const guardar = async () => {
    const { icono: nuevoIcono, ...ficha } = borrador
    await guardarTienda(ficha)
    if (nuevoIcono !== (tienda.icono ?? '')) await guardarIcono(nuevoIcono)
  }

  return (
    <main className="panel__contenido panel__contenido--apariencia">
      <div className="apariencia__controles">
        <header>
          <h1 className="panel__titulo">Apariencia</h1>
          <p className="panel__bajada">Los cambios se ven en la tienda cuando los guardás.</p>
        </header>

        <fieldset className="grupo">
          <legend className="grupo__titulo">Estilo</legend>
          <div className="estilos">
            {Object.entries(ESTILOS).map(([id, e]) => {
              const { vars } = tokensDe(borrador.colores, id)
              return (
                <label key={id} className="estilo">
                  <input
                    type="radio"
                    name="estilo"
                    checked={borrador.estilo === id}
                    onChange={() => cambiar({ estilo: id })}
                  />
                  <span className="estilo__caja">
                    <span className="estilo__muestra" data-estilo={id} style={vars} aria-hidden="true">
                      <i />
                      <i />
                    </span>
                    <span>
                      <b>{e.nombre}</b>
                      <small>{e.detalle}</small>
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <fieldset className="grupo">
          <legend className="grupo__titulo">Colores</legend>
          <div className="colores">
            {Object.entries(COLORES).map(([clave, nombre]) => (
              <SelectorColor
                key={clave}
                nombre={nombre}
                valor={borrador.colores[clave]}
                onChange={(v) => cambiar({ colores: { ...borrador.colores, [clave]: v } })}
              />
            ))}
          </div>
          <div className="paletas" role="group" aria-label="Paletas listas">
            {Object.entries(PALETAS).map(([id, p]) => (
              <button
                key={id}
                type="button"
                className="paleta"
                aria-pressed={iguales(p.colores, borrador.colores)}
                onClick={() => cambiar({ colores: p.colores })}
              >
                <span aria-hidden="true">
                  {Object.values(p.colores).map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                </span>
                {p.nombre}
              </button>
            ))}
          </div>
          {avisos.map((a) => (
            <p key={a} className="aviso aviso--atencion">
              {a}
            </p>
          ))}
        </fieldset>

        <fieldset className="grupo">
          <legend className="grupo__titulo">Logo</legend>
          <div className="logo-editor">
            <span
              className="logo-editor__vista"
              style={{ background: tokensDe(borrador.colores, borrador.estilo).fondo }}
            >
              {borrador.logo ? (
                <img src={borrador.logo} alt="Tu logo" />
              ) : (
                <b style={{ color: tokensDe(borrador.colores, borrador.estilo).vars['--texto'] }}>{tienda.nombre}</b>
              )}
            </span>
            <div className="acciones">
              <label className="btn btn--suave btn--chico btn--archivo">
                <Icono nombre="foto" />
                {foto.ocupado ? 'Preparando…' : borrador.logo ? 'Cambiar' : 'Subir logo'}
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  onChange={subirLogo}
                  disabled={foto.ocupado}
                />
              </label>
              {borrador.logo && (
                <button
                  type="button"
                  className="btn btn--peligro-suave btn--chico"
                  onClick={() => cambiar({ logo: '' })}
                >
                  Quitar
                </button>
              )}
            </div>
            <p className="campo__ayuda">PNG con fondo transparente, apaisado. Sin logo se muestra el nombre.</p>
            {foto.error && <p className="aviso aviso--error">{foto.error}</p>}
          </div>
        </fieldset>

        <fieldset className="grupo">
          <legend className="grupo__titulo">Ícono de la pestaña</legend>
          <div className="logo-editor">
            <span className="icono-editor__vista" aria-hidden="true">
              <span className="icono-editor__pestana">
                <img src={borrador.icono || borrador.logo || '/favicon.svg'} alt="" />
                <span>{tienda.nombre}</span>
              </span>
            </span>
            <div className="acciones">
              <label className="btn btn--suave btn--chico btn--archivo">
                <Icono nombre="foto" />
                {icono.ocupado ? 'Preparando…' : borrador.icono ? 'Cambiar' : 'Subir ícono'}
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/svg+xml"
                  onChange={subirIcono}
                  disabled={icono.ocupado}
                />
              </label>
              {borrador.icono && (
                <button
                  type="button"
                  className="btn btn--peligro-suave btn--chico"
                  onClick={() => cambiar({ icono: '' })}
                >
                  Quitar
                </button>
              )}
            </div>
            <p className="campo__ayuda">
              Se ve en la pestaña del navegador, en los favoritos y al agregar la tienda a la pantalla del celular. Usá
              una imagen cuadrada, como el dibujo de tu logo sin el texto. Sin ícono se usa el logo.
            </p>
            {icono.error && <p className="aviso aviso--error">{icono.error}</p>}
          </div>
        </fieldset>

        {guardado.error && (
          <p className="aviso aviso--error" role="alert">
            {guardado.error}
          </p>
        )}
        {!sinCambios && (
          <div className="barra-guardar">
            <button
              type="button"
              className="btn btn--suave"
              disabled={guardado.ocupado}
              onClick={() => setBorrador(borradorDe(tienda))}
            >
              Descartar
            </button>
            <button
              type="button"
              className="btn"
              disabled={guardado.ocupado}
              onClick={() => guardado.ejecutar(guardar)}
            >
              {guardado.ocupado ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        )}
      </div>

      <div className="apariencia__vista" aria-label="Vista previa">
        <Muestra tienda={vista} categorias={categorias} productos={enVista} banner={banner} />
      </div>
    </main>
  )
}
