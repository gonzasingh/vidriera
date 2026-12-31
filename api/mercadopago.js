const API = 'https://api.mercadopago.com'
const PERMISO = 'https://auth.mercadopago.com/authorization'
const ESPERA = 12000

const enFormato = (ms) => new Date(ms).toISOString().replace('Z', '+00:00')
const esHttps = (url) => String(url ?? '').startsWith('https://')

const mensajeDe = (estado) => {
  if (estado === 401 || estado === 403) return 'Mercado Pago no aceptó esa credencial'
  if (estado === 429) return 'Mercado Pago está recibiendo muchos pedidos. Probá de nuevo en un rato.'
  return estado >= 500 ? 'Mercado Pago no respondió. Probá de nuevo en un rato.' : 'Mercado Pago rechazó el pedido'
}

export function crearMercadoPago({ clientId = '', clientSecret = '', pedir = fetch, ahora = Date.now } = {}) {
  async function llamar(ruta, { token, cuerpo } = {}) {
    let r
    try {
      r = await pedir(`${API}${ruta}`, {
        method: cuerpo ? 'POST' : 'GET',
        headers: {
          Accept: 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
          ...(cuerpo && { 'Content-Type': 'application/json' }),
        },
        ...(cuerpo && { body: JSON.stringify(cuerpo) }),
        signal: AbortSignal.timeout(ESPERA),
      })
    } catch {
      throw new Error('Mercado Pago no respondió. Probá de nuevo en un rato.')
    }
    const datos = await r.json().catch(() => null)
    if (r.ok && datos) return datos
    throw Object.assign(new Error(mensajeDe(r.status)), {
      estado: r.status,
      detalle: String(datos?.message ?? datos?.error ?? '').slice(0, 300),
    })
  }

  const pedirToken = async (datos) => {
    const r = await llamar('/oauth/token', {
      cuerpo: { client_id: clientId, client_secret: clientSecret, ...datos },
    })
    return { token: r.access_token, renovacion: r.refresh_token ?? '', vence: ahora() + r.expires_in * 1000 }
  }

  return {
    conPermiso: Boolean(clientId && clientSecret),

    enlace: ({ estado, vuelta }) =>
      `${PERMISO}?${new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        platform_id: 'mp',
        state: estado,
        redirect_uri: vuelta,
      })}`,

    canjear: ({ codigo, vuelta }) =>
      pedirToken({ grant_type: 'authorization_code', code: codigo, redirect_uri: vuelta }),

    renovar: (renovacion) => pedirToken({ grant_type: 'refresh_token', refresh_token: renovacion }),

    async cuenta(token) {
      const r = await llamar('/users/me', { token })
      if (r.site_id && r.site_id !== 'MLA') throw new Error('Esa cuenta no es de Mercado Pago Argentina')
      return {
        nombre: String(r.nickname ?? r.id),
        prueba: token.startsWith('TEST-') || (r.tags ?? []).includes('test_user'),
      }
    },

    async crearLink(token, { referencia, items, comprador, vuelta, aviso, resumen, vence }) {
      const r = await llamar('/checkout/preferences', {
        token,
        cuerpo: {
          items: items.map(({ titulo, monto }) => ({
            title: titulo.slice(0, 250),
            quantity: 1,
            currency_id: 'ARS',
            unit_price: monto,
          })),
          external_reference: referencia,
          payer: { name: comprador.nombre, ...(comprador.email && { email: comprador.email }) },
          ...(resumen && { statement_descriptor: resumen }),
          ...(esHttps(vuelta) && {
            back_urls: { success: vuelta, pending: vuelta, failure: vuelta },
            auto_return: 'approved',
          }),
          ...(esHttps(aviso) && { notification_url: aviso }),
          expires: true,
          expiration_date_to: enFormato(vence),
        },
      })
      if (!r.init_point) throw new Error('Mercado Pago no devolvió el link de pago')
      return r.init_point
    },

    async pago(token, id) {
      let r
      try {
        r = await llamar(`/v1/payments/${id}`, { token })
      } catch (e) {
        if (e.estado === 404) return null
        throw e
      }
      return {
        id: String(r.id),
        estado: r.status,
        referencia: String(r.external_reference ?? ''),
        moneda: r.currency_id,
        monto: Number(r.transaction_amount) || 0,
        devuelto: Number(r.transaction_amount_refunded) || 0,
        cuando: Date.parse(r.date_approved ?? r.date_created) || ahora(),
      }
    },
  }
}
