const ANDREANI = 'https://apis.andreani.com'
const CORREO = 'https://api.correoargentino.com.ar/micorreo/v1'
const OCA = 'http://webservice.oca.com.ar/epak_tracking/Oep_TrackEPak.asmx/Tarifar_Envio_Corporativo'
const ESPERA = 9000

const basica = (usuario, clave) => `Basic ${Buffer.from(`${usuario}:${clave}`).toString('base64')}`

const numero = (valor) => {
  const n = Number(String(valor ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}

const precioValido = (valor, quien) => {
  const n = numero(valor)
  if (!(n > 0)) throw new Error(`${quien} no devolvió un precio para ese destino`)
  return Math.ceil(n)
}

const plazoDe = (min, max) => {
  const [a, b] = [Math.round(numero(min)), Math.round(numero(max))]
  if (!(b > 0)) return a > 0 ? { min: a, max: a } : null
  return { min: a > 0 ? a : b, max: b }
}

const cuitConGuiones = (cuit) => {
  const d = String(cuit ?? '').replace(/\D/g, '')
  if (d.length !== 11) throw new Error('El CUIT tiene que tener 11 números')
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`
}

const etiqueta = (xml, nombre) =>
  xml.match(new RegExp(`<(?:[\\w-]+:)?${nombre}>([^<]*)</(?:[\\w-]+:)?${nombre}>`, 'i'))?.[1]?.trim()

async function leerJson(respuesta, quien) {
  const texto = await respuesta.text()
  let datos = null
  try {
    datos = texto ? JSON.parse(texto) : null
  } catch {
    datos = null
  }
  if (!respuesta.ok) {
    const motivo = datos?.message ?? datos?.mensaje ?? datos?.detail ?? datos?.error ?? texto.slice(0, 160)
    throw new Error(`${quien} respondió ${respuesta.status}${motivo ? `: ${motivo}` : ''}`)
  }
  if (datos === null) throw new Error(`${quien} devolvió una respuesta que no entendemos`)
  return datos
}

export function crearTransportistas({ pedir = fetch, ahora = Date.now } = {}) {
  const tokens = new Map()

  const llamar = async (url, opciones = {}, quien) => {
    try {
      return await pedir(url, { ...opciones, signal: AbortSignal.timeout(ESPERA) })
    } catch (e) {
      throw new Error(
        e?.name === 'TimeoutError' ? `${quien} tardó demasiado en responder` : `No pudimos conectar con ${quien}`,
      )
    }
  }

  const recordar = async (clave, minutos, obtener) => {
    const guardado = tokens.get(clave)
    if (guardado && guardado.vence > ahora()) return guardado.token
    const token = await obtener()
    tokens.set(clave, { token, vence: ahora() + minutos * 60000 })
    if (tokens.size > 200) tokens.delete(tokens.keys().next().value)
    return token
  }

  const andreaniToken = (cred) =>
    recordar(`andreani|${cred.usuario}|${cred.clave}`, 50, async () => {
      const r = await llamar(
        `${ANDREANI}/login`,
        { headers: { Authorization: basica(cred.usuario, cred.clave) } },
        'Andreani',
      )
      if (r.status === 401 || r.status === 403) throw new Error('Andreani no aceptó el usuario o la contraseña')
      if (!r.ok) throw new Error(`Andreani respondió ${r.status} al iniciar sesión`)
      const token = r.headers.get('x-authorization-token')
      if (!token) throw new Error('Andreani no devolvió el permiso para cotizar')
      return token
    })

  const correoToken = (cred) =>
    recordar(`correo|${cred.usuario}|${cred.clave}`, 50, async () => {
      const r = await llamar(
        `${CORREO}/token`,
        { method: 'POST', headers: { Authorization: basica(cred.usuario, cred.clave) } },
        'Correo Argentino',
      )
      if (r.status === 401 || r.status === 403) {
        throw new Error('Correo Argentino no aceptó el usuario o la contraseña de la API')
      }
      const datos = await leerJson(r, 'Correo Argentino')
      if (!datos.token) throw new Error('Correo Argentino no devolvió el permiso para cotizar')
      return datos.token
    })

  const andreani = {
    async comprobar(cred) {
      await andreaniToken(cred)
      return { sucursal: Boolean(cred.contratoSucursal) }
    },
    async cotizar(cred, { cpDestino, paquete }) {
      const token = await andreaniToken(cred)
      const contratos = [
        ['domicilio', cred.contratoDomicilio],
        ['sucursal', cred.contratoSucursal],
      ].filter(([, contrato]) => contrato)
      return Promise.all(
        contratos.map(async ([servicio, contrato]) => {
          const p = new URLSearchParams({ cpDestino, contrato, cliente: cred.cliente })
          if (cred.sucursalOrigen) p.set('sucursalOrigen', cred.sucursalOrigen)
          p.set('bultos[0][volumen]', String(paquete.volumenCm3))
          p.set('bultos[0][kilos]', String(paquete.kilos))
          p.set('bultos[0][valorDeclarado]', String(paquete.valorDeclarado))
          const r = await llamar(
            `${ANDREANI}/v1/tarifas?${p}`,
            { headers: { 'x-authorization-token': token } },
            'Andreani',
          )
          const datos = await leerJson(r, 'Andreani')
          const total = datos.tarifaConIva?.total ?? datos.tarifaSinIva?.total
          return { servicio, precio: precioValido(total, 'Andreani'), plazo: null }
        }),
      )
    },
  }

  const correo = {
    async comprobar(cred) {
      const token = await correoToken(cred)
      const r = await llamar(
        `${CORREO}/users/validate`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cred.email, password: cred.claveCuenta }),
        },
        'Correo Argentino',
      )
      if (r.status === 401 || r.status === 403 || r.status === 404) {
        throw new Error('Correo Argentino no aceptó el email o la contraseña de tu cuenta MiCorreo')
      }
      const datos = await leerJson(r, 'Correo Argentino')
      if (!datos.customerId) throw new Error('Correo Argentino no devolvió tu número de cliente')
      return { sucursal: true, guardar: { customerId: String(datos.customerId) } }
    },
    async cotizar(cred, { cpOrigen, cpDestino, paquete }) {
      const token = await correoToken(cred)
      const r = await llamar(
        `${CORREO}/rates`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerId: cred.customerId,
            postalCodeOrigin: cpOrigen,
            postalCodeDestination: cpDestino,
            dimensions: {
              weight: Math.max(1, Math.round(paquete.gramos)),
              height: paquete.alto,
              width: paquete.ancho,
              length: paquete.largo,
            },
          }),
        },
        'Correo Argentino',
      )
      const datos = await leerJson(r, 'Correo Argentino')
      const mejores = {}
      for (const tarifa of datos.rates ?? []) {
        const servicio = { D: 'domicilio', S: 'sucursal' }[tarifa.deliveredType]
        const precio = numero(tarifa.price)
        if (!servicio || !(precio > 0)) continue
        if (mejores[servicio] && mejores[servicio].precio <= precio) continue
        mejores[servicio] = {
          servicio,
          precio: Math.ceil(precio),
          plazo: plazoDe(tarifa.deliveryTimeMin, tarifa.deliveryTimeMax),
        }
      }
      const lista = Object.values(mejores)
      if (lista.length === 0) throw new Error('Correo Argentino no devolvió precios para ese destino')
      return lista
    },
  }

  const oca = {
    async comprobar(cred, { cpOrigen }) {
      cuitConGuiones(cred.cuit)
      await oca.cotizar(cred, {
        cpOrigen,
        cpDestino: cpOrigen,
        paquete: { kilos: 0.5, volumenCm3: 3000, valorDeclarado: 1000 },
      })
      return { sucursal: Boolean(cred.operativaSucursal) }
    },
    async cotizar(cred, { cpOrigen, cpDestino, paquete }) {
      const cuit = cuitConGuiones(cred.cuit)
      const operativas = [
        ['domicilio', cred.operativaDomicilio],
        ['sucursal', cred.operativaSucursal],
      ].filter(([, operativa]) => operativa)
      return Promise.all(
        operativas.map(async ([servicio, operativa]) => {
          const p = new URLSearchParams({
            PesoTotal: String(paquete.kilos),
            VolumenTotal: String(paquete.volumenCm3 / 1e6),
            CodigoPostalOrigen: cpOrigen,
            CodigoPostalDestino: cpDestino,
            CantidadPaquetes: '1',
            ValorDeclarado: String(paquete.valorDeclarado),
            Cuit: cuit,
            Operativa: String(operativa),
          })
          const r = await llamar(`${OCA}?${p}`, {}, 'OCA')
          const xml = await r.text()
          if (!r.ok) throw new Error(`OCA respondió ${r.status}`)
          const total = etiqueta(xml, 'Total')
          if (total === undefined) throw new Error('OCA no devolvió un precio: revisá el CUIT y la operativa')
          const dias = etiqueta(xml, 'PlazoEntrega')
          return { servicio, precio: precioValido(total, 'OCA'), plazo: plazoDe(dias, dias) }
        }),
      )
    },
  }

  return { andreani, correo, oca }
}
