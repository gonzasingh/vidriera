import { DownloadSimpleIcon, FileXlsIcon, UploadSimpleIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useCategorias, useTienda } from '../contexto/Tienda'
import { cargarPlanilla } from '../servicios/catalogo'
import { guardarCategorias } from '../servicios/categorias'
import { ErrorVisible } from '../servicios/ventas'
import {
  COLUMNAS,
  QUE_CAMBIA,
  filasParaExportar,
  leerCsv,
  leerPlanilla,
  normalizar,
} from '../../../compartido/planilla.js'
import { formatearPrecio } from '../../../compartido/precios.js'
import { MAX_CATEGORIAS } from '../../../compartido/tienda.js'
import { useDatos } from './datos'
import { Dialogo, Etiqueta, useAccion, useDialogo } from './ui'
import { miniaturaDe, prepararFoto } from '../utiles/imagen'

const VISTA_MAXIMA = 60

const titulosEn = (claves) =>
  COLUMNAS.filter((c) => claves.includes(c.clave))
    .map((c) => c.titulo)
    .join(', ')

const CALCULADAS = /margen|valor del stock|valor stock|ganancia|utilidad|subtotal|total/

const plural = (n, uno, varios) => (n === 1 ? uno : varios.replace('#', n))

const listaDeFilas = (filas) =>
  filas.length === 1 ? `la fila ${filas[0]}` : `las filas ${filas.slice(0, -1).join(', ')} y ${filas.at(-1)}`

const enNegrita = (fila) => fila.map((valor) => ({ value: valor, fontWeight: 'bold', backgroundColor: '#E8EAF4' }))

const SIN_FOTOS = { porFila: new Map(), omitidas: 0 }

async function leerArchivo(archivo) {
  if (/\.csv$/i.test(archivo.name)) return { filas: leerCsv(await archivo.text()), fotos: SIN_FOTOS }
  if (/\.xlsx$/i.test(archivo.name)) {
    const [{ readSheet }, { fotosDelExcel }] = await Promise.all([
      import('read-excel-file/browser'),
      import('../utiles/fotosExcel'),
    ])
    const [filas, fotos] = await Promise.all([readSheet(archivo), fotosDelExcel(archivo).catch(() => SIN_FOTOS)])
    return { filas, fotos }
  }
  throw new ErrorVisible('Subí un archivo .xlsx o .csv. Si es .xls, abrilo en Excel y guardalo como .xlsx.')
}

async function prepararDeLaPlanilla(fotos) {
  const listas = []
  for (const { blob } of fotos ?? []) {
    try {
      listas.push(await prepararFoto(blob, 1000))
    } catch {
      continue
    }
  }
  return listas.length > 0 ? { fotos: listas, img: await miniaturaDe(listas[0]) } : null
}

function Miniatura({ blob, src }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!blob) return undefined
    const url = URL.createObjectURL(blob)
    ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={ref} src={blob ? undefined : src} alt="" />
}

function Elegir({ onArchivo, lectura }) {
  const { tienda } = useTienda()
  const { productos } = useDatos()
  const { nombreDe } = useCategorias()
  const descarga = useAccion()
  const [encima, setEncima] = useState(false)

  const descargar = () =>
    descarga.ejecutar(async () => {
      const { default: writeExcelFile } = await import('write-excel-file/browser')
      const [titulos, ...filas] = filasParaExportar(productos, nombreDe)
      await writeExcelFile([
        {
          sheet: 'Productos',
          data: [enNegrita(titulos), ...filas],
          columns: COLUMNAS.map((c) => ({ width: c.ancho })),
          stickyRowsCount: 1,
        },
        {
          sheet: 'Cómo completarla',
          data: [enNegrita(['Columna', 'Qué va']), ...COLUMNAS.map((c) => [c.titulo, c.ayuda])],
          columns: [{ width: 22 }, { width: 100 }],
        },
      ]).toFile(`productos-${tienda.id}.xlsx`)
    })

  const elegir = (archivos) => archivos?.[0] && onArchivo(archivos[0])

  return (
    <div className="carga">
      <ol className="carga__pasos">
        <li>
          <div>
            <b>Descargá la planilla</b>
            <p>
              {productos.length > 0
                ? `Trae tus ${productos.length} productos. Cambiá lo que quieras y sumá filas para los nuevos.`
                : 'Viene con los títulos de cada columna y una hoja que explica qué va en cada una.'}
            </p>
          </div>
          <button type="button" className="btn btn--suave" onClick={descargar} disabled={descarga.ocupado}>
            <DownloadSimpleIcon size={18} weight="bold" />
            {descarga.ocupado ? 'Armando…' : 'Descargar planilla'}
          </button>
        </li>
        <li>
          <div>
            <b>Completala en Excel o Google Sheets</b>
            <p>
              Una fila por producto. Obligatorios: nombre, categoría y precio al público. Si pegás la foto de cada
              producto en su fila, también se carga.
            </p>
          </div>
        </li>
        <li>
          <div>
            <b>Subila acá</b>
            <p>Antes de guardar te mostramos qué se crea, qué se actualiza y qué filas tienen errores.</p>
          </div>
        </li>
      </ol>
      {descarga.error && (
        <p className="aviso aviso--error" role="alert">
          {descarga.error}
        </p>
      )}
      <label
        className="carga__zona"
        data-encima={encima || undefined}
        onDragOver={(e) => {
          e.preventDefault()
          setEncima(true)
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => {
          e.preventDefault()
          setEncima(false)
          elegir(e.dataTransfer.files)
        }}
      >
        <FileXlsIcon size={34} weight="duotone" />
        <span className="carga__zona-titulo">{lectura.ocupado ? 'Leyendo…' : 'Elegí el archivo o soltalo acá'}</span>
        <span className="carga__zona-nota">.xlsx o .csv, hasta 1000 productos</span>
        <input
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          disabled={lectura.ocupado}
          onChange={(e) => {
            elegir(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      {lectura.error && (
        <p className="aviso aviso--error" role="alert">
          {lectura.error}
        </p>
      )}
    </div>
  )
}

function Revisar({ resultado, onOtro, onListo }) {
  const { productos } = useDatos()
  const { categorias, nombreDe } = useCategorias()
  const { cerrar } = useDialogo()
  const carga = useAccion()
  const [avance, setAvance] = useState(0)
  const { filas, errores, sinCambios, fotosConservadas, ignoradas, categoriasNuevas, archivo, fotos } = resultado
  const nuevos = filas.filter((f) => f.accion === 'crear').length
  const actualizados = filas.length - nuevos
  const conFoto = filas.filter((f) => f.foto).length
  const hayFotos = fotos.porFila.size > 0
  const nombreCategoria = (id) => nombreDe(id) || categoriasNuevas.find((c) => c.id === id)?.nombre || ''
  const calculadas = ignoradas.filter((t) => CALCULADAS.test(normalizar(t)))
  const otrasIgnoradas = ignoradas.filter((t) => !calculadas.includes(t))

  const cargar = () =>
    carga.ejecutar(async () => {
      if (categoriasNuevas.length > 0) await guardarCategorias([...categorias, ...categoriasNuevas])
      const { sinFoto } = await cargarPlanilla({
        filas,
        productos,
        prepararFotos: (fila) => prepararDeLaPlanilla(fotos.porFila.get(fila.fila)),
        alAvanzar: setAvance,
      })
      onListo({
        nuevos,
        actualizados,
        conFoto: conFoto - sinFoto.length,
        sinFoto,
        nuevosSinFoto: filas.filter((f) => f.accion === 'crear' && !f.foto).length,
      })
    })

  return (
    <div className="carga">
      <p className="carga__archivo">
        <FileXlsIcon size={20} weight="duotone" />
        {archivo}
      </p>
      <dl className="carga__resumen">
        <div>
          <dt>Nuevos</dt>
          <dd>{nuevos}</dd>
        </div>
        <div>
          <dt>Se actualizan</dt>
          <dd>{actualizados}</dd>
        </div>
        <div data-tono={errores.length > 0 ? 'error' : undefined}>
          <dt>Con errores</dt>
          <dd>{errores.length}</dd>
        </div>
      </dl>

      {categoriasNuevas.length > 0 && (
        <p className="aviso">
          {categoriasNuevas.length === 1 ? 'Se crea la categoría' : 'Se crean las categorías'}{' '}
          <b>{categoriasNuevas.map((c) => c.nombre).join(', ')}</b>.
        </p>
      )}
      {sinCambios > 0 && (
        <p className="aviso">
          {sinCambios === 1
            ? 'Un producto de la planilla está igual que en tu tienda y se deja como está.'
            : `${sinCambios} productos de la planilla están iguales que en tu tienda y se dejan como están.`}
        </p>
      )}
      {conFoto > 0 && (
        <p className="aviso">
          {plural(conFoto, 'Se suma la foto de 1 producto.', 'Se suman las fotos de # productos.')} Las achicamos para
          que la tienda cargue rápido.
        </p>
      )}
      {fotosConservadas > 0 && (
        <p className="aviso">
          {plural(
            fotosConservadas,
            'Un producto ya tenía fotos y las conserva.',
            '# productos ya tenían fotos y las conservan.',
          )}{' '}
          Para cambiarlas, tocá el producto en Stock.
        </p>
      )}
      {fotos.omitidas > 0 && (
        <p className="aviso">
          {plural(fotos.omitidas, 'Una foto no se puede leer', '# fotos no se pueden leer')} porque están en un formato
          que no es JPG, PNG, GIF ni WebP. Subilas desde cada producto.
        </p>
      )}
      {calculadas.length > 0 && (
        <p className="aviso">
          {plural(calculadas.length, 'No hace falta la columna', 'No hacen falta las columnas')} {calculadas.join(', ')}
          : el panel calcula solo el margen y el valor del stock con el precio de costo.
        </p>
      )}
      {otrasIgnoradas.length > 0 && (
        <p className="aviso">
          Estas columnas no se usan: {otrasIgnoradas.join(', ')}. Las que se leen son {titulosEn(resultado.columnas)}.
        </p>
      )}

      {errores.length > 0 && (
        <section className="carga__errores" aria-labelledby="carga-errores">
          <h3 id="carga-errores">
            {errores.length === 1 ? 'Esta fila no se carga' : `Estas ${errores.length} filas no se cargan`}
          </h3>
          <ul>
            {errores.slice(0, VISTA_MAXIMA).map((e) => (
              <li key={e.fila}>
                <b>Fila {e.fila}</b>
                {e.mensaje}
              </li>
            ))}
          </ul>
          {errores.length > VISTA_MAXIMA && <p>Y {errores.length - VISTA_MAXIMA} más.</p>}
          <p>Corregilas en el archivo y volvé a subirlo: las que ya estén cargadas se actualizan, no se repiten.</p>
        </section>
      )}

      {filas.length > 0 && (
        <div className="tabla-marco carga__tabla">
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col">Fila</th>
                <th scope="col" className="tabla__producto">
                  Producto
                </th>
                <th scope="col">Precio</th>
                <th scope="col">Stock</th>
                <th scope="col">
                  <span className="sr-only">Qué pasa</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filas.slice(0, VISTA_MAXIMA).map((f) => {
                const actual = productos.find((p) => p.id === f.id)
                const nombre = f.campos.name ?? actual?.name
                const precio = f.campos.price ?? actual?.price
                const promo = 'promo' in f.campos ? f.campos.promo : actual?.promo
                const stock = f.campos.stock ?? actual?.stock
                const blob = f.foto ? fotos.porFila.get(f.fila)?.[0]?.blob : null
                const cambios = [
                  ...Object.keys(f.campos).map((k) => QUE_CAMBIA[k]),
                  ...(f.costo === null ? [] : ['costo']),
                  ...(f.foto ? ['fotos'] : []),
                ]
                return (
                  <tr key={f.fila}>
                    <td data-etiqueta="Fila">{f.fila}</td>
                    <td className="tabla__producto">
                      <div className="carga__producto">
                        {hayFotos && (
                          <span className="carga__foto">
                            {(blob || actual?.img) && <Miniatura blob={blob} src={actual?.img} />}
                          </span>
                        )}
                        <div>
                          <b>{nombre}</b>
                          <span className="carga__meta">
                            {f.accion === 'crear'
                              ? [nombreCategoria(f.campos.category), f.foto && 'con foto'].filter(Boolean).join(' · ')
                              : `Cambia: ${cambios.join(', ')}`}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td data-etiqueta="Precio">
                      {promo ? (
                        <>
                          {formatearPrecio(promo)} <del>{formatearPrecio(precio)}</del>
                        </>
                      ) : (
                        formatearPrecio(precio)
                      )}
                    </td>
                    <td data-etiqueta="Stock">{stock}</td>
                    <td className="tabla__accion">
                      {f.accion === 'crear' ? (
                        <Etiqueta tono="ok">Nuevo</Etiqueta>
                      ) : (
                        <Etiqueta tono="generada">Se actualiza</Etiqueta>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {filas.length > VISTA_MAXIMA && <p className="carga__mas">Y {filas.length - VISTA_MAXIMA} productos más.</p>}
        </div>
      )}

      {carga.error && (
        <p className="aviso aviso--error" role="alert">
          {carga.error} Lo que alcanzó a guardarse quedó guardado: si volvés a subir el archivo, se actualiza sin
          repetirse.
        </p>
      )}

      <div className="acciones acciones--pie">
        <button type="button" className="btn btn--suave" onClick={onOtro} disabled={carga.ocupado}>
          <UploadSimpleIcon size={18} weight="bold" />
          Otro archivo
        </button>
        <span className="acciones__relleno" />
        <button type="button" className="btn btn--suave" onClick={cerrar} disabled={carga.ocupado}>
          Cancelar
        </button>
        <button type="button" className="btn" onClick={cargar} disabled={carga.ocupado || filas.length === 0}>
          {carga.ocupado
            ? `Guardando… ${Math.round(avance * 100)}%`
            : filas.length === 1
              ? 'Cargar 1 producto'
              : `Cargar ${filas.length} productos`}
        </button>
      </div>
    </div>
  )
}

function Listo({ nuevos, actualizados, conFoto, sinFoto, nuevosSinFoto }) {
  const { cerrar } = useDialogo()
  const partes = [
    nuevos > 0 && `${nuevos} ${nuevos === 1 ? 'producto nuevo' : 'productos nuevos'}`,
    actualizados > 0 && `${actualizados} ${actualizados === 1 ? 'actualizado' : 'actualizados'}`,
  ].filter(Boolean)
  return (
    <div className="carga">
      <p className="aviso" role="status">
        <b>Listo: {partes.join(' y ')}.</b> Ya se ven en la tienda.
        {conFoto > 0 &&
          ` ${plural(conFoto, 'Se cargó la foto de 1 producto.', 'Se cargaron las fotos de # productos.')}`}
        {nuevosSinFoto > 0 && sinFoto.length === 0 && ' Para sumar fotos, tocá cada producto en la tabla de Stock.'}
      </p>
      {sinFoto.length > 0 && (
        <p className="aviso aviso--error" role="alert">
          No pudimos leer la foto de {listaDeFilas(sinFoto)}. Subila desde el producto, en la tabla de Stock.
        </p>
      )}
      <div className="acciones acciones--pie">
        <span className="acciones__relleno" />
        <button type="button" className="btn" onClick={cerrar}>
          Cerrar
        </button>
      </div>
    </div>
  )
}

function Carga() {
  const { productos } = useDatos()
  const { categorias } = useCategorias()
  const lectura = useAccion()
  const [resultado, setResultado] = useState(null)
  const [listo, setListo] = useState(null)

  const leer = (archivo) =>
    lectura.ejecutar(async () => {
      const { filas, fotos } = await leerArchivo(archivo)
      const leido = leerPlanilla(filas, {
        productos,
        categorias,
        maxCategorias: MAX_CATEGORIAS,
        filasConFoto: new Set(fotos.porFila.keys()),
      })
      if (leido.error) throw new ErrorVisible(leido.error)
      setResultado({ ...leido, archivo: archivo.name, fotos })
    })

  if (listo) return <Listo {...listo} />
  if (resultado) return <Revisar resultado={resultado} onOtro={() => setResultado(null)} onListo={setListo} />
  return <Elegir onArchivo={leer} lectura={lectura} />
}

export default function CargaExcel({ onClose }) {
  return (
    <Dialogo titulo="Cargar desde Excel" subtitulo="Muchos productos de una vez" onClose={onClose} ancho>
      <Carga />
    </Dialogo>
  )
}
