import {
  ClockIcon,
  CreditCardIcon,
  InstagramLogoIcon,
  MapPinIcon,
  TruckIcon,
  WhatsappLogoIcon,
} from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { urlWhatsapp } from '../utiles/whatsapp'
import { MARCA } from '../marca/contacto'
import { AlInicio, Marca } from './Barra'

export default function Pie() {
  const { tienda, a } = useTienda()
  const datos = [
    [TruckIcon, 'Envíos', tienda.envios],
    [CreditCardIcon, 'Pagos', tienda.pagos],
    [ClockIcon, 'Horarios', tienda.horarios],
    [MapPinIcon, 'Dónde estamos', tienda.direccion],
  ].filter(([, , texto]) => texto)

  return (
    <footer className="pie">
      {datos.length > 0 && (
        <dl className="pie__datos">
          {datos.map(([Icono, titulo, texto]) => (
            <div key={titulo}>
              <Icono size={24} />
              <dt>{titulo}</dt>
              <dd>{texto}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="pie__base">
        <div className="pie__marca">
          <AlInicio className="pie__inicio">
            <Marca tienda={tienda} />
          </AlInicio>
          {tienda.descripcion && <p>{tienda.descripcion}</p>}
        </div>
        <div className="pie__redes">
          {tienda.whatsapp.numero && (
            <a
              href={urlWhatsapp(tienda.whatsapp.numero, `Hola, ${tienda.nombre}.`)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsappLogoIcon size={22} />
              WhatsApp
            </a>
          )}
          {tienda.instagram && (
            <a href={`https://www.instagram.com/${tienda.instagram}`} target="_blank" rel="noopener noreferrer">
              <InstagramLogoIcon size={22} />@{tienda.instagram}
            </a>
          )}
        </div>
        <div className="pie__legal">
          <Link className="boton boton--segundo" to={a('/arrepentimiento')}>
            Botón de arrepentimiento
          </Link>
          <p>
            Tienda hecha con <Link to="/">{MARCA}</Link>
          </p>
        </div>
      </div>
    </footer>
  )
}
