const TARIFAS = {
  andreani: { base: 5200, porKilo: 900, porZona: 650, sucursal: 0.78, dias: [2, 4] },
  correo: { base: 4300, porKilo: 750, porZona: 560, sucursal: 0.74, dias: [3, 6] },
  oca: { base: 4700, porKilo: 820, porZona: 600, sucursal: 0.8, dias: [3, 5] },
}

const zona = (origen, destino) => Math.min(6, Math.floor(Math.abs(Number(origen) - Number(destino)) / 800))

const espera = () => new Promise((r) => setTimeout(r, 500))

const simular = (id) => ({
  comprobar: async (cred) => {
    await espera()
    if (Object.values(cred).some((v) => /^mal/i.test(v))) throw new Error('La empresa no aceptó esos datos')
    return { sucursal: true }
  },
  cotizar: async (cred, { cpOrigen, cpDestino, paquete }) => {
    await espera()
    const t = TARIFAS[id]
    const z = zona(cpOrigen, cpDestino)
    const domicilio = Math.ceil((t.base + t.porKilo * Math.max(1, paquete.kilos) + t.porZona * z) / 10) * 10
    const plazo = { min: t.dias[0] + Math.floor(z / 2), max: t.dias[1] + Math.floor(z / 2) }
    return [
      { servicio: 'domicilio', precio: domicilio, plazo },
      { servicio: 'sucursal', precio: Math.ceil((domicilio * t.sucursal) / 10) * 10, plazo },
    ]
  },
})

export const transportistasSimulados = {
  andreani: simular('andreani'),
  correo: simular('correo'),
  oca: simular('oca'),
}
