import { useState } from 'react'
import { useCategorias } from '../contexto/Tienda'
import Gota from '../vidrio/Gota'
import { formatearPrecio } from '../../../compartido/precios.js'
import { recalcularItems } from '../utiles/ventas'
import { MEDIOS_DE_PAGO } from './constantes'
import { useDatos } from './datos'
import { Campo, Icono } from './ui'

export const claveLinea = (linea) =>
  [linea.id, ...(linea.selection ?? []).map((e) => `${e.label}=${e.value}`)].join('|')

export const describirSeleccion = (selection = []) => selection.map((e) => e.value).join(' · ')

function LineasVenta({ lineas, onChange, productos, minimo = 0 }) {
  const { pack } = useDatos()
  const calculadas = recalcularItems(lineas, pack).items

  const cambiar = (clave, campo) => (evento) =>
    onChange(lineas.map((l) => (l.clave === clave ? { ...l, [campo]: evento.target.value } : l)))

  const quitar = (clave) => onChange(lineas.filter((l) => l.clave !== clave))

  const agregar = (nueva) => {
    const existente = lineas.find((l) => l.clave === nueva.clave)
    if (existente) {
      onChange(
        lineas.map((l) =>
          l.clave === nueva.clave ? { ...l, quantity: String(Number(l.quantity || 0) + nueva.quantity) } : l,
        ),
      )
    } else {
      onChange([...lineas, { ...nueva, quantity: String(nueva.quantity), price: String(nueva.price) }])
    }
  }

  return (
    <div className="lineas-venta">
      {lineas.length > 0 && (
        <ul className="lineas">
          {lineas.map((linea, i) => (
            <li key={linea.clave} className="linea">
              <div className="linea__producto">
                <span className="linea__nombre">{linea.name}</span>
                {linea.selection?.length > 0 && (
                  <span className="linea__detalle">{describirSeleccion(linea.selection)}</span>
                )}
              </div>
              <Campo etiqueta="Cantidad" className="linea__cantidad">
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  required
                  value={linea.quantity}
                  onChange={cambiar(linea.clave, 'quantity')}
                />
              </Campo>
              <Campo etiqueta="Precio unitario" className="linea__precio">
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  required
                  value={linea.price}
                  onChange={cambiar(linea.clave, 'price')}
                />
              </Campo>
              <p className="linea__subtotal">
                <span className="sr-only">Subtotal: </span>
                {formatearPrecio(calculadas[i]?.subtotal ?? 0)}
                {calculadas[i]?.packUnits > 0 && <small>por mayor</small>}
              </p>
              <button
                type="button"
                className="icono-boton icono-boton--peligro"
                onClick={() => quitar(linea.clave)}
                disabled={lineas.length <= minimo}
                aria-label={`Quitar ${linea.name} de la venta`}
              >
                <Icono nombre="papelera" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <AgregarProducto productos={productos} onAgregar={agregar} />
    </div>
  )
}

function AgregarProducto({ productos, onAgregar }) {
  const { categorias, nombreDe } = useCategorias()
  const [id, setId] = useState('')
  const [elecciones, setElecciones] = useState({})
  const [cantidad, setCantidad] = useState('1')

  const producto = productos.find((p) => p.id === id)
  const grupos = producto ? producto.options : []
  const completo = producto && grupos.every((g) => elecciones[g.id]) && Number(cantidad) >= 1

  const otrasCategorias = [...new Set(productos.map((p) => p.category))].filter(
    (c) => !categorias.some((categoria) => categoria.id === c),
  )
  const grupoProductos = [...categorias.map((c) => c.id), ...otrasCategorias]

  const agregar = () => {
    if (!completo) return
    const selection = grupos.map((g) => ({ label: g.label, value: elecciones[g.id] }))
    const linea = {
      id: producto.id,
      name: producto.name,
      selection,
      quantity: Math.floor(Number(cantidad)),
      price: producto.price,
      priceX10: producto.priceX10 ?? null,
    }
    onAgregar({ ...linea, clave: claveLinea(linea) })
    setId('')
    setElecciones({})
    setCantidad('1')
  }

  return (
    <div className="agregar-producto">
      <p className="agregar-producto__titulo">Sumar un producto</p>
      <div className="campos campos--agregar">
        <Campo etiqueta="Producto" className="campo--doble">
          <select
            value={id}
            onChange={(evento) => {
              setId(evento.target.value)
              setElecciones({})
            }}
          >
            <option value="">Elegí un producto</option>
            {grupoProductos.map((categoria) => {
              const deLaCategoria = productos.filter((p) => p.category === categoria)
              if (deLaCategoria.length === 0) return null
              return (
                <optgroup key={categoria} label={nombreDe(categoria)}>
                  {deLaCategoria.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.stock} en stock)
                    </option>
                  ))}
                </optgroup>
              )
            })}
          </select>
        </Campo>

        {grupos.map((grupo) => (
          <Campo key={grupo.id} etiqueta={grupo.label}>
            <select
              value={elecciones[grupo.id] ?? ''}
              onChange={(evento) => setElecciones((a) => ({ ...a, [grupo.id]: evento.target.value }))}
            >
              <option value="">Elegí</option>
              {grupo.choices.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {opcion}
                </option>
              ))}
            </select>
          </Campo>
        ))}

        {producto && (
          <Campo etiqueta="Cantidad">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={cantidad}
              onChange={(evento) => setCantidad(evento.target.value)}
            />
          </Campo>
        )}
      </div>
      <button type="button" className="btn btn--suave btn--chico" onClick={agregar} disabled={!completo}>
        <Icono nombre="mas" />
        Agregar a la venta
      </button>
    </div>
  )
}

export const COBRO_INICIAL = { modo: 'todo', monto: '', medio: 'efectivo' }

export const cobroDe = ({ modo, monto, medio }, total) => {
  if (modo === 'nada') return null
  const amount = modo === 'todo' ? total : Math.min(Number(monto) || 0, total)
  return amount > 0 ? { amount, method: medio } : null
}

export function ElegirCobro({ valor, onChange, total, idBase }) {
  const cambiar = (campo) => (evento) => onChange({ ...valor, [campo]: evento.target.value })

  return (
    <fieldset className="grupo grupo--cobro">
      <legend className="grupo__titulo">¿Cuánto pagó?</legend>
      <div className="segmentado" role="radiogroup" aria-label="¿Cuánto pagó?">
        <Gota hacia="input:checked + span" clave={valor.modo} />
        {[
          ['todo', `Todo (${formatearPrecio(total)})`],
          ['parte', 'Una parte'],
          ['nada', 'Todavía no'],
        ].map(([modo, texto]) => (
          <label key={modo} className="segmentado__opcion">
            <input
              type="radio"
              name={`${idBase}-cobro`}
              value={modo}
              checked={valor.modo === modo}
              onChange={cambiar('modo')}
            />
            <span>{texto}</span>
          </label>
        ))}
      </div>
      {valor.modo !== 'nada' && (
        <div className="campos">
          {valor.modo === 'parte' && (
            <Campo etiqueta="Monto cobrado">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max={total}
                step="1"
                required
                value={valor.monto}
                onChange={cambiar('monto')}
              />
            </Campo>
          )}
          <Campo etiqueta="Medio de pago">
            <select value={valor.medio} onChange={cambiar('medio')}>
              {Object.entries(MEDIOS_DE_PAGO).map(([id, texto]) => (
                <option key={id} value={id}>
                  {texto}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      )}
    </fieldset>
  )
}

export default LineasVenta
