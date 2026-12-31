import { useId } from 'react'

const OPCIONES = [
  [true, 'Mercado Pago', 'Tarjeta, dinero en cuenta, Rapipago o Pago Fácil. Lo pagás ahora.'],
  [false, 'Coordinar por WhatsApp', 'La tienda te pasa cómo pagar cuando le mandás el pedido.'],
]

export default function ElegirPago({ online, onCambiar }) {
  const id = useId()
  return (
    <fieldset className="envio__opciones elegir-pago">
      <legend>Cómo querés pagar</legend>
      {OPCIONES.map(([valor, nombre, detalle]) => (
        <label key={nombre} className="envio__opcion">
          <input type="radio" name={id} checked={online === valor} onChange={() => onCambiar(valor)} />
          <b className="envio__nombre">{nombre}</b>
          <small className="envio__detalle">{detalle}</small>
        </label>
      ))}
    </fieldset>
  )
}
