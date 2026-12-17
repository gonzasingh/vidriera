import './marca.css'

export default function Cargando({ mensaje = 'Cargando' }) {
  return (
    <div className="cargando" role="status">
      <span className="cargando__toldo" aria-hidden="true" />
      <span className="sr-only">{mensaje}</span>
    </div>
  )
}
