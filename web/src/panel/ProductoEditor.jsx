import { SparkleIcon, StarIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useCategorias, useTienda } from '../contexto/Tienda'
import { actualizarProducto, crearProducto, eliminarProducto, guardarCosto } from '../servicios/catalogo'
import { getFotos } from '../servicios/products'
import { describirFoto } from '../servicios/tienda'
import { miniaturaDe, prepararFoto } from '../utiles/imagen'
import { MAX_FOTOS } from '../../../compartido/tienda.js'
import { permite } from '../../../compartido/planes.js'
import { useDatos } from './datos'
import { Campo, Confirmar, Dialogo, Icono, numeroSeguro, promoValida, useAccion, useDialogo } from './ui'

const MAX_OPCIONES = 5

const enLista = (texto, separador = /[,\n]/) => [
  ...new Set(
    texto
      .split(separador)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
]

const inicial = (producto, categoria) => ({
  name: producto?.name ?? '',
  category: producto?.category ?? categoria,
  presentation: producto?.presentation ?? '',
  container: producto?.container ?? '',
  price: producto ? String(producto.price) : '',
  priceX10: producto?.priceX10 ? String(producto.priceX10) : '',
  promo: producto?.promo ? String(producto.promo) : '',
  cost: producto ? String(producto.cost ?? '') : '',
  stock: String(producto?.stock ?? 0),
  description: producto?.description ?? '',
  features: (producto?.features ?? []).join('\n'),
  tags: (producto?.tags ?? []).join(', '),
})

function Fotos({ fotos, onChange, accion }) {
  const subir = async (evento) => {
    const archivos = [...evento.target.files].slice(0, MAX_FOTOS - fotos.length)
    evento.target.value = ''
    await accion.ejecutar(async () => {
      const nuevas = []
      for (const archivo of archivos) nuevas.push(await prepararFoto(archivo, 1000))
      onChange([...fotos, ...nuevas])
    })
  }

  return (
    <div className="fotos-producto">
      <ul>
        {fotos.map((foto, i) => (
          <li key={foto.slice(-60) + i} className="foto-producto">
            <img src={foto} alt={`Foto ${i + 1}`} />
            <div>
              {i === 0 ? (
                <span className="foto-producto__principal">Portada</span>
              ) : (
                <button
                  type="button"
                  className="icono-boton"
                  onClick={() => onChange([foto, ...fotos.filter((f) => f !== foto)])}
                  aria-label={`Usar la foto ${i + 1} de portada`}
                >
                  <StarIcon size={18} weight="bold" />
                </button>
              )}
              <button
                type="button"
                className="icono-boton icono-boton--peligro"
                onClick={() => onChange(fotos.filter((_, n) => n !== i))}
                aria-label={`Quitar la foto ${i + 1}`}
              >
                <Icono nombre="papelera" />
              </button>
            </div>
          </li>
        ))}
        {fotos.length < MAX_FOTOS && (
          <li>
            <label className="sumar-foto">
              <Icono nombre="foto" />
              {accion.ocupado ? 'Preparando…' : fotos.length === 0 ? 'Subir fotos' : 'Otra foto'}
              <input type="file" accept="image/*" multiple onChange={subir} disabled={accion.ocupado} />
            </label>
          </li>
        )}
      </ul>
      <p className="campo__ayuda">
        Hasta {MAX_FOTOS}. Se achican solas. Las que tienen el fondo recortado quedan mejor.
      </p>
      {accion.error && (
        <p className="aviso aviso--error" role="alert">
          {accion.error}
        </p>
      )}
    </div>
  )
}

function Opciones({ opciones, onChange }) {
  const cambiar = (clave, campo) => (e) =>
    onChange(opciones.map((o) => (o.clave === clave ? { ...o, [campo]: e.target.value } : o)))
  return (
    <fieldset className="grupo">
      <legend className="grupo__titulo">Opciones para elegir</legend>
      <p className="grupo__nota">Talle, color, aroma. Quien compra elige una de cada una antes de sumar al carrito.</p>
      {opciones.map((o) => (
        <div key={o.clave} className="opcion-editor">
          <Campo etiqueta="Opción">
            <input
              list="nombres-opcion"
              maxLength={30}
              placeholder="Talle"
              value={o.label}
              onChange={cambiar(o.clave, 'label')}
            />
          </Campo>
          <Campo etiqueta="Valores, separados por coma">
            <input maxLength={400} placeholder="S, M, L, XL" value={o.texto} onChange={cambiar(o.clave, 'texto')} />
          </Campo>
          <button
            type="button"
            className="icono-boton icono-boton--peligro"
            onClick={() => onChange(opciones.filter((x) => x.clave !== o.clave))}
            aria-label={`Quitar ${o.label || 'la opción'}`}
          >
            <Icono nombre="papelera" />
          </button>
        </div>
      ))}
      <datalist id="nombres-opcion">
        {['Talle', 'Color', 'Aroma', 'Tamaño', 'Sabor', 'Material'].map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {opciones.length < MAX_OPCIONES && (
        <button
          type="button"
          className="btn btn--suave btn--chico"
          onClick={() => onChange([...opciones, { clave: crypto.randomUUID(), label: '', texto: '' }])}
        >
          <Icono nombre="mas" />
          Agregar opción
        </button>
      )}
    </fieldset>
  )
}

function FormularioProducto({ producto }) {
  const { tienda } = useTienda()
  const { productos, pack } = useDatos()
  const { categorias } = useCategorias()
  const { cerrar } = useDialogo()
  const guardado = useAccion()
  const foto = useAccion()
  const etiquetas = useAccion()
  const [datos, setDatos] = useState(() => inicial(producto, categorias[0]?.id ?? ''))
  const [opciones, setOpciones] = useState(() =>
    (producto?.options ?? []).map((o) => ({ clave: o.id, label: o.label, texto: o.choices.join(', ') })),
  )
  const [fotos, setFotos] = useState(producto?.img ? [producto.img] : [])
  const cambioFotos = useRef(false)
  const [confirmando, setConfirmando] = useState(false)
  const ocupado = guardado.ocupado || foto.ocupado

  const id = producto?.id
  useEffect(() => {
    if (!id) return
    getFotos(id).then(
      (lista) => !cambioFotos.current && lista.length > 0 && setFotos(lista),
      () => {},
    )
  }, [id])

  const cambiar = (campo) => (evento) => setDatos((d) => ({ ...d, [campo]: evento.target.value }))
  const ponerFotos = (lista) => {
    cambioFotos.current = true
    setFotos(lista)
  }

  const sugerir = () =>
    etiquetas.ejecutar(async () => {
      const r = await describirFoto({ tiendaId: tienda.id, nombre: datos.name, foto: await miniaturaDe(fotos[0]) })
      setDatos((d) => ({ ...d, tags: enLista(`${d.tags},${r.etiquetas.join(',')}`).join(', ') }))
    })

  const guardar = async (evento) => {
    evento.preventDefault()
    const mayor = numeroSeguro(datos.priceX10)
    const ok = await guardado.ejecutar(async () => {
      const options = opciones
        .map((o) => ({ label: o.label.trim(), choices: enLista(o.texto) }))
        .filter((o) => o.label && o.choices.length > 0)
        .map((o) => ({ id: o.label.toLowerCase(), ...o }))
      const campos = {
        name: datos.name.trim(),
        category: datos.category,
        presentation: datos.presentation.trim(),
        container: datos.container.trim(),
        price: numeroSeguro(datos.price),
        promo: promoValida(datos.promo, datos.price),
        priceX10: mayor > 0 ? mayor : null,
        stock: numeroSeguro(datos.stock),
        description: datos.description.trim(),
        features: enLista(datos.features, '\n'),
        tags: enLista(datos.tags).slice(0, 20),
        options,
      }
      const nuevas = cambioFotos.current || !producto ? fotos : null
      if (nuevas) campos.img = nuevas.length > 0 ? await miniaturaDe(nuevas[0]) : ''
      if (producto) {
        await actualizarProducto(producto.id, campos, nuevas)
        if (numeroSeguro(datos.cost) !== producto.cost) await guardarCosto(producto.id, datos.cost)
      } else {
        await crearProducto(campos, datos.cost, productos, nuevas)
      }
    })
    if (ok) cerrar()
  }

  const eliminar = async () => {
    if (await guardado.ejecutar(() => eliminarProducto(producto.id))) cerrar()
  }

  return (
    <form className="formulario" onSubmit={guardar}>
      <Fotos fotos={fotos} onChange={ponerFotos} accion={foto} />

      <fieldset className="grupo">
        <legend className="grupo__titulo">Producto</legend>
        <div className="campos">
          <Campo etiqueta="Nombre" className="campo--ancho">
            <input required maxLength={120} value={datos.name} onChange={cambiar('name')} />
          </Campo>
          <Campo etiqueta="Categoría">
            <select required value={datos.category} onChange={cambiar('category')}>
              {!categorias.some((c) => c.id === datos.category) && (
                <option value={datos.category}>{datos.category || 'Elegí una categoría'}</option>
              )}
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Presentación" ayuda="Opcional. 50 cc, 90 g">
            <input maxLength={60} value={datos.presentation} onChange={cambiar('presentation')} />
          </Campo>
          <Campo etiqueta="Envase" ayuda="Opcional.">
            <input maxLength={80} value={datos.container} onChange={cambiar('container')} />
          </Campo>
          <Campo etiqueta="Descripción" className="campo--ancho">
            <textarea rows={3} maxLength={1200} value={datos.description} onChange={cambiar('description')} />
          </Campo>
          <Campo etiqueta="Características" ayuda="Una por línea" className="campo--ancho">
            <textarea rows={3} value={datos.features} onChange={cambiar('features')} />
          </Campo>
        </div>
      </fieldset>

      <fieldset className="grupo">
        <legend className="grupo__titulo">Precio y stock</legend>
        <div className="campos">
          <Campo etiqueta="Precio">
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              required
              value={datos.price}
              onChange={cambiar('price')}
            />
          </Campo>
          <Campo etiqueta="Precio de promoción" ayuda="Opcional. La tienda muestra el precio de antes tachado">
            <input type="number" inputMode="numeric" min="0" step="1" value={datos.promo} onChange={cambiar('promo')} />
          </Campo>
          <Campo etiqueta={`Precio desde ${pack} unidades`} ayuda="Por unidad. Vacío: sin precio por mayor">
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={datos.priceX10}
              onChange={cambiar('priceX10')}
            />
          </Campo>
          <Campo etiqueta="Costo" ayuda="Solo lo ves vos">
            <input type="number" inputMode="numeric" min="0" step="1" value={datos.cost} onChange={cambiar('cost')} />
          </Campo>
          <Campo etiqueta="Unidades en stock">
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              required
              value={datos.stock}
              onChange={cambiar('stock')}
            />
          </Campo>
        </div>
      </fieldset>

      <Opciones opciones={opciones} onChange={setOpciones} />

      <fieldset className="grupo">
        <legend className="grupo__titulo">Palabras para encontrarlo</legend>
        <Campo
          etiqueta="Color, material, estilo"
          ayuda="Separadas por coma. No se muestran: las usan el buscador y el agente de WhatsApp."
        >
          <input
            maxLength={400}
            placeholder="beige, gabardina, oversize"
            value={datos.tags}
            onChange={cambiar('tags')}
          />
        </Campo>
        {permite(tienda, 'agente') && fotos.length > 0 && (
          <button type="button" className="btn btn--suave btn--chico" onClick={sugerir} disabled={etiquetas.ocupado}>
            <SparkleIcon size={18} weight="bold" />
            {etiquetas.ocupado ? 'Mirando la foto…' : 'Completar con Gemini'}
          </button>
        )}
        {etiquetas.error && (
          <p className="aviso aviso--error" role="alert">
            {etiquetas.error}
          </p>
        )}
      </fieldset>

      {guardado.error && (
        <p className="aviso aviso--error" role="alert">
          {guardado.error}
        </p>
      )}

      {confirmando ? (
        <Confirmar textoSi="Sí, eliminar producto" onSi={eliminar} onNo={() => setConfirmando(false)} ocupado={ocupado}>
          <p>
            <b>¿Eliminar {producto.name}?</b> Deja de verse en la tienda. Las ventas que ya lo incluyen se conservan.
          </p>
        </Confirmar>
      ) : (
        <div className="acciones acciones--pie">
          {producto && (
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
          <button className="btn" disabled={ocupado}>
            {guardado.ocupado ? 'Guardando…' : producto ? 'Guardar cambios' : 'Agregar producto'}
          </button>
        </div>
      )}
    </form>
  )
}

export default function ProductoEditor({ producto, onClose }) {
  return (
    <Dialogo titulo={producto ? 'Editar producto' : 'Nuevo producto'} onClose={onClose} ancho>
      <FormularioProducto producto={producto} />
    </Dialogo>
  )
}
