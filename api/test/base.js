import { crearCofre } from '../../compartido/cofre.js'
import { FieldValue, Timestamp, crearCuentas, crearMemoria } from '../../compartido/memoria.js'
import { crearOperaciones } from '../../compartido/operaciones.js'
import { nuevaTienda } from '../../compartido/tienda.js'
import { crearPush } from '../../compartido/push.js'
import { fallar } from '../protocolo.js'

export const DUENIO = { uid: 'duenio', email: 'norte@tiendas.local' }
export const OTRO = { uid: 'otro', email: 'sur@tiendas.local' }
export const ADMIN = { uid: 'maestra', email: 'admin@tiendas.local' }

export const producto = (datos) => ({
  category: 'abrigos',
  price: 10000,
  priceX10: null,
  stock: 5,
  description: '',
  options: [],
  tags: [],
  img: '',
  ...datos,
})

export const guion = (...pasos) => {
  const pedidos = []
  const modelo = async (pedido) => {
    pedidos.push(structuredClone({ contenidos: pedido.contenidos, sistema: pedido.sistema }))
    const paso = pasos.shift()
    if (paso instanceof Error) throw paso
    if (typeof paso === 'string') return { role: 'model', parts: [{ text: paso }] }
    return {
      role: 'model',
      parts: (Array.isArray(paso[0]) ? paso : [paso]).map(([name, args]) => ({
        functionCall: { id: name, name, args },
        thoughtSignature: 'firma',
      })),
    }
  }
  return Object.assign(modelo, { pedidos })
}

export function preparar({
  modelo = guion(),
  plan = 'pro',
  agente = {},
  meta = null,
  claveMaestra = '',
  transportistas = null,
  webpush = null,
  mercadopago = null,
  ahora,
} = {}) {
  const db = crearMemoria({
    'usuarios/duenio': { rol: 'dueño', tiendaId: 'norte' },
    'usuarios/otro': { rol: 'dueño', tiendaId: 'sur' },
    'usuarios/maestra': { rol: 'admin' },
    'tiendas/norte': {
      ...nuevaTienda({ id: 'norte', nombre: 'Norte', rubro: 'indumentaria', plan }),
      whatsapp: { numero: '5493834000000', via: 'web', conectado: true },
    },
    'tiendas/sur': nuevaTienda({ id: 'sur', nombre: 'Sur', rubro: 'general', plan }),
    'tiendas/norte/config/categorias': {
      lista: [
        { id: 'abrigos', nombre: 'Abrigos' },
        { id: 'remeras', nombre: 'Remeras' },
      ],
    },
    'tiendas/norte/config/agente': {
      activo: true,
      claveCargada: true,
      seguimiento: { activo: true, horas: 24, maximo: 2 },
      ...agente,
    },
    'tiendas/norte/products/1': producto({
      name: 'Campera oversize',
      price: 89000,
      stock: 4,
      tags: ['beige', 'gabardina'],
      options: [{ id: 'talle', label: 'Talle', choices: ['S', 'M', 'L'] }],
      order: 1,
    }),
    'tiendas/norte/products/2': producto({
      name: 'Remera básica',
      category: 'remeras',
      price: 12000,
      priceX10: 9000,
      stock: 40,
      order: 2,
    }),
    'tiendas/norte/products/3': producto({ name: 'Campera de jean', price: 76000, stock: 0, order: 3 }),
  })
  const cuentas = crearCuentas()
  const cofre = crearCofre('una-clave-de-prueba-bien-larga')
  db.doc('tiendas/norte/privado/gemini').set({ clave: cofre.cerrar('clave-gemini') })
  const push = webpush && crearPush({ db, FieldValue, fallar, webpush, contacto: 'https://vidriera.test' })
  const armado = crearOperaciones({
    db,
    auth: cuentas,
    FieldValue,
    Timestamp,
    fallar,
    cofre,
    modelo,
    direccion: 'https://vidriera.test',
    comprobarClave: async () => ['gemini-3.8-flash'],
    meta: meta?.({ db, FieldValue, cofre }) ?? null,
    esClaveMaestra: async (clave) => Boolean(claveMaestra) && clave === claveMaestra,
    transportistas,
    firmar: async (texto) => `firma:${texto}`,
    mercadopago,
    notificar: push?.notificar,
    ...(ahora ? { ahora } : {}),
  })
  const leer = async (ruta) => (await db.doc(ruta).get()).data()
  return {
    db,
    cuentas,
    cofre,
    leer,
    ...armado,
    operaciones: { ...armado.operaciones, ...push?.operaciones },
  }
}
