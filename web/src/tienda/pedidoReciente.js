const claveDe = (tiendaId) => `vidriera:pedido:${tiendaId}`

export const recordarPedido = (tiendaId, { id, mensaje, envio, destino }) => {
  try {
    sessionStorage.setItem(claveDe(tiendaId), JSON.stringify({ id, mensaje, envio, destino }))
  } catch {
    return
  }
}

export const leerPedido = (tiendaId, id) => {
  try {
    const guardado = JSON.parse(sessionStorage.getItem(claveDe(tiendaId)))
    return guardado?.id === id ? guardado : null
  } catch {
    return null
  }
}
