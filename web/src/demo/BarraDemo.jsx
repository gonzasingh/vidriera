import { Link, NavLink, useLocation } from 'react-router-dom'
import { ES_DEMO, ID_EJEMPLO } from '../modo'
import './demo.css'

export default function BarraDemo() {
  const { pathname } = useLocation()
  const base = `/${ID_EJEMPLO}`
  const enPanel = pathname.startsWith(`${base}/panel`)

  if (!ES_DEMO && !pathname.startsWith(base)) return null
  return (
    <nav className="barra-demo" aria-label="Recorrer la demo">
      {ES_DEMO ? (
        <NavLink to="/" end>
          Página de venta
        </NavLink>
      ) : (
        <a href="/">Volver</a>
      )}
      <Link to={base} className={pathname.startsWith(base) && !enPanel ? 'active' : undefined}>
        Tienda
      </Link>
      <NavLink to={`${base}/panel`}>Panel del cliente</NavLink>
      {ES_DEMO && <NavLink to="/admin">Cuenta maestra</NavLink>}
    </nav>
  )
}
