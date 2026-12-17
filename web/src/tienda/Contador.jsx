import { MinusIcon, PlusIcon } from '@phosphor-icons/react'

export default function Contador({ valor, maximo, onCambiar, nombre }) {
  return (
    <div className="contador" role="group" aria-label={`Cantidad de ${nombre}`}>
      <button type="button" onClick={() => onCambiar(valor - 1)} disabled={valor <= 1} aria-label="Una menos">
        <MinusIcon size={18} weight="bold" />
      </button>
      <output>{valor}</output>
      <button type="button" onClick={() => onCambiar(valor + 1)} disabled={valor >= maximo} aria-label="Una más">
        <PlusIcon size={18} weight="bold" />
      </button>
    </div>
  )
}
