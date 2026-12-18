import { TruckIcon } from '@phosphor-icons/react'
import { useId, useState } from 'react'
import { useCart } from '../contexto/Carrito'
import { formatearPrecio } from '../../../compartido/precios.js'

export const precioDeEnvio = (opcion) => {
  if (opcion.id === 'retiro') return 'Sin cargo'
  if (opcion.id === 'uber') return 'Se paga en Uber'
  if (opcion.id === 'coordinar') return 'A coordinar'
  return formatearPrecio(opcion.precio)
}

const enLista = (nombres) =>
  nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0]

export default function CalcularEnvio({ error: errorExterno }) {
  const { envio } = useCart()
  const [cp, setCp] = useState(envio.cp)
  const [editando, setEditando] = useState(false)
  const [aviso, setAviso] = useState('')
  const id = useId()
  const hay = envio.opciones.length > 0
  const mostrarFormulario = editando || (!hay && !envio.cargando) || (!hay && !envio.cp)

  const calcular = (e) => {
    e.preventDefault()
    const limpio = cp.replace(/\D/g, '')
    if (limpio.length !== 4) return setAviso('Escribí los 4 números de tu código postal, por ejemplo 1425.')
    setAviso('')
    setEditando(false)
    envio.calcular(cp)
  }

  return (
    <section className="envio" aria-labelledby={`${id}-titulo`}>
      <div className="envio__cabeza">
        <TruckIcon size={22} aria-hidden="true" />
        <h2 id={`${id}-titulo`}>Envío</h2>
        {hay && !editando && (
          <p className="envio__cp">
            CP {envio.cp}
            <button type="button" className="boton-texto" onClick={() => setEditando(true)}>
              Cambiar
            </button>
          </p>
        )}
      </div>

      {mostrarFormulario && (
        <form className="envio__formulario" onSubmit={calcular} noValidate>
          <label htmlFor={`${id}-cp`}>Tu código postal</label>
          <div className="envio__fila">
            <input
              id={`${id}-cp`}
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={8}
              placeholder="Por ejemplo, 1425"
              value={cp}
              aria-invalid={Boolean(aviso) || undefined}
              onChange={(e) => {
                setCp(e.target.value)
                setAviso('')
              }}
            />
            <button className="boton boton--segundo" disabled={envio.cargando}>
              {envio.cargando ? 'Calculando…' : 'Calcular'}
            </button>
          </div>
        </form>
      )}

      {(aviso || envio.error || errorExterno) && (
        <p className="nota nota--error" role="alert">
          {aviso || envio.error || errorExterno}
        </p>
      )}

      {envio.cargando && !mostrarFormulario && (
        <p className="nota" role="status">
          Calculando el envío al CP {envio.cp}…
        </p>
      )}

      {hay && (
        <fieldset className="envio__opciones" aria-busy={envio.cargando || undefined}>
          <legend className="sr-only">Elegí cómo te llega</legend>
          {envio.opciones.map((opcion) => (
            <label key={opcion.id} className="envio__opcion">
              <input
                type="radio"
                name={`${id}-opcion`}
                checked={envio.elegida?.id === opcion.id}
                onChange={() => envio.elegir(opcion.id)}
              />
              <b className="envio__nombre">{opcion.nombre}</b>
              <span className="envio__precio">{precioDeEnvio(opcion)}</span>
              {opcion.detalle && <small className="envio__detalle">{opcion.detalle}</small>}
            </label>
          ))}
        </fieldset>
      )}

      {hay && envio.fallidos.length > 0 && (
        <p className="nota">
          {enLista(envio.fallidos)} no respondió. Si preferís{' '}
          {envio.fallidos.length > 1 ? 'esas empresas' : 'esa empresa'}, lo vemos por WhatsApp.
        </p>
      )}
    </section>
  )
}
