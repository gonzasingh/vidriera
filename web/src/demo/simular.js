import { doc, db, setDoc } from '../firebase/sdk'
import { ID_EJEMPLO } from '../modo'
import { crearPedido } from '../servicios/tienda'

let empezo = false

const PEDIDO = {
  tiendaId: ID_EJEMPLO,
  items: [
    {
      id: '6',
      quantity: 2,
      selection: [
        { label: 'Color', value: 'Azul' },
        { label: 'Talle', value: 'M' },
      ],
    },
  ],
  comprador: {
    name: 'Carolina Paredes',
    phone: '383 455-0123',
    address: 'Junín 320',
    city: 'San Fernando del Valle de Catamarca',
  },
}

const escribir = async () => {
  const ahora = new Date()
  const texto = '¿Me hacen precio por 30 buzos para el club?'
  const charla = ['tiendas', ID_EJEMPLO, 'conversaciones', '5493834550188']
  await setDoc(doc(db, ...charla, 'mensajes', '1'), { de: 'cliente', texto, creado: ahora })
  await setDoc(doc(db, ...charla), {
    telefono: '5493834550188',
    nombre: 'Matías Olmos',
    etapa: 'interesado',
    atiende: 'persona',
    motivo: 'Quiere precio por 30 buzos para el club',
    interes: '30 buzos deportivos',
    resumen: 'Consulta por 30 buzos con el escudo del club. Los necesita antes de marzo.',
    ultimoTexto: texto,
    ultimoDe: 'cliente',
    sinLeer: 1,
    ultimoEntrante: ahora,
    actualizado: ahora,
    creado: ahora,
  })
}

export function simularNovedades() {
  if (empezo) return
  empezo = true
  setTimeout(() => crearPedido(PEDIDO).catch(() => {}), 8000)
  setTimeout(() => escribir().catch(() => {}), 26000)
}
