import { HandbagIcon, UserIcon } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { ProveedorTienda, contextoDeMuestra } from '../contexto/Tienda'
import { limpiarDiapositiva } from '../servicios/banners'
import { adaptarProducto } from '../servicios/products'
import { Lamina } from './Banner'
import { Marca } from './Barra'
import Marco from './Marco'
import TarjetaProducto from './TarjetaProducto'

export default function Muestra({ tienda, categorias, productos, banner, cantidad = 4, className = '' }) {
  const valor = useMemo(() => contextoDeMuestra(tienda, categorias), [tienda, categorias])
  const lista = useMemo(() => productos.slice(0, cantidad).map((p) => adaptarProducto(p.id, p)), [productos, cantidad])
  const lamina = useMemo(() => banner && limpiarDiapositiva(banner), [banner])

  return (
    <ProveedorTienda valor={valor}>
      <div className={`muestra ${className}`} inert>
        <Marco tienda={valor.tienda}>
          <div className="barra-lugar">
            <div className="barra">
              {valor.tienda.estilo === 'vidrio' && <span className="barra__vidrio" />}
              <span className="marca">
                <Marca tienda={valor.tienda} />
              </span>
              <div className="barra__categorias">
                {categorias.slice(0, 5).map((c, i) => (
                  <span key={c.id} className={i === 0 ? 'active' : ''}>
                    {c.nombre}
                  </span>
                ))}
              </div>
              <div className="barra__acciones">
                <span className="redondo">
                  <UserIcon size={22} />
                </span>
                <span className="redondo bolsa">
                  <HandbagIcon size={22} weight="fill" />
                  <span className="bolsa__cantidad">2</span>
                </span>
              </div>
            </div>
          </div>
          <div className="pagina">
            {lamina && (
              <div className="banner">
                <Lamina slide={lamina} titulo="p" />
              </div>
            )}
            <div className="catalogo">
              <div className="fichas">
                <span aria-current="page">Todo</span>
                {categorias.slice(0, 4).map((c) => (
                  <span key={c.id}>{c.nombre}</span>
                ))}
              </div>
              <div className="grilla">
                {lista.map((p, i) => (
                  <TarjetaProducto key={p.id} producto={p} indice={i} />
                ))}
              </div>
            </div>
          </div>
        </Marco>
      </div>
    </ProveedorTienda>
  )
}
