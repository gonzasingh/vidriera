import { crearAgente } from './agente.js'
import { crearPedidos } from './pedidos.js'
import { crearOperacionesEnvio } from './operacionesEnvio.js'
import { crearOperacionesPago } from './operacionesPago.js'
import { POR_MERCADOPAGO, cobraOnline } from './pagos.js'
import { MODELO_BASE, verificarClave } from './gemini.js'
import { PLANES, PLANES_VALIDOS, permite } from './planes.js'
import { normalizarTelefono } from './telefono.js'
import {
  CLAVE_MINIMA,
  ID_VALIDO,
  IDS_RESERVADOS,
  RUBROS_VALIDOS,
  USUARIO_ADMIN,
  USUARIO_VALIDO,
  categoriasDe,
  correoDe,
  nuevaTienda,
} from './tienda.js'

const TOPE_SOLICITUDES = 100
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const IMAGEN = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/
export const MAX_ICONO = 60_000

export const crearClaveDe =
  ({ db, cofre }) =>
  async (tienda) => {
    const snap = await db.doc(`tiendas/${tienda.id}/privado/gemini`).get()
    if (!snap.exists || !snap.data().clave) throw new Error('Falta cargar la clave de Gemini')
    return cofre.abrir(snap.data().clave)
  }

export function crearOperaciones({
  db,
  auth,
  FieldValue,
  Timestamp,
  fallar,
  cofre,
  modelo,
  direccion = '',
  meta = null,
  comprobarClave = verificarClave,
  esClaveMaestra = async () => false,
  transportistas = null,
  firmar = async (texto) => texto,
  anotarEnvio = () => {},
  mercadopago = null,
  anotarPago = () => {},
  notificar,
  ahora = Date.now,
}) {
  const pedidos = crearPedidos({ db, FieldValue, fallar, notificar })
  const agente = crearAgente({
    db,
    FieldValue,
    Timestamp,
    pedidos,
    modelo,
    direccion,
    notificar,
    claveDe: crearClaveDe({ db, cofre }),
  })

  const texto = (valor, max, problema) => {
    const limpio = String(valor ?? '')
      .trim()
      .replace(/\s+/g, ' ')
    if (!limpio || limpio.length > max) throw fallar('invalid-argument', problema)
    return limpio
  }

  const perfilDe = async (quien) => {
    if (!quien?.uid) return null
    const snap = await db.doc(`usuarios/${quien.uid}`).get()
    return snap.exists ? snap.data() : null
  }

  const exigirAdmin = async (quien) => {
    if ((await perfilDe(quien))?.rol !== 'admin')
      throw fallar('permission-denied', 'Solo el administrador puede hacer esto')
  }

  const leerTienda = async (id) => {
    const limpio = String(id ?? '')
    if (!ID_VALIDO.test(limpio)) throw fallar('invalid-argument', 'Revisá la tienda')
    const snap = await db.collection('tiendas').doc(limpio).get()
    if (!snap.exists) throw fallar('not-found', 'No encontramos esa tienda')
    return { id: limpio, ...snap.data() }
  }

  const exigirEquipo = async (d, quien) => {
    const perfil = await perfilDe(quien)
    if (!perfil || (perfil.rol !== 'admin' && perfil.tiendaId !== d.tiendaId)) {
      throw fallar('permission-denied', 'No tenés acceso a esta tienda')
    }
    return leerTienda(d.tiendaId)
  }

  const exigirPro = async (d, quien) => {
    const tienda = await exigirEquipo(d, quien)
    if (!permite(tienda, 'agente')) throw fallar('failed-precondition', 'El agente de WhatsApp viene con el plan Pro')
    return tienda
  }

  const envios = crearOperacionesEnvio({
    db,
    FieldValue,
    fallar,
    cofre,
    transportistas,
    firmar,
    ahora,
    pedidos,
    leerTienda,
    exigirEquipo,
    anotar: anotarEnvio,
  })

  const pagos = crearOperacionesPago({
    db,
    FieldValue,
    fallar,
    cofre,
    mercadopago,
    direccion,
    ahora,
    leerTienda,
    exigirEquipo,
    notificar,
    anotar: anotarPago,
  })

  const accesoDe = (d) => {
    const usuario = String(d.usuario ?? '')
      .trim()
      .toLowerCase()
    if (!USUARIO_VALIDO.test(usuario) || usuario === USUARIO_ADMIN) {
      throw fallar('invalid-argument', 'El usuario lleva de 3 a 30 letras, números, puntos o guiones')
    }
    const clave = String(d.clave ?? '')
    if (clave.length < CLAVE_MINIMA || clave.length > 100) {
      throw fallar('invalid-argument', `La clave tiene que tener al menos ${CLAVE_MINIMA} caracteres`)
    }
    return { usuario, clave }
  }

  const cuentaDe = (email) =>
    auth.getUserByEmail(email).catch((e) => {
      if (e.code === 'auth/user-not-found') return null
      throw e
    })

  const borrarCuenta = (uid) =>
    auth.deleteUser(uid).catch((e) => {
      if (e.code !== 'auth/user-not-found') throw e
    })

  async function darAcceso(tiendaId, { usuario, clave }, nombre) {
    const email = correoDe(usuario)
    const anterior = await cuentaDe(email)
    if (anterior) {
      const perfil = await db.doc(`usuarios/${anterior.uid}`).get()
      if (perfil.exists && perfil.data().tiendaId !== tiendaId) {
        throw fallar('already-exists', 'Ese usuario ya está en uso. Elegí otro.')
      }
      await db.doc(`usuarios/${anterior.uid}`).delete()
      await borrarCuenta(anterior.uid)
    }
    const cuenta = await auth.createUser({ email, password: clave, displayName: nombre })
    await db.doc(`usuarios/${cuenta.uid}`).set({ tiendaId, nombre, usuario, email, rol: 'dueño' })
    return cuenta.uid
  }

  const dueniosDe = async (tiendaId) => {
    const snap = await db.collection('usuarios').where('tiendaId', '==', tiendaId).get()
    return snap.docs.filter((d) => d.data().rol !== 'admin')
  }

  const quitarAccesos = async (lista) => {
    for (const d of lista) {
      await d.ref.delete()
      await borrarCuenta(d.id)
    }
  }

  return {
    agente,
    pedidos,
    pagos: {
      recibirAviso: pagos.recibirAviso,
      renovarConexiones: pagos.renovarConexiones,
      revisarAbiertas: pagos.revisarAbiertas,
    },
    operaciones: {
      ...pagos.operaciones,

      async prepararMaestra(d, quien) {
        const clave = String(d.clave ?? '')
        if (clave.length < CLAVE_MINIMA || clave.length > 100 || !(await esClaveMaestra(clave))) return { ok: false }
        const email = correoDe(USUARIO_ADMIN)
        let cuenta = await cuentaDe(email)
        if (cuenta && quien?.uid !== cuenta.uid) await auth.updateUser(cuenta.uid, { password: clave })
        if (!cuenta) cuenta = await auth.createUser({ email, password: clave, displayName: 'Cuenta maestra' })
        await db
          .doc(`usuarios/${cuenta.uid}`)
          .set({ tiendaId: '*', rol: 'admin', usuario: USUARIO_ADMIN, nombre: 'Cuenta maestra', email })
        return { ok: true }
      },

      async crearTienda(d, quien) {
        await exigirAdmin(quien)
        const id = String(d.tiendaId ?? '')
          .trim()
          .toLowerCase()
        if (!ID_VALIDO.test(id) || IDS_RESERVADOS.includes(id)) {
          throw fallar('invalid-argument', 'El link lleva de 3 a 40 letras, números y guiones')
        }
        const nombre = texto(d.nombre, 80, 'Escribí el nombre de la tienda (hasta 80 letras)')
        const rubro = RUBROS_VALIDOS.includes(d.rubro) ? d.rubro : 'general'
        const plan = PLANES_VALIDOS.includes(d.plan) ? d.plan : 'prueba'
        const datos = accesoDe(d)
        const ref = db.collection('tiendas').doc(id)
        if ((await ref.get()).exists) throw fallar('already-exists', 'Ya hay una tienda con ese link')
        await darAcceso(id, datos, nombre)
        const ficha = nuevaTienda({ id, nombre, rubro, plan })
        const numero = normalizarTelefono(d.whatsapp)
        if (numero) ficha.whatsapp.numero = numero
        const alta = db.batch()
        alta.create(ref, { ...ficha, creado: FieldValue.serverTimestamp() })
        alta.set(ref.collection('config').doc('categorias'), { lista: categoriasDe(rubro) })
        await alta.commit()
        return { tiendaId: id, usuario: datos.usuario }
      },

      async definirAcceso(d, quien) {
        await exigirAdmin(quien)
        const tienda = await leerTienda(d.tiendaId)
        const datos = accesoDe(d)
        const anteriores = await dueniosDe(tienda.id)
        const uid = await darAcceso(tienda.id, datos, tienda.nombre)
        await quitarAccesos(anteriores.filter((x) => x.id !== uid))
        return { usuario: datos.usuario }
      },

      async eliminarTienda(d, quien) {
        await exigirAdmin(quien)
        const tienda = await leerTienda(d.tiendaId)
        if (d.confirmacion !== tienda.id) throw fallar('failed-precondition', `Para confirmar escribí ${tienda.id}`)
        await quitarAccesos(await dueniosDe(tienda.id))
        await db.recursiveDelete(db.collection('tiendas').doc(tienda.id))
        return { ok: true }
      },

      async pedirTienda(d) {
        if (d.sitio) return { ok: true }
        const nombre = texto(d.nombre, 80, 'Escribí tu nombre')
        const negocio = texto(d.negocio, 80, 'Escribí el nombre de tu negocio')
        const telefono = normalizarTelefono(d.telefono)
        if (!telefono) throw fallar('invalid-argument', 'Revisá el número de WhatsApp')
        const ref = db.collection('solicitudes').doc(telefono)
        if (
          !(await ref.get()).exists &&
          (await db.collection('solicitudes').count().get()).data().count >= TOPE_SOLICITUDES
        ) {
          throw fallar('resource-exhausted', 'Estamos con muchos pedidos. Probá de nuevo mañana.')
        }
        await ref.set({
          nombre,
          negocio,
          telefono,
          rubro: RUBROS_VALIDOS.includes(d.rubro) ? d.rubro : 'general',
          plan: Object.hasOwn(PLANES, d.plan) ? d.plan : null,
          mensaje: String(d.mensaje ?? '')
            .trim()
            .slice(0, 300),
          creado: FieldValue.serverTimestamp(),
        })
        return { ok: true }
      },

      async crearPedido(d, quien) {
        const tienda = await leerTienda(d.tiendaId)
        if (tienda.compra?.cuenta === 'obligatoria' && !quien?.uid) {
          throw fallar('unauthenticated', 'Iniciá sesión para finalizar la compra')
        }
        const envio = await envios.verificarEnvio(tienda, d.envio, d.items)
        const online = d.pago === POR_MERCADOPAGO && cobraOnline(tienda)
        if (online && !EMAIL.test(String(d.comprador?.email ?? '').trim())) {
          throw fallar('invalid-argument', 'Escribí un email válido para pagar con Mercado Pago')
        }
        return pedidos.crear(tienda, { items: d.items, comprador: d.comprador, usuario: quien, envio, online })
      },

      async guardarIcono(d, quien) {
        const tienda = await exigirEquipo(d, quien)
        const icono = String(d.icono ?? '')
        if (icono && (icono.length > MAX_ICONO || !IMAGEN.test(icono))) {
          throw fallar('invalid-argument', 'El ícono tiene que ser una imagen PNG, JPG o WebP liviana')
        }
        await db.collection('tiendas').doc(tienda.id).update({ icono, actualizado: FieldValue.serverTimestamp() })
        return { ok: true }
      },

      cotizarEnvio: envios.cotizarEnvio,
      guardarEnvios: envios.guardarEnvios,
      conectarTransportista: envios.conectarTransportista,
      desconectarTransportista: envios.desconectarTransportista,

      async guardarClaveGemini(d, quien) {
        const tienda = await exigirPro(d, quien)
        const clave = String(d.clave ?? '').trim()
        if (clave.length < 20 || clave.length > 300 || /\s/.test(clave)) {
          throw fallar('invalid-argument', 'Esa clave no parece completa. Copiala de nuevo desde Google AI Studio.')
        }
        let modelos
        try {
          modelos = await comprobarClave(clave)
        } catch (e) {
          throw fallar('failed-precondition', e.message)
        }
        const base = db.collection('tiendas').doc(tienda.id)
        await base
          .collection('privado')
          .doc('gemini')
          .set({ clave: cofre.cerrar(clave), actualizado: FieldValue.serverTimestamp() })
        await base
          .collection('config')
          .doc('agente')
          .set({ claveCargada: true, terminaEn: clave.slice(-4) }, { merge: true })
        return { ok: true, modelos: modelos.filter((m) => m.includes('flash')).slice(0, 20) }
      },

      async quitarClaveGemini(d, quien) {
        const tienda = await exigirEquipo(d, quien)
        const base = db.collection('tiendas').doc(tienda.id)
        await base.collection('privado').doc('gemini').delete()
        await base
          .collection('config')
          .doc('agente')
          .set({ claveCargada: false, terminaEn: '', activo: false }, { merge: true })
        return { ok: true }
      },

      async probarAgente(d, quien) {
        const tienda = await exigirPro(d, quien)
        const telefono = `prueba-${quien.uid}`
        const ref = db.doc(`tiendas/${tienda.id}/conversaciones/${telefono}`)
        if (d.reiniciar) {
          await db.recursiveDelete(ref)
          return { mensajes: [] }
        }
        const foto = IMAGEN.exec(d.foto ?? '')
        if (d.foto && (!foto || d.foto.length > 900000)) throw fallar('invalid-argument', 'No pudimos leer esa foto')
        if (!foto && !String(d.texto ?? '').trim()) throw fallar('invalid-argument', 'Escribí un mensaje')
        await ref.set({ atiende: 'agente' }, { merge: true })
        const r = await agente.atender({
          tiendaId: tienda.id,
          telefono,
          texto: d.texto,
          adjunto: foto ? { mime: foto[1], datos: foto[2] } : null,
          miniatura: foto ? d.foto : '',
          prueba: true,
        })
        if (r.error) throw fallar('failed-precondition', r.error)
        const { etapa, interes, resumen, monto, atiende, motivo } = r.ficha ?? {}
        return { mensajes: r.mensajes, ficha: { etapa, interes, resumen, monto, atiende, motivo } }
      },

      async responderConversacion(d, quien) {
        const tienda = await exigirPro(d, quien)
        const telefono = String(d.telefono ?? '')
        if (!/^\d{8,15}$/.test(telefono)) throw fallar('invalid-argument', 'Revisá el número')
        const mensaje = String(d.texto ?? '').trim()
        if (!mensaje || mensaje.length > 2000)
          throw fallar('invalid-argument', 'Escribí un mensaje de hasta 2000 letras')
        const base = db.collection('tiendas').doc(tienda.id)
        const ref = base.collection('conversaciones').doc(telefono)
        if (!(await ref.get()).exists) throw fallar('not-found', 'No encontramos esa conversación')
        if (tienda.whatsapp?.via === 'meta' && meta) {
          try {
            await meta.enviar(tienda, telefono, [{ texto: mensaje }])
          } catch (e) {
            throw fallar('failed-precondition', e.message)
          }
        } else {
          await base
            .collection('salida')
            .doc()
            .set({ telefono, texto: mensaje, estado: 'pendiente', intentos: 0, creado: FieldValue.serverTimestamp() })
        }
        await ref
          .collection('mensajes')
          .doc()
          .set({ de: 'persona', texto: mensaje, creado: FieldValue.serverTimestamp() })
        await ref.set(
          {
            atiende: 'persona',
            sinLeer: 0,
            ultimoTexto: mensaje.slice(0, 200),
            ultimoDe: 'persona',
            proximoSeguimiento: null,
            actualizado: FieldValue.serverTimestamp(),
          },
          { merge: true },
        )
        return { ok: true }
      },

      async conectarMeta(d, quien) {
        const tienda = await exigirPro(d, quien)
        if (!meta) throw fallar('failed-precondition', 'La API de Meta no está configurada en el servidor')
        const phoneNumberId = String(d.phoneNumberId ?? '').trim()
        const wabaId = String(d.wabaId ?? '').trim()
        const token = String(d.token ?? '').trim()
        if (!/^\d{6,30}$/.test(phoneNumberId))
          throw fallar('invalid-argument', 'El identificador del número son solo dígitos')
        if (!/^\d{6,30}$/.test(wabaId))
          throw fallar('invalid-argument', 'El identificador de la cuenta de WhatsApp Business son solo dígitos')
        if (token.length < 40) throw fallar('invalid-argument', 'Ese token no parece completo')
        let numero
        try {
          numero = await meta.comprobar(phoneNumberId, token)
        } catch (e) {
          throw fallar('failed-precondition', e.message)
        }
        let avisosA
        try {
          avisosA = await meta.suscribir(wabaId, phoneNumberId, token)
        } catch (e) {
          throw fallar('failed-precondition', `No pudimos suscribir la cuenta a los avisos. ${e.message}`)
        }
        const tokenVence = (await meta.vencimiento?.(token)) ?? null
        const base = db.collection('tiendas').doc(tienda.id)
        await base
          .collection('privado')
          .doc('meta')
          .set({ token: cofre.cerrar(token), actualizado: FieldValue.serverTimestamp() })
        await base.update({
          'whatsapp.via': 'meta',
          'whatsapp.phoneNumberId': phoneNumberId,
          'whatsapp.wabaId': wabaId,
          'whatsapp.avisosA': avisosA,
          'whatsapp.conectado': true,
          'whatsapp.tokenVence': tokenVence,
          'whatsapp.falla': null,
        })
        return { numero, avisosA, tokenVence }
      },

      async usarWhatsAppWeb(d, quien) {
        const tienda = await exigirPro(d, quien)
        const base = db.collection('tiendas').doc(tienda.id)
        await base.collection('privado').doc('meta').delete()
        await base.update({ 'whatsapp.via': 'web', 'whatsapp.phoneNumberId': '', 'whatsapp.conectado': false })
        return { ok: true }
      },

      async describirFoto(d, quien) {
        const tienda = await exigirPro(d, quien)
        const foto = IMAGEN.exec(d.foto ?? '')
        if (!foto || d.foto.length > 900000) throw fallar('invalid-argument', 'No pudimos leer esa foto')
        const config = await agente.leerConfig(tienda.id)
        let contenido
        try {
          contenido = await modelo({
            clave: await crearClaveDe({ db, cofre })(tienda),
            modelo: config.modelo ?? MODELO_BASE,
            sistema:
              'Describís fotos de productos para un buscador. Respondé solo con 4 a 10 palabras clave en español separadas por comas: tipo de producto, colores, material, estampado, estilo.',
            contenidos: [
              {
                role: 'user',
                parts: [
                  { inlineData: { mimeType: foto[1], data: foto[2] } },
                  { text: `Producto: ${String(d.nombre ?? '').slice(0, 120)}` },
                ],
              },
            ],
            tienda,
          })
        } catch (e) {
          throw fallar('failed-precondition', e.message)
        }
        const palabras = (contenido.parts ?? [])
          .map((p) => (p.thought ? '' : (p.text ?? '')))
          .join('')
          .split(/[,\n]/)
          .map((p) => p.trim().toLowerCase().replace(/\.$/, ''))
          .filter((p) => p && p.length <= 40)
        return { etiquetas: [...new Set(palabras)].slice(0, 12) }
      },
    },
  }
}
