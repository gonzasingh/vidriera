import { FileXlsIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useCategorias } from '../contexto/Tienda'
import { STOCK_BAJO } from './constantes'
import { actualizarProducto, guardarCosto, sumarStock } from '../servicios/catalogo'
import { formatearPrecio, precioDeVenta } from '../../../compartido/precios.js'
import { useDatos } from './datos'
import CargaExcel from './CargaExcel'
import ProductoEditor from './ProductoEditor'
import { Campo, Cifras, Etiqueta, Icono, NumeroEditable, numeroSeguro, promoValida, useAccion } from './ui'

const ESTADOS = {
  todos: 'Todos',
  agotados: 'Agotados',
  bajo: `Poco stock (${STOCK_BAJO} o menos)`,
  disponibles: 'Con stock',
}

const pasaEstado = (producto, estado) => {
  if (estado === 'agotados') return producto.stock <= 0
  if (estado === 'bajo') return producto.stock > 0 && producto.stock <= STOCK_BAJO
  if (estado === 'disponibles') return producto.stock > 0
  return true
}

const normalizar = (texto = '') =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const ORDENES = {
  lista: (a, b) => (a.order ?? 0) - (b.order ?? 0),
  nombre: (a, b) => a.name.localeCompare(b.name, 'es'),
  precio: (a, b) => a.price - b.price,
  stock: (a, b) => a.stock - b.stock,
}

function EncabezadoOrden({ campo, orden, onOrdenar, className, children }) {
  const activo = orden.campo === campo
  return (
    <th
      scope="col"
      className={className}
      aria-sort={activo ? (orden.sentido === 1 ? 'ascending' : 'descending') : undefined}
    >
      <button type="button" className="tabla__ordenar" onClick={() => onOrdenar(campo)}>
        {children}
        <Icono
          nombre={activo && orden.sentido === -1 ? 'arriba' : 'abajo'}
          className={`icono tabla__flecha${activo ? ' tabla__flecha--activa' : ''}`}
        />
      </button>
    </th>
  )
}

const exigirNumero = (valor) => {
  if (valor === null) throw new Error('Ingresá un número')
  return numeroSeguro(valor)
}

function Stock() {
  const { productos, ventas, pack } = useDatos()
  const { categorias, nombreDe } = useCategorias()
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('')
  const [estado, setEstado] = useState('todos')
  const [orden, setOrden] = useState({ campo: 'lista', sentido: 1 })
  const [editando, setEditando] = useState(null)

  const unidades = productos.reduce((s, p) => s + Math.max(0, p.stock), 0)
  const valorCosto = productos.reduce((s, p) => s + Math.max(0, p.stock) * p.cost, 0)
  const valorVenta = productos.reduce((s, p) => s + Math.max(0, p.stock) * precioDeVenta(p), 0)
  const agotados = productos.filter((p) => p.stock <= 0).length
  const bajos = productos.filter((p) => p.stock > 0 && p.stock <= STOCK_BAJO).length
  const sinCosto = productos.filter((p) => !p.cost).length

  const reservadas = ventas
    .filter((v) => v.status === 'generada')
    .flatMap((v) => v.items ?? [])
    .reduce((acc, item) => ({ ...acc, [item.id]: (acc[item.id] ?? 0) + item.quantity }), {})

  const visibles = productos
    .filter(
      (p) =>
        (!categoria || p.category === categoria) &&
        pasaEstado(p, estado) &&
        normalizar(`${p.name} ${p.presentation ?? ''}`).includes(normalizar(busqueda.trim())),
    )
    .sort((a, b) => ORDENES[orden.campo](a, b) * orden.sentido)

  const ordenarPor = (campo) => setOrden((actual) => ({ campo, sentido: actual.campo === campo ? -actual.sentido : 1 }))

  const productoEditado = editando && !['nuevo', 'excel'].includes(editando) && productos.find((p) => p.id === editando)

  return (
    <main className="panel__contenido">
      <header className="panel__encabezado">
        <div>
          <h1 className="panel__titulo">Stock</h1>
          <p className="panel__bajada">
            Precio, costo y unidades de cada producto. Los cambios de la tabla se guardan solos al salir del campo y se
            ven en la tienda al instante.
          </p>
        </div>
        <div className="acciones">
          <button type="button" className="btn btn--suave" onClick={() => setEditando('excel')}>
            <FileXlsIcon size={18} weight="bold" />
            Cargar desde Excel
          </button>
          <button type="button" className="btn" onClick={() => setEditando('nuevo')}>
            <Icono nombre="mas" />
            Agregar producto
          </button>
        </div>
      </header>

      <Cifras
        items={[
          {
            rotulo: 'Unidades en stock',
            valor: unidades.toLocaleString('es-AR'),
            detalle: `${productos.length} productos`,
          },
          {
            rotulo: 'Valor a costo',
            valor: formatearPrecio(valorCosto),
            detalle: sinCosto > 0 ? `${sinCosto} sin costo cargado` : undefined,
          },
          { rotulo: 'Valor a precio de venta', valor: formatearPrecio(valorVenta) },
          {
            rotulo: 'Agotados · poco stock',
            valor: `${agotados} · ${bajos}`,
            tono: agotados > 0 ? 'error' : bajos > 0 ? 'generada' : undefined,
          },
        ]}
      />

      <section className="seccion" aria-labelledby="titulo-productos">
        <div className="seccion__cabecera">
          <h2 className="seccion__titulo" id="titulo-productos">
            Productos
          </h2>
          <div className="filtros">
            <Campo etiqueta="Buscar">
              <input
                type="search"
                placeholder="Nombre o presentación"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </Campo>
            <Campo etiqueta="Categoría">
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                <option value="">Todas</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Estado">
              <select value={estado} onChange={(e) => setEstado(e.target.value)}>
                {Object.entries(ESTADOS).map(([id, texto]) => (
                  <option key={id} value={id}>
                    {texto}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
        </div>

        <p className="conteo" aria-live="polite">
          {visibles.length} de {productos.length} productos
        </p>

        {visibles.length === 0 ? (
          <div className="vacio">
            <p className="vacio__titulo">
              {productos.length === 0 ? 'Todavía no hay productos' : 'Ningún producto coincide con los filtros'}
            </p>
            {productos.length === 0 && (
              <p>
                Tocá “Agregar producto” para cargar el primero, o “Cargar desde Excel” para subir muchos de una vez.
              </p>
            )}
          </div>
        ) : (
          <div className="tabla-marco">
            <table className="tabla">
              <thead>
                <tr>
                  <EncabezadoOrden campo="nombre" orden={orden} onOrdenar={ordenarPor} className="tabla__producto">
                    Producto
                  </EncabezadoOrden>
                  <EncabezadoOrden campo="precio" orden={orden} onOrdenar={ordenarPor}>
                    Precio
                  </EncabezadoOrden>
                  <th scope="col">Promo</th>
                  <th scope="col">Desde {pack}</th>
                  <th scope="col">Costo</th>
                  <EncabezadoOrden campo="stock" orden={orden} onOrdenar={ordenarPor}>
                    Stock
                  </EncabezadoOrden>
                  <th scope="col">
                    <span className="sr-only">Editar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((producto) => (
                  <FilaProducto
                    key={producto.id}
                    producto={producto}
                    categoria={nombreDe(producto.category)}
                    reservadas={reservadas[producto.id] ?? 0}
                    onEditar={() => setEditando(producto.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editando === 'nuevo' && <ProductoEditor producto={null} onClose={() => setEditando(null)} />}
      {editando === 'excel' && <CargaExcel onClose={() => setEditando(null)} />}
      {productoEditado && <ProductoEditor producto={productoEditado} onClose={() => setEditando(null)} />}
    </main>
  )
}

function FilaProducto({ producto, categoria, reservadas, onEditar }) {
  const { ocupado, error, ejecutar } = useAccion()
  const { id, name, stock } = producto
  const estado = stock <= 0 ? ['error', 'Agotado'] : stock <= STOCK_BAJO ? ['generada', 'Poco stock'] : null

  return (
    <tr>
      <td className="tabla__producto">
        <div className="producto-celda">
          {producto.img ? (
            <img className="producto-celda__foto" src={producto.img} alt="" loading="lazy" />
          ) : (
            <span className="producto-celda__foto producto-celda__foto--vacia">
              <Icono nombre="foto" />
            </span>
          )}
          <div>
            <button type="button" className="producto-celda__nombre" onClick={onEditar}>
              {name}
            </button>
            <p className="producto-celda__meta">
              {categoria}
              {producto.presentation && ` · ${producto.presentation}`}
              {reservadas > 0 && ` · ${reservadas} en pedidos por confirmar`}
            </p>
            {estado && <Etiqueta tono={estado[0]}>{estado[1]}</Etiqueta>}
            {error && (
              <p className="producto-celda__error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </td>
      <td data-etiqueta="Precio">
        <NumeroEditable
          valor={producto.price}
          prefijo="$"
          etiqueta={`Precio de ${name}`}
          onGuardar={async (valor) => actualizarProducto(id, { price: exigirNumero(valor) })}
        />
      </td>
      <td data-etiqueta="Promo">
        <NumeroEditable
          valor={producto.promo ?? null}
          prefijo="$"
          etiqueta={`Precio de promoción de ${name} (vacío: sin promoción; menor al precio)`}
          onGuardar={async (valor) => actualizarProducto(id, { promo: promoValida(valor, producto.price) })}
        />
      </td>
      <td data-etiqueta="Por mayor">
        <NumeroEditable
          valor={producto.priceX10 ?? null}
          prefijo="$"
          etiqueta={`Precio por mayor de ${name} (vacío: sin precio por mayor)`}
          onGuardar={(valor) => actualizarProducto(id, { priceX10: valor > 0 ? numeroSeguro(valor) : null })}
        />
      </td>
      <td data-etiqueta="Costo">
        <NumeroEditable
          valor={producto.cost}
          prefijo="$"
          etiqueta={`Costo de ${name}`}
          onGuardar={async (valor) => guardarCosto(id, exigirNumero(valor))}
        />
      </td>
      <td data-etiqueta="Stock">
        <div className="stepper">
          <button
            type="button"
            className="stepper__boton"
            onClick={() => ejecutar(() => sumarStock(id, -1))}
            disabled={ocupado || stock <= 0}
            aria-label={`Restar una unidad de ${name}`}
          >
            <Icono nombre="menos" />
          </button>
          <NumeroEditable
            valor={stock}
            etiqueta={`Unidades en stock de ${name}`}
            className="stepper__valor"
            onGuardar={async (valor) => actualizarProducto(id, { stock: exigirNumero(valor) })}
          />
          <button
            type="button"
            className="stepper__boton"
            onClick={() => ejecutar(() => sumarStock(id, 1))}
            disabled={ocupado}
            aria-label={`Sumar una unidad de ${name}`}
          >
            <Icono nombre="mas" />
          </button>
        </div>
      </td>
      <td className="tabla__accion">
        <button type="button" className="icono-boton" onClick={onEditar} aria-label={`Editar ${name}`}>
          <Icono nombre="lapiz" />
        </button>
      </td>
    </tr>
  )
}

export default Stock
