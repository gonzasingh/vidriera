import { normalizar } from '../../../compartido/buscador.js'
import { formatearPrecio } from '../../../compartido/precios.js'

const texto = (t) => ({ role: 'model', parts: [{ text: t }] })
const llamar = (...llamadas) => ({
  role: 'model',
  parts: llamadas.map(([name, args]) => ({ functionCall: { name, args } })),
})

const dato = (sistema, nombre) => new RegExp(`^- ${nombre}: (.+)$`, 'm').exec(sistema)?.[1] ?? ''

const respuestasDe = (contenidos) =>
  contenidos.flatMap((c) => c.parts.filter((p) => p.functionResponse).map((p) => p.functionResponse))

const hablado = (contenidos, rol) =>
  contenidos.filter((c) => c.role === rol).flatMap((c) => c.parts.filter((p) => p.text).map((p) => p.text))

const listar = (nombres) => nombres.join(', ').replace(/, ([^,]*)$/, ' y $1')

const TALLES = ['xs', 's', 'm', 'l', 'xl', 'xxl']

function responderConDatos(respuestas, sistema, palabras) {
  const { name, response } = respuestas.at(-1)
  if (name === 'derivar_a_persona')
    return texto('Te paso con alguien del equipo, que ya tiene todo el detalle. En un rato te escriben por acá.')
  if (name === 'crear_pedido') {
    const pagos = dato(sistema, 'Formas de pago')
    return texto(
      `Listo, anoté tu pedido ${response.numero_de_pedido} por ${formatearPrecio(response.total)}.${pagos ? ` Podés pagar así: ${pagos}` : ''}`,
    )
  }
  if (name === 'cotizar_pedido') {
    return texto(
      response.error ??
        `Serían ${formatearPrecio(response.total)}. ¿Me pasás tu nombre y la dirección, o lo retirás por el local?`,
    )
  }
  if (name === 'buscar_productos') {
    if (response.productos.length === 0)
      return texto('De eso no tenemos ahora. ¿Querés que te muestre lo último que entró?')
    return llamar(
      ['mostrar_productos', { ids: response.productos.slice(0, 3).map((p) => p.id) }],
      [
        'anotar_cliente',
        {
          etapa: 'interesado',
          interes: response.productos[0].nombre.toLowerCase(),
          monto: response.productos[0].precio,
        },
      ],
    )
  }
  const busqueda = respuestas.findLast((r) => r.name === 'buscar_productos')?.response.productos ?? []
  if (name === 'anotar_cliente' && respuestas.length === 1)
    return texto('Dale, sin apuro. Te guardo los datos y en estos días te escribo para ver si lo pudiste pensar.')
  if (busqueda.length > 0) {
    const [primero] = busqueda
    const talle = primero.opciones.find((o) => o.nombre === 'Talle')
    const otros = busqueda.slice(1, 3).map((p) => `${p.nombre.toLowerCase()} a ${formatearPrecio(p.precio)}`)
    const pedido = TALLES.find((t) => palabras.includes(t))
    const comienzo = palabras.some((p) => ['cuanto', 'precio', 'sale'].includes(p)) ? '' : 'Sí. '
    const cierre = !talle
      ? '¿Cuántas querés?'
      : pedido
        ? '¿Te reservo una?'
        : `¿Qué talle usás? Tengo ${listar(talle.valores)}.`
    return texto(
      `${comienzo}${primero.nombre} sale ${formatearPrecio(primero.precio)}${primero.stock <= 5 ? `, quedan ${primero.stock}` : ''}.${otros.length ? ` También hay ${listar(otros)}.` : ''} ${cierre}`,
    )
  }
  return texto('¿Te ayudo con algo más?')
}

const productoEnCharla = (contenidos, catalogo) => {
  for (const dicho of hablado(contenidos, 'model').reverse().map(normalizar)) {
    const [primero] = catalogo
      .map((p) => ({ p, donde: dicho.indexOf(normalizar(p.name)) }))
      .filter((x) => x.donde >= 0)
      .sort((x, y) => x.donde - y.donde)
    if (primero) return primero.p
  }
  return null
}

export async function modeloSimulado({ sistema, contenidos, herramientas }) {
  if (!herramientas) return texto('gabardina, camel, cuello de corderito, abrigo, cierre metálico')

  const desde = contenidos.findLastIndex((c) => c.role === 'user' && !c.parts.some((p) => p.functionResponse))
  const ultimo = contenidos[desde]
  const mensaje = normalizar(
    ultimo.parts
      .map((p) => p.text ?? '')
      .join(' ')
      .replace('[mandó una foto]', ''),
  )
  const palabras = mensaje.split(/[^a-z0-9]+/)
  const respuestas = respuestasDe(contenidos.slice(desde + 1))
  if (respuestas.length > 0) return responderConDatos(respuestas, sistema, palabras)

  if (ultimo.parts.some((p) => p.inlineData)) {
    return llamar(['buscar_productos', { consulta: 'campera gabardina corderito beige' }])
  }
  const { muestra } = await import('./datos.js')
  const anterior = productoEnCharla(contenidos, muestra.productos)
  const talle = TALLES.find((t) => palabras.includes(t))
  const previo = normalizar(hablado(contenidos, 'model').at(-1) ?? '')
  if (anterior && previo.includes('me pasas tu nombre')) {
    const dichoAntes = normalizar(hablado(contenidos, 'user').join(' ')).split(/[^a-z0-9]+/)
    const items = [
      {
        id: anterior.id,
        cantidad: 1,
        opciones: opcionesDe(
          anterior,
          TALLES.find((t) => dichoAntes.includes(t)),
        ),
      },
    ]
    return llamar([
      'crear_pedido',
      {
        items,
        nombre: ultimo.parts
          .map((p) => p.text)
          .join(' ')
          .split(',')[0]
          .trim(),
        direccion: mensaje,
      },
    ])
  }
  const cantidad = Number(/\b(\d{2,4})\b/.exec(mensaje)?.[1] ?? 0)
  if (cantidad >= 50 || /por mayor|mayorista|empresa|factura a/.test(mensaje)) {
    return llamar([
      'derivar_a_persona',
      { motivo: 'Compra grande con precio especial', resumen: `Pidió: "${mensaje.trim()}"` },
    ])
  }
  if (/hablar con|una persona|humano|reclamo|me llego mal|fallad/.test(mensaje)) {
    return llamar([
      'derivar_a_persona',
      { motivo: 'Pidió hablar con una persona', resumen: `Escribió: "${mensaje.trim()}"` },
    ])
  }
  if (/pensar|despues te|mas tarde|te aviso/.test(mensaje)) {
    return llamar(['anotar_cliente', { etapa: 'seguimiento', resumen: 'Dijo que lo va a pensar.' }])
  }
  if (/envio|mandan|llega a/.test(mensaje))
    return texto(`Sí. ${dato(sistema, 'Envíos') || 'Lo coordinamos por acá.'} ¿A qué ciudad sería?`)
  if (/pago|pagar|transferencia|tarjeta|cuotas/.test(mensaje))
    return texto(
      `Podés pagar con: ${dato(sistema, 'Formas de pago').toLowerCase() || 'lo que te quede más cómodo'} ¿Qué te llevás?`,
    )
  if (/horario|abren|abierto|direccion|donde estan|local/.test(mensaje))
    return texto(`Estamos en ${dato(sistema, 'Dirección')}. ${dato(sistema, 'Horarios')}.`)
  if (/cambio|devol/.test(mensaje))
    return texto(/Cambios: (.+)/.exec(sistema)?.[1] ?? 'Los cambios los vemos caso por caso. ¿Qué pasó?')

  if (anterior && (talle || /la quiero|lo quiero|la llevo|lo llevo|comprar|dale|si\b/.test(mensaje))) {
    return llamar([
      'cotizar_pedido',
      { items: [{ id: anterior.id, cantidad: 1, opciones: opcionesDe(anterior, talle) }] },
    ])
  }
  if (/^\s*(hola+|holis|buenas?|buen dia|buenas tardes|que tal)[\s!.]*$/.test(mensaje))
    return texto('Hola, ¿cómo va? Contame qué estás buscando y te muestro lo que hay.')
  if (/gracias|genial|listo/.test(mensaje) && palabras.length < 5)
    return texto('A vos. Cualquier cosa me escribís por acá.')
  return llamar(['buscar_productos', { consulta: mensaje }])
}

const opcionesDe = (producto, talle) =>
  producto.options.map((o) => ({
    nombre: o.label,
    valor: o.choices.find((c) => c.toLowerCase() === talle) ?? o.choices[Math.min(1, o.choices.length - 1)],
  }))
