import { WhatsappLogoIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useTienda } from '../contexto/Tienda'
import { urlWhatsapp } from '../utiles/whatsapp'
import { CampoTienda } from './FormularioEntrega'

export default function Arrepentimiento() {
  const { tienda } = useTienda()
  const [pedido, setPedido] = useState('')
  const [nombre, setNombre] = useState('')
  const { numero } = tienda.whatsapp
  const mensaje = [
    `Hola, ${tienda.nombre}. Quiero revocar mi compra (botón de arrepentimiento).`,
    `Pedido: ${pedido.trim() || 'sin número'}`,
    `Nombre: ${nombre.trim() || 'sin completar'}`,
  ].join('\n')

  return (
    <main className="pagina pagina--angosta">
      <h1 className="titulo">Botón de arrepentimiento</h1>
      <p>
        Si compraste online, podés arrepentirte dentro de los 10 días corridos desde que recibiste el producto o hiciste
        la compra, lo último que pase. No tiene costo ni hace falta dar explicaciones.
      </p>
      <form className="formulario-tienda" onSubmit={(e) => e.preventDefault()}>
        <CampoTienda
          etiqueta="Número de pedido"
          autoCapitalize="characters"
          maxLength={20}
          value={pedido}
          onChange={(e) => setPedido(e.target.value)}
        />
        <CampoTienda
          etiqueta="Nombre y apellido"
          autoComplete="name"
          maxLength={120}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        {numero ? (
          <a
            className="boton boton--grande"
            href={urlWhatsapp(numero, mensaje)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsappLogoIcon size={22} weight="fill" />
            Pedir la revocación
          </a>
        ) : (
          <p className="nota">Comunicate con {tienda.nombre} con estos datos.</p>
        )}
      </form>
    </main>
  )
}
