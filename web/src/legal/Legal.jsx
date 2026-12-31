import { useLayoutEffect } from 'react'
import { Link } from 'react-router-dom'
import Marca from '../marca/Marca'
import { CONTACTO, MARCA, TITULAR } from '../marca/contacto'
import { DIAS_PRUEBA } from '../../../compartido/planes.js'
import { linkWhatsApp } from '../../../compartido/telefono.js'
import './legal.css'

const ACTUALIZADO = '30 de diciembre de 2026'

function Contacto() {
  if (CONTACTO.email) return <a href={`mailto:${CONTACTO.email}`}>{CONTACTO.email}</a>
  if (CONTACTO.whatsapp) {
    return (
      <a href={linkWhatsApp(CONTACTO.whatsapp)} target="_blank" rel="noopener noreferrer">
        nuestro WhatsApp
      </a>
    )
  }
  return <Link to="/">el formulario de la página principal</Link>
}

const titular = [TITULAR.nombre, TITULAR.cuit && `CUIT ${TITULAR.cuit}`, TITULAR.domicilio].filter(Boolean).join(', ')

const DOCUMENTOS = {
  terminos: {
    titulo: 'Términos del servicio',
    partes: [
      [
        'Qué es',
        <p key="a">
          {MARCA} es un servicio para que comercios y emprendimientos tengan una tienda online propia, un panel para
          manejarla y, en el plan Pro, un agente que atiende su WhatsApp. {titular && `Lo presta ${titular}.`}
        </p>,
      ],
      [
        'La tienda y el acceso',
        <ul key="a">
          <li>
            Creamos la tienda con los datos que nos das y te entregamos un usuario y una contraseña. Lo que se haga con
            ellos cuenta como hecho por vos.
          </li>
          <li>
            Nosotros podemos entrar a tu panel con una cuenta propia para darte asistencia y mantener el servicio.
          </li>
          <li>Lo que publicás tiene que ser cierto y tuyo: productos, precios, stock, fotos y marcas.</li>
        </ul>,
      ],
      [
        'Prueba, planes y baja',
        <ul key="a">
          <li>La prueba dura {DIAS_PRUEBA} días, no tiene cargo e incluye las funciones del Pro.</li>
          <li>El precio de cada plan es el que acordamos al contratar. Si cambia, te avisamos 30 días antes.</li>
          <li>Si un mes queda sin pagar podemos pausar la tienda. Pausar no borra tus datos.</li>
          <li>
            Podés dejar el servicio cuando quieras. Si sos consumidor y contrataste a distancia, tenés 10 días corridos
            para arrepentirte sin costo. Pedilo por <Contacto />.
          </li>
        </ul>,
      ],
      [
        'Las ventas',
        <ul key="a">
          <li>
            La compraventa es entre vos y tu cliente. {MARCA} no cobra, no guarda datos de tarjetas ni interviene en el
            pago o el envío. Si conectás Mercado Pago, el pago se hace en su sitio y la plata va directo a tu cuenta,
            con las condiciones y la comisión que tengas con ellos.
          </li>
          <li>
            Sos responsable por los productos, la facturación, los cambios y las obligaciones de defensa del consumidor.
            La tienda incluye el botón de arrepentimiento, y los pedidos que lleguen por ahí los respondés vos.
          </li>
        </ul>,
      ],
      [
        'El agente de WhatsApp',
        <ul key="a">
          <li>
            Usa la cuenta de Gemini y el número de WhatsApp que conectás vos. Los límites y los costos de Google y de
            Meta corren por tu cuenta.
          </li>
          <li>Puede equivocarse. Revisá las conversaciones y los pedidos antes de entregar.</li>
          <li>
            La conexión con código QR no es la vía oficial de WhatsApp: Meta puede limitar o bloquear el número. No
            respondemos por esas decisiones.
          </li>
          <li>No se puede usar para mandar publicidad a personas que no te escribieron.</li>
        </ul>,
      ],
      [
        'Disponibilidad y responsabilidad',
        <p key="a">
          Trabajamos para que el servicio ande siempre, pero puede haber cortes propios o de los proveedores. En la
          medida en que la ley lo permita, nuestra responsabilidad llega hasta lo que pagaste en los últimos tres meses,
          salvo dolo o culpa grave.
        </p>,
      ],
      [
        'Ley aplicable',
        <p key="a">
          Rige la ley argentina{TITULAR.jurisdiccion ? `, con los tribunales de ${TITULAR.jurisdiccion}` : ''}. Si sos
          consumidor, podés reclamar en los de tu domicilio.
        </p>,
      ],
    ],
  },
  privacidad: {
    titulo: 'Política de privacidad',
    partes: [
      [
        'Qué datos guardamos',
        <ul key="a">
          <li>De quien pide una tienda: nombre, negocio, WhatsApp y lo que escriba en el formulario.</li>
          <li>De cada tienda: su ficha, productos, ventas, caja y accesos.</li>
          <li>De quien compra: nombre, teléfono, dirección, email si crea una cuenta y lo que pidió.</li>
          <li>
            De quien escribe al WhatsApp de una tienda con plan Pro: su número, nombre de perfil, los mensajes y un
            resumen de lo que busca.
          </li>
        </ul>,
      ],
      [
        'Para qué',
        <p key="a">
          Para tomar y entregar pedidos, responder consultas, darle asistencia a cada tienda y mantener el servicio. No
          vendemos datos ni los usamos para publicidad.
        </p>,
      ],
      [
        'Quién es responsable',
        <p key="a">
          Cada tienda es responsable de los datos de sus clientes. {MARCA} los guarda y los procesa por cuenta de la
          tienda. Para ver, corregir o borrar tus datos, escribile a la tienda donde compraste o a <Contacto />.
        </p>,
      ],
      [
        'Con quién se comparten',
        <ul key="a">
          <li>Google Firebase guarda la base de datos y las cuentas. Vercel aloja el sitio.</li>
          <li>
            En el plan Pro, los mensajes, fotos y audios que recibe la tienda se mandan a Google Gemini para armar la
            respuesta, con la cuenta de la tienda. En el nivel gratuito, Google puede usarlos para mejorar sus
            productos.
          </li>
          <li>Los mensajes pasan por WhatsApp, de Meta.</li>
          <li>
            Si elegís pagar con Mercado Pago, le mandamos tu nombre, tu email si tenés cuenta y el detalle del pedido.
            Los datos de la tarjeta los cargás en su sitio y no pasan por acá.
          </li>
          <li>Estos proveedores pueden guardar datos fuera de Argentina.</li>
        </ul>,
      ],
      [
        'En tu navegador',
        <p key="a">
          Guardamos el carrito y la sesión para que no se pierdan al recargar. No usamos cookies de publicidad ni de
          seguimiento.
        </p>,
      ],
      [
        'Cuánto tiempo',
        <p key="a">
          Mientras la tienda esté activa. Cuando se da de baja, se borran sus datos, ventas y conversaciones.
        </p>,
      ],
      [
        'Tus derechos',
        <p key="a">
          Podés pedir acceso, corrección o borrado de tus datos según la Ley 25.326. La Agencia de Acceso a la
          Información Pública recibe las denuncias y reclamos de quienes resulten afectados por incumplimientos de esa
          ley.
        </p>,
      ],
    ],
  },
}

export default function Legal({ doc }) {
  const { titulo, partes } = DOCUMENTOS[doc]

  useLayoutEffect(() => {
    document.title = `${titulo}, ${MARCA}`
    window.scrollTo(0, 0)
  }, [titulo])

  return (
    <div className="legal">
      <Link to="/">
        <Marca tam={38} />
      </Link>
      <main>
        <h1>{titulo}</h1>
        <p>Actualizado el {ACTUALIZADO}.</p>
        {partes.map(([nombre, texto]) => (
          <section key={nombre}>
            <h2>{nombre}</h2>
            {texto}
          </section>
        ))}
      </main>
    </div>
  )
}
