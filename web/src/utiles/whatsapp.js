import { linkWhatsApp, normalizarTelefono, telefonoLegible } from '../../../compartido/telefono.js'

export { linkWhatsApp as urlWhatsapp, telefonoLegible as mostrarNumero }

export const limpiarNumero = (texto) => normalizarTelefono(texto) || String(texto ?? '').replace(/\D/g, '')
export const esNumeroWhatsapp = (numero) => /^\d{10,15}$/.test(numero)
