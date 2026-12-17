import { Link } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'

export default function NoEncontrado({ titulo = 'No encontramos esa página' }) {
  const { a } = useTienda()
  return (
    <main className="pagina pagina--angosta vacio">
      <h1 className="titulo">{titulo}</h1>
      <Link className="boton" to={a()}>
        Ver los productos
      </Link>
    </main>
  )
}
