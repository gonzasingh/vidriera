import {
  OPCION_COORDINAR,
  TRANSPORTISTAS,
  VIGENCIA_COTIZACION,
  armarPaquete,
  describirPlazo,
  formaDeConectar,
  leerConfigEnvio,
  necesitaDireccion,
  nombreDeOpcion,
  normalizarCp,
  opcionesLocales,
  textoAFirmar,
  tipoDeOpcion,
} from './envios.js'

const MINUTOS_EN_CACHE = 360
const MAXIMO_EN_CACHE = 500
const ORDEN = { retiro: 0, uber: 1, coordinar: 3 }

export function crearOperacionesEnvio({
  db,
  FieldValue,
  fallar,
  cofre,
  transportistas = null,
  firmar,
  ahora = Date.now,
  pedidos,
  leerTienda,
  exigirEquipo,
  anotar = () => {},
}) {
  const cache = new Map()
  const tiendaRef = (id) => db.collection('tiendas').doc(id)
  const secretosRef = (id) => db.doc(`tiendas/${id}/privado/envios`)

  const firmarOpcion = async (base, opcion) => ({
    ...opcion,
    nombre: nombreDeOpcion(opcion.id),
    tipo: tipoDeOpcion(opcion.id),
    direccion: necesitaDireccion(opcion.id),
    expira: base.expira,
    firma: await firmar(textoAFirmar({ ...base, id: opcion.id, precio: opcion.precio })),
  })

  const conCache = async (clave, obtener) => {
    const guardado = cache.get(clave)
    if (guardado && guardado.vence > ahora()) return guardado.valor
    const valor = await obtener()
    cache.set(clave, { valor, vence: ahora() + MINUTOS_EN_CACHE * 60000 })
    if (cache.size > MAXIMO_EN_CACHE) cache.delete(cache.keys().next().value)
    return valor
  }

  const olvidar = (tiendaId) => {
    for (const clave of cache.keys()) if (clave.startsWith(`${tiendaId}|`)) cache.delete(clave)
  }

  const unidadesDe = (items) =>
    (Array.isArray(items) ? items : []).reduce((suma, item) => suma + (Number(item?.quantity) || 0), 0)

  async function cotizarEnvio(d) {
    const tienda = await leerTienda(d.tiendaId)
    const config = tienda.envio
    if (!config?.activo) throw fallar('failed-precondition', 'Esta tienda coordina el envío por WhatsApp')
    const cp = normalizarCp(d.cp)
    if (!cp) throw fallar('invalid-argument', 'Escribí tu código postal: 4 números, por ejemplo 1425')
    const { items, total } = await pedidos.cotizar(tienda, d.items)
    const unidades = items.reduce((suma, item) => suma + item.quantity, 0)
    const crudas = opcionesLocales(config, cp)
    const fallidos = []

    const activos = Object.keys(TRANSPORTISTAS).filter(
      (id) => config.transportistas?.[id]?.activo && transportistas?.[id],
    )
    if (activos.length > 0) {
      const secretos = (await secretosRef(tienda.id).get()).data() ?? {}
      const paquete = armarPaquete(config.paquete, unidades, total)
      const valor = Math.round(paquete.valorDeclarado / 1000)
      await Promise.all(
        activos.map(async (id) => {
          try {
            if (!secretos[id]) throw new Error('Faltan los datos de la cuenta')
            const lista = await conCache(
              [tienda.id, id, config.cp, cp, paquete.gramos, paquete.volumenCm3, valor].join('|'),
              () =>
                transportistas[id].cotizar(JSON.parse(cofre.abrir(secretos[id])), {
                  cpOrigen: config.cp,
                  cpDestino: cp,
                  paquete,
                }),
            )
            for (const o of lista) {
              const plazo = describirPlazo(o.plazo)
              crudas.push({
                id: `${id}-${o.servicio}`,
                precio: o.precio,
                detalle:
                  o.servicio === 'sucursal'
                    ? [plazo, 'Retirás en la sucursal más cercana'].filter(Boolean).join('. ')
                    : plazo,
              })
            }
          } catch (e) {
            fallidos.push(TRANSPORTISTAS[id].nombre)
            anotar(tienda.id, id, e)
          }
        }),
      )
    }
    if (crudas.length === 0) crudas.push(OPCION_COORDINAR)

    const base = { tiendaId: tienda.id, cp, unidades, expira: ahora() + VIGENCIA_COTIZACION }
    const opciones = await Promise.all(crudas.map((o) => firmarOpcion(base, o)))
    opciones.sort((a, b) => (ORDEN[a.id] ?? 2) - (ORDEN[b.id] ?? 2) || a.precio - b.precio)
    return { cp, unidades, opciones, fallidos }
  }

  async function verificarEnvio(tienda, entrada, items) {
    if (!entrada || !tienda.envio?.activo) return null
    const id = String(entrada.id ?? '')
    const cp = normalizarCp(entrada.cp)
    const precio = Number(entrada.precio)
    const expira = Number(entrada.expira)
    const nombre = nombreDeOpcion(id)
    if (!nombre || !cp || !Number.isInteger(precio) || precio < 0) {
      throw fallar('invalid-argument', 'Revisá el envío que elegiste')
    }
    if (!(expira > ahora())) throw fallar('failed-precondition', 'El precio del envío venció. Calculalo de nuevo.')
    const firma = await firmar(
      textoAFirmar({ tiendaId: tienda.id, cp, unidades: unidadesDe(items), id, precio, expira }),
    )
    if (firma !== entrada.firma) {
      throw fallar('failed-precondition', 'Cambió el carrito o el envío. Calculá el envío de nuevo.')
    }
    return { id, nombre, precio, cp, tipo: tipoDeOpcion(id) }
  }

  async function guardarEnvios(d, quien) {
    const tienda = await exigirEquipo(d, quien)
    let envio
    try {
      envio = leerConfigEnvio(d.envio, tienda.envio)
    } catch (e) {
      throw fallar('invalid-argument', e.message)
    }
    if ((envio.retiro || envio.uber.activo) && !tienda.direccion) {
      throw fallar(
        'failed-precondition',
        'Para ofrecer retiro por el local o Uber Moto, cargá la dirección del local en Mi tienda',
      )
    }
    await tiendaRef(tienda.id).update({ envio, actualizado: FieldValue.serverTimestamp() })
    olvidar(tienda.id)
    return { envio }
  }

  async function conectarTransportista(d, quien) {
    const tienda = await exigirEquipo(d, quien)
    const id = String(d.transportista ?? '')
    if (!TRANSPORTISTAS[id]) throw fallar('invalid-argument', 'Revisá el transportista')
    if (!transportistas?.[id]) throw fallar('failed-precondition', 'Este transportista no está disponible')
    const cpOrigen = tienda.envio?.cp
    if (!cpOrigen) throw fallar('failed-precondition', 'Primero guardá el código postal desde donde despachás')

    const { campos } = formaDeConectar(id, d.forma)
    const datos = {}
    for (const campo of campos) {
      const valor = String(d.datos?.[campo.clave] ?? '').trim()
      if (!valor && !campo.opcional) throw fallar('invalid-argument', `Falta completar: ${campo.etiqueta}`)
      if (valor.length > 400) throw fallar('invalid-argument', `Revisá: ${campo.etiqueta}`)
      if (valor) datos[campo.clave] = valor
    }
    let resultado
    try {
      resultado = (await transportistas[id].comprobar(datos, { cpOrigen })) ?? {}
    } catch (e) {
      anotar(tienda.id, id, e)
      throw fallar('failed-precondition', e.message)
    }
    const guardar = Object.fromEntries(
      Object.entries(datos).filter(([clave]) => !campos.find((c) => c.clave === clave)?.soloAlConectar),
    )
    Object.assign(guardar, resultado.guardar ?? {})
    await secretosRef(tienda.id).set({ [id]: cofre.cerrar(JSON.stringify(guardar)) }, { merge: true })
    const estado = { conectado: true, activo: true, sucursal: Boolean(resultado.sucursal) }
    await tiendaRef(tienda.id).update({
      [`envio.transportistas.${id}`]: estado,
      actualizado: FieldValue.serverTimestamp(),
    })
    olvidar(tienda.id)
    return { transportista: id, ...estado }
  }

  async function desconectarTransportista(d, quien) {
    const tienda = await exigirEquipo(d, quien)
    const id = String(d.transportista ?? '')
    if (!TRANSPORTISTAS[id]) throw fallar('invalid-argument', 'Revisá el transportista')
    await secretosRef(tienda.id).set({ [id]: null }, { merge: true })
    await tiendaRef(tienda.id).update({
      [`envio.transportistas.${id}`]: { conectado: false, activo: false, sucursal: false },
      actualizado: FieldValue.serverTimestamp(),
    })
    olvidar(tienda.id)
    return { ok: true }
  }

  return { cotizarEnvio, verificarEnvio, guardarEnvios, conectarTransportista, desconectarTransportista }
}
