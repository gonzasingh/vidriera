const API = 'https://api.mercadopago.com'
const PERMISO = 'https://auth.mercadopago.com/authorization'
const ESPERA = 12000

const enPesos = (monto) => monto.toFixed(2)
const esHttps = (url) => String(url ?? '').startsWith('https://')

const mensajeDe = (estado) => {
  if (estado === 401 || estado === 403) return 'Mercado Pago no aceptó esa credencial'
  if (estado === 429) return 'Mercado Pago está recibiendo muchos pedidos. Probá de nuevo en un rato.'
  return estado >= 500 ? 'Mercado Pago no respondió. Probá de nuevo en un rato.' : 'Mercado Pago rechazó el pedido'
}

export function crearMercadoPago({ clientId = '', clientSecret = '', pedir = fetch, ahora = Date.now } = {}) {
  async function llamar(ruta, { token, cuerpo, clave } = {}) {
    let r
    try {
      r = await pedir(`${API}${ruta}`, {
        method: cuerpo ? 'POST' : 'GET',
        headers: {
          Accept: 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
          ...(cuerpo && { 'Content-Type': 'application/json' }),
          ...(clave && { 'X-Idempotency-Key': clave }),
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
      detalle: JSON.stringify(datos?.errors ?? datos?.message ?? datos?.error ?? '').slice(0, 400),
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

    async crearLink(token, { referencia, items, comprador, vuelta, resumen }) {
      const [nombre, ...apellido] = comprador.nombre.split(' ')
      const r = await llamar('/v1/orders', {
        token,
        clave: crypto.randomUUID(),
        cuerpo: {
          type: 'online',
          processing_mode: 'manual',
          external_reference: referencia,
          total_amount: enPesos(items.reduce((suma, item) => suma + item.monto, 0)),
          expiration_time: 'P1D',
          payer: {
            email: comprador.email,
            first_name: nombre,
            ...(apellido.length > 0 && { last_name: apellido.join(' ') }),
          },
          items: items.map(({ titulo, monto }) => ({
            title: titulo.slice(0, 250),
            quantity: 1,
            unit_price: enPesos(monto),
          })),
          config: {
            ...(resumen && { statement_descriptor: resumen }),
            ...(esHttps(vuelta) && {
              online: { success_url: vuelta, pending_url: vuelta, failure_url: vuelta, auto_return: 'approved' },
            }),
          },
        },
      })
      if (!r.id || !r.checkout_url) throw new Error('Mercado Pago no devolvió el link de pago')
      return { id: String(r.id), url: r.checkout_url }
    },

    async orden(token, id) {
      let r
      try {
        r = await llamar(`/v1/orders/${id}`, { token })
      } catch (e) {
        if (e.estado === 403 || e.estado === 404) return null
        throw e
      }
      const devoluciones = (r.transactions?.refunds ?? []).filter((d) => d.status === 'processed')
      return {
        id: String(r.id),
        estado: r.status,
        referencia: String(r.external_reference ?? ''),
        moneda: r.currency,
        monto: Number(r.total_amount) || 0,
        devuelto: devoluciones.reduce((suma, d) => suma + (Number(d.amount) || 0), 0),
        cuando: Date.parse(r.last_updated_date ?? r.created_date) || ahora(),
      }
    },
  }
}
