import { CheckIcon, PlusIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { descuentoPromo, enPromo, formatearPrecio, precioDeVenta, precioPorMayor } from '../../../compartido/precios.js'

export function Foto({ producto, className = '' }) {
  return producto.img ? (
    <img className={className} src={producto.img} alt="" loading="lazy" decoding="async" />
  ) : (
    <span className={`sin-foto ${className}`} aria-hidden="true">
      {producto.name[0]}
    </span>
  )
}

export default function TarjetaProducto({ producto, indice = 0, alSumar }) {
  const { tienda, a, muestra } = useTienda()
  const [sumado, setSumado] = useState(false)
  const agotado = producto.stock <= 0
  const mayor = precioPorMayor(producto)
  const directo = alSumar && producto.options.length === 0 && !agotado
  const ruta = a(`/producto/${producto.id}`)
  const Enlace = muestra ? 'span' : Link
  const destino = muestra ? {} : { to: ruta }

  useEffect(() => {
    if (!sumado) return undefined
    const reloj = setTimeout(() => setSumado(false), 1400)
    return () => clearTimeout(reloj)
  }, [sumado])

  return (
    <article className="producto" data-agotado={agotado || undefined} style={{ '--i': indice % 3 }}>
      <Enlace className="producto__foto" {...destino} tabIndex={-1} aria-hidden="true">
        <Foto producto={producto} />
      </Enlace>
      {enPromo(producto) && !agotado && <span className="producto__promo">−{descuentoPromo(producto)}%</span>}
      <div className="producto__datos">
        <h3>
          <Enlace className="producto__enlace" {...destino}>
            {producto.name}
          </Enlace>
        </h3>
        <p className="producto__precio">
          {formatearPrecio(precioDeVenta(producto))}
          {enPromo(producto) && (
            <del>
              <span className="oculto">Antes: </span>
              {formatearPrecio(producto.price)}
            </del>
          )}
        </p>
        {agotado ? (
          <p className="producto__nota">Sin stock</p>
        ) : (
          mayor && (
            <p className="producto__nota">
              {formatearPrecio(mayor)} desde {tienda.compra.pack}
            </p>
          )
        )}
      </div>
      {!agotado &&
        (directo ? (
          <button
            type="button"
            className="producto__sumar"
            data-sumado={sumado || undefined}
            aria-label={`Agregar ${producto.name} al carrito`}
            onClick={() => {
              alSumar(producto)
              setSumado(true)
            }}
          >
            {sumado ? <CheckIcon size={20} weight="bold" /> : <PlusIcon size={20} weight="bold" />}
          </button>
        ) : (
          <Enlace className="producto__sumar" {...destino} aria-label={`Elegir opciones de ${producto.name}`}>
            <PlusIcon size={20} weight="bold" />
          </Enlace>
        ))}
    </article>
  )
}
