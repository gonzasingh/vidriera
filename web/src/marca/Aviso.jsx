import './marca.css'

export default function Aviso({ titulo, children }) {
  return (
    <main className="aviso-pantalla">
      <h1>{titulo}</h1>
      <p>{children}</p>
    </main>
  )
}
