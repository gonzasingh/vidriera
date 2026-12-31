import { HandbagIcon, TrashIcon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useCart } from '../contexto/Carrito'
import { useTienda } from '../contexto/Tienda'
import { cobraOnline } from '../../../compartido/pagos.js'
import { formatearPrecio } from '../../../compartido/precios.js'
import CalcularEnvio, { precioDeEnvio } from './CalcularEnvio'
import Contador from './Contador'
import { Foto } from './TarjetaProducto'

export function Resumen({ subtotal, discount, totalPrice, envio = null, calculadora = null, children }) {
  const { tienda } = useTienda()
  return (
    <aside className="resumen">
      {calculadora}
      <dl>
        {discount > 0 && (
          <>
            <div>
              <dt>Subtotal</dt>
              <dd>{formatearPrecio(subtotal)}</dd>
            </div>
            <div>
              <dt>Descuento por {tienda.compra.pack} o más</dt>
              <dd>-{formatearPrecio(discount)}</dd>
            </div>
          </>
        )}
        {envio && (
          <>
            {discount === 0 && envio.precio > 0 && (
              <div>
                <dt>Productos</dt>
                <dd>{formatearPrecio(totalPrice)}</dd>
              </div>
            )}
            <div>
              <dt>{envio.nombre}</dt>
              <dd>{precioDeEnvio(envio)}</dd>
            </div>
          </>
        )}
        <div className="resumen__total">
          <dt>Total</dt>
          <dd>{formatearPrecio(totalPrice + (envio?.precio ?? 0))}</dd>
        </div>
      </dl>
      {children}
    </aside>
  )
}

export default function PaginaCarrito() {
  const { tienda, a } = useTienda()
  const { lines, subtotal, discount, totalPrice, getQuantity, cambiarCantidad, removeItem, clear, envio } = useCart()

  if (lines.length === 0) {
    return (
      <main className="pagina pagina--angosta vacio">
        <span className="vacio__icono">
          <HandbagIcon size={40} />
        </span>
        <h1 className="titulo">Tu carrito está vacío</h1>
        <p>Cuando agregues algo, lo vas a ver acá.</p>
        <Link className="boton" to={a()}>
          Ver los productos
        </Link>
      </main>
    )
  }

  return (
    <main className="pagina">
      <div className="catalogo__cabeza">
        <h1 className="titulo">Tu carrito</h1>
        <button type="button" className="boton-texto" onClick={clear}>
          Vaciar
        </button>
      </div>
      <div className="dos-columnas">
        <ul className="lineas-carrito">
          {lines.map((linea) => (
            <li key={linea.lineId} className="linea-carrito">
              <Link className="linea-carrito__foto" to={a(`/producto/${linea.id}`)} tabIndex={-1} aria-hidden="true">
                <Foto producto={linea} />
              </Link>
              <div className="linea-carrito__datos">
                <Link to={a(`/producto/${linea.id}`)}>{linea.name}</Link>
                {linea.selection.length > 0 && <p>{linea.selection.map((s) => `${s.label} ${s.value}`).join(', ')}</p>}
                {linea.unidadesPack > 0 && (
                  <p>
                    {linea.unidadesPack} a {formatearPrecio(linea.priceX10)}
                  </p>
                )}
              </div>
              <p className="linea-carrito__precio">{formatearPrecio(linea.subtotal)}</p>
              <div className="linea-carrito__acciones">
                <Contador
                  valor={linea.quantity}
                  maximo={linea.quantity + linea.stock - getQuantity(linea.id)}
                  onCambiar={(n) => cambiarCantidad(linea.lineId, n)}
                  nombre={linea.name}
                />
                <button
                  type="button"
                  className="quitar"
                  onClick={() => removeItem(linea.lineId)}
                  aria-label={`Quitar ${linea.name}`}
                >
                  <TrashIcon size={20} />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <Resumen
          subtotal={subtotal}
          discount={discount}
          totalPrice={totalPrice}
          envio={envio.elegida}
          calculadora={envio.activo && <CalcularEnvio />}
        >
          <Link className="boton boton--grande" to={a('/finalizar')}>
            Finalizar compra
          </Link>
          <p className="nota">
            {cobraOnline(tienda)
              ? `Pagás con Mercado Pago o coordinás ${envio.activo ? '' : 'el envío y el pago '}por WhatsApp.`
              : envio.activo
                ? 'El pago se coordina por WhatsApp.'
                : 'El envío y el pago se coordinan por WhatsApp.'}
          </p>
        </Resumen>
      </div>
    </main>
  )
}
