import { calcularPrecios, formatearPrecio, precioDeVenta, precioPorMayor } from './precios.js'
import { lineasDeEnvio } from './envios.js'
import { novedadDePedido, quedaPoco } from './novedades.js'
import { normalizarTelefono } from './telefono.js'

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const MAX_PENDIENTES = 5
const MAX_LINEAS = 60

export const codigoPedido = (azar = Math.random) =>
  Array.from({ length: 6 }, () => LETRAS[Math.floor(azar() * LETRAS.length)]).join('')

export const describirSeleccion = (seleccion = []) => seleccion.map((e) => `${e.label}: ${e.value}`).join(', ')

export const mensajePedido = ({ tienda, id, comprador, lineas, subtotal, descuento, total, envio = null }) => {
  const unidades = lineas.reduce((suma, linea) => suma + linea.quantity, 0)
  const pack = tienda.compra?.pack ?? 10
  return [
    `¡Hola, ${tienda.nombre}! Quiero confirmar mi pedido:`,
    '',
    `*Pedido:* ${id}`,
    '',
    '*Productos*',
    ...lineas.map((linea) => {
      const elecciones = describirSeleccion(linea.selection)
      return `• ${linea.quantity} × ${linea.name}${elecciones ? ` (${elecciones})` : ''}: ${formatearPrecio(linea.subtotal)}`
    }),
    '',
    `*Unidades:* ${unidades}`,
    ...(descuento > 0
      ? [`*Subtotal:* ${formatearPrecio(subtotal)}`, `*Descuento por ${pack} o más:* -${formatearPrecio(descuento)}`]
      : []),
    ...(envio?.precio > 0 ? [`*Productos:* ${formatearPrecio(total - envio.precio)}`] : []),
    ...lineasDeEnvio(envio),
    `*Total:* ${formatearPrecio(total)}`,
    '',
    '*Datos de entrega*',
    `Nombre: ${comprador.name}`,
    `Teléfono: ${comprador.phone}`,
    ...(comprador.address ? [`Dirección: ${comprador.address}`] : []),
    ...(comprador.city ? [`Ciudad: ${comprador.city}`] : []),
    ...(comprador.notes ? [`Notas: ${comprador.notes}`] : []),
  ].join('\n')
}

const limpio = (valor, max) =>
  String(valor ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max)

export function crearPedidos({ db, FieldValue, fallar, azar, notificar = async () => {} }) {
  const tiendaRef = (id) => db.collection('tiendas').doc(id)

  const leerItems = (items) => {
    if (!Array.isArray(items) || items.length === 0) throw fallar('invalid-argument', 'El pedido no tiene productos')
    if (items.length > MAX_LINEAS) throw fallar('invalid-argument', 'El pedido tiene demasiados productos distintos')
    return items.map((item) => {
      const id = String(item?.id ?? '')
      const quantity = Number(item?.quantity)
      if (!id || id.includes('/')) throw fallar('invalid-argument', 'Revisá los productos del pedido')
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
        throw fallar('invalid-argument', 'Revisá las cantidades del pedido')
      }
      return { id, quantity, selection: Array.isArray(item.selection) ? item.selection : [] }
    })
  }

  const revisarSeleccion = (producto, seleccion) =>
    (producto.options ?? [])
      .filter((opcion) => opcion.choices?.length > 0)
      .map((opcion) => {
        const elegida = seleccion.find((s) => limpio(s?.label, 60).toLowerCase() === opcion.label.toLowerCase())
        const valor = opcion.choices.find((c) => c.toLowerCase() === limpio(elegida?.value, 60).toLowerCase())
        if (!valor) {
          throw fallar(
            'failed-precondition',
            `Falta elegir ${opcion.label.toLowerCase()} de ${producto.name}: ${opcion.choices.join(', ')}`,
          )
        }
        return { label: opcion.label, value: valor }
      })

  const calcular = (tienda, pedidos, productos) => {
    const carrito = pedidos.map((item) => {
      const producto = productos[item.id]
      if (!producto) throw fallar('failed-precondition', 'Uno de los productos ya no está a la venta')
      return {
        id: item.id,
        name: producto.name,
        selection: revisarSeleccion(producto, item.selection),
        quantity: item.quantity,
        price: precioDeVenta(producto),
        priceX10: precioPorMayor(producto),
      }
    })
    const unidades = {}
    carrito.forEach((linea) => {
      unidades[linea.id] = (unidades[linea.id] ?? 0) + linea.quantity
    })
    const faltan = Object.entries(unidades)
      .filter(([id, cantidad]) => cantidad > productos[id].stock)
      .map(([id]) => `${productos[id].name} (quedan ${Math.max(0, productos[id].stock)})`)
    if (faltan.length > 0) throw fallar('failed-precondition', `No hay stock suficiente de ${faltan.join(', ')}.`)
    return { ...calcularPrecios(carrito, tienda.compra?.pack), unidades }
  }

  const aItems = (lines) =>
    lines.map((linea) => ({
      id: linea.id,
      name: linea.name,
      selection: linea.selection,
      quantity: linea.quantity,
      price: linea.price,
      priceX10: linea.priceX10,
      packUnits: linea.unidadesPack,
      subtotal: linea.subtotal,
    }))

  const leerProductos = async (leer, tiendaId, items) => {
    const ids = [...new Set(items.map((item) => item.id))]
    const snaps = await Promise.all(ids.map((id) => leer(tiendaRef(tiendaId).collection('products').doc(id))))
    return Object.fromEntries(snaps.filter((s) => s.exists).map((s) => [s.id, s.data()]))
  }

  async function cotizar(tienda, entrada) {
    const items = leerItems(entrada)
    const productos = await leerProductos((ref) => ref.get(), tienda.id, items)
    const { lines, subtotal, discount, totalPrice } = calcular(tienda, items, productos)
    return { items: aItems(lines), subtotal, discount, total: totalPrice }
  }

  async function crear(
    tienda,
    { items: entrada, comprador, usuario = null, origen = 'web', envio = null, online = false },
  ) {
    if (tienda.activo === false) throw fallar('failed-precondition', 'Esta tienda no está tomando pedidos')
    const items = leerItems(entrada)
    const buyer = {
      name: limpio(comprador?.name, 120),
      phone: limpio(comprador?.phone, 40),
      address: limpio(comprador?.address, 200),
      city: limpio(comprador?.city, 100),
      notes: limpio(comprador?.notes, 500),
      ...(online ? { email: limpio(comprador?.email, 128) } : {}),
    }
    if (!buyer.name) throw fallar('invalid-argument', 'Falta tu nombre')
    const telefono = normalizarTelefono(buyer.phone) || buyer.phone.replace(/\D/g, '')
    if (telefono.length < 8) throw fallar('invalid-argument', 'Revisá el teléfono')

    const ordenes = tiendaRef(tienda.id).collection('orders')
    const pendientes = await ordenes.where('phoneKey', '==', telefono).where('status', '==', 'generada').get()
    if (pendientes.size >= MAX_PENDIENTES) {
      throw fallar('resource-exhausted', 'Ya tenés varios pedidos sin confirmar. Escribinos por WhatsApp y los vemos.')
    }

    const referencia = ordenes.doc(codigoPedido(azar))
    const { orden, bajos } = await db.runTransaction(async (tx) => {
      const productos = await leerProductos((ref) => tx.get(ref), tienda.id, items)
      const { lines, subtotal, discount, totalPrice, unidades } = calcular(tienda, items, productos)
      const datos = {
        source: origen,
        status: 'generada',
        userId: usuario?.uid ?? null,
        userEmail: usuario?.email ?? null,
        phoneKey: telefono,
        buyer,
        items: aItems(lines),
        subtotal,
        discount,
        total: totalPrice + (envio?.precio ?? 0),
        ...(envio ? { shipping: envio } : {}),
        ...(online ? { mercadopago: { elegido: true } } : {}),
        date: FieldValue.serverTimestamp(),
      }
      Object.entries(unidades).forEach(([id, cantidad]) =>
        tx.update(tiendaRef(tienda.id).collection('products').doc(id), { stock: productos[id].stock - cantidad }),
      )
      tx.create(referencia, datos)
      const justos = Object.entries(unidades)
        .map(([id, cantidad]) => ({
          id,
          name: productos[id].name,
          antes: productos[id].stock,
          stock: productos[id].stock - cantidad,
        }))
        .filter((p) => quedaPoco(p.antes, p.stock))
      return { orden: datos, bajos: justos }
    })
    await notificar(tienda.id, [
      ...(bajos.length > 0 ? [{ tipo: 'stock', productos: bajos }] : []),
      novedadDePedido(referencia.id, orden),
    ])

    return {
      id: referencia.id,
      items: orden.items,
      subtotal: orden.subtotal,
      discount: orden.discount,
      total: orden.total,
      envio,
      online,
      mensaje: mensajePedido({
        tienda,
        id: referencia.id,
        comprador: buyer,
        lineas: orden.items,
        subtotal: orden.subtotal,
        descuento: orden.discount,
        total: orden.total,
        envio,
      }),
    }
  }

  return { cotizar, crear }
}
