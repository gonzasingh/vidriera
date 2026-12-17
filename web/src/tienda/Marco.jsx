import { useMemo } from 'react'
import { tokensDe } from '../tema'
import './tienda.css'
import './estilos/material.css'
import './estilos/vidrio.css'
import './estilos/neumorfismo.css'

export default function Marco({ tienda, className = '', children, ...resto }) {
  const { vars, oscuro } = useMemo(() => tokensDe(tienda.colores, tienda.estilo), [tienda.colores, tienda.estilo])

  return (
    <div
      className={`tienda ${className}`}
      data-estilo={tienda.estilo}
      data-tono={oscuro ? 'oscuro' : 'claro'}
      style={vars}
      {...resto}
    >
      {tienda.estilo === 'vidrio' && (
        <div className="manchas" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      <div className="tienda__cuerpo">{children}</div>
    </div>
  )
}
