import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { aFecha } from '../utiles/fechas'
import { esWeb } from '../utiles/ventas'
import { AJUSTE_DE, STOCK_BAJO, novedadDePago, novedadDePedido, quedaPoco } from '../../../compartido/novedades.js'

const RECIEN = 10 * 60000
const ESPERA_DE_STOCK = 60000

const hace = (fecha) => Date.now() - (fecha?.getTime() ?? 0)
const entradaDe = (c) => aFecha(c.ultimoEntrante)

export const esperaRespuesta = (c, contesta) => c.sinLeer > 0 && (c.atiende === 'persona' || !contesta)

const novedadDeChat = (c, resto) => ({
  tipo: 'chat',
  telefono: c.id,
  nombre: c.nombre,
  texto: c.ultimoTexto,
  ...resto,
})

function chatNuevo(c, previo, contesta) {
  if (!(c.sinLeer > 0) || hace(entradaDe(c)) > RECIEN) return null
  const motivo = c.atiende === 'persona' && previo?.atiende !== 'persona' ? c.motivo : ''
  if (motivo) return novedadDeChat(c, { motivo })
  if (!previo) return novedadDeChat(c, { nuevo: true })
  const otroMensaje = entradaDe(c) > (previo.entrada ?? 0)
  return otroMensaje && esperaRespuesta(c, contesta) ? novedadDeChat(c) : null
}

const quedoJusto = (venta, productos) =>
  (venta.items ?? []).flatMap(({ id, quantity }) => {
    const p = productos.find((x) => x.id === id)
    return p && quedaPoco(p.stock + quantity, p.stock) ? [{ id, name: p.name, stock: p.stock }] : []
  })

const pagosOnline = (ventas) =>
  ventas.flatMap((venta) => (venta.payments ?? []).filter((p) => p.mp).map((pago) => ({ venta, pago })))

export function useNovedades({ datos, ajustes, chatAbierto }) {
  const { ventas, productos, conversaciones, contesta, cargando, cargandoChats } = datos
  const [cola, setCola] = useState([])
  const ventasVistas = useRef(null)
  const pagosVistos = useRef(null)
  const chatsVistos = useRef(null)
  const recientes = useRef([])
  const conStockAvisado = useRef(new Set())
  const preferencias = useRef(null)
  preferencias.current = { ajustes, chatAbierto }

  const sumar = useCallback((nuevas) => {
    const elegidas = nuevas.filter((n) => preferencias.current.ajustes[AJUSTE_DE[n.tipo]] ?? true)
    if (elegidas.length > 0) setCola((c) => [...c, ...elegidas])
  }, [])

  useEffect(() => {
    if (cargando) return
    const antes = ventasVistas.current
    ventasVistas.current = new Set(ventas.map((v) => v.id))
    const nuevas = antes
      ? ventas.filter((v) => !antes.has(v.id) && v.status === 'generada' && esWeb(v) && hace(v.fecha) < RECIEN)
      : []
    const cobros = pagosOnline(ventas)
    const cobrosAntes = pagosVistos.current
    pagosVistos.current = new Set(cobros.map(({ pago }) => pago.mp))
    const pagados = cobrosAntes ? cobros.filter(({ pago }) => !cobrosAntes.has(pago.mp)) : []
    recientes.current = [
      ...recientes.current.filter((r) => Date.now() - r.desde < ESPERA_DE_STOCK),
      ...nuevas.map((venta) => ({ venta, desde: Date.now() })),
    ]
    const justos = recientes.current
      .flatMap((r) => quedoJusto(r.venta, productos))
      .filter((p) => !conStockAvisado.current.has(`${p.id}-${p.stock <= 0}`))
    justos.forEach((p) => conStockAvisado.current.add(`${p.id}-${p.stock <= 0}`))
    sumar([
      ...(justos.length > 0
        ? [{ tipo: 'stock', productos: justos, clave: `stock-${justos.map((p) => p.id + p.stock)}` }]
        : []),
      ...nuevas.map((v) => ({ ...novedadDePedido(v.id, v), clave: `pedido-${v.id}` })),
      ...pagados.map(({ venta, pago }) => ({
        ...novedadDePago(venta.id, venta, pago.amount),
        clave: `pago-${pago.mp}`,
      })),
    ])
  }, [ventas, productos, cargando, sumar])

  useEffect(() => {
    if (cargandoChats) return
    const antes = chatsVistos.current
    chatsVistos.current = new Map(conversaciones.map((c) => [c.id, { atiende: c.atiende, entrada: entradaDe(c) }]))
    if (!antes) return
    sumar(
      conversaciones
        .filter((c) => c.id !== preferencias.current.chatAbierto)
        .map((c) => chatNuevo(c, antes.get(c.id), contesta))
        .filter(Boolean)
        .map((n) => ({ ...n, clave: `chat-${n.telefono}-${Date.now()}` })),
    )
  }, [conversaciones, contesta, cargandoChats, sumar])

  const pendientes = useMemo(
    () =>
      [
        ...ventas
          .filter((v) => v.status === 'generada')
          .map((v) => ({ ...novedadDePedido(v.id, v), fecha: v.fecha, clave: v.id })),
        ...conversaciones
          .filter((c) => esperaRespuesta(c, contesta))
          .map((c) => ({
            ...novedadDeChat(c, { motivo: c.atiende === 'persona' ? c.motivo : '' }),
            fecha: entradaDe(c) ?? aFecha(c.actualizado),
            clave: c.id,
          })),
      ].sort((a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0)),
    [ventas, conversaciones, contesta],
  )

  const stock = useMemo(
    () => ({
      agotados: productos.filter((p) => p.stock <= 0).length,
      justos: productos.filter((p) => p.stock > 0 && p.stock <= STOCK_BAJO).length,
    }),
    [productos],
  )

  return { cola, vaciar: useCallback(() => setCola([]), []), sumar, pendientes, stock }
}
