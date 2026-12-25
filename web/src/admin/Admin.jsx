import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../contexto/Sesion'
import { completarTienda } from '../contexto/Tienda'
import { entrarComo } from '../firebase/sdk'
import Cargando from '../marca/Cargando'
import Marca from '../marca/Marca'
import { MARCA } from '../marca/contacto'
import { USA_MEMORIA, linkPublico } from '../modo'
import { Campo, Dialogo, Etiqueta, Icono, useAccion, useDialogo } from '../panel/ui'
import {
  borrarSolicitud,
  cambiarPlan,
  crearTienda,
  definirAcceso,
  eliminarTienda,
  escucharAccesos,
  escucharSolicitudes,
  escucharTiendas,
  pausarTienda,
} from '../servicios/tienda'
import { tokensDe } from '../tema'
import { aFecha, formatearFechaCorta } from '../utiles/fechas'
import Gota from '../vidrio/Gota'
import { DIAS_PRUEBA, PLANES, planDe, precioTexto } from '../../../compartido/planes.js'
import { linkWhatsApp, telefonoLegible } from '../../../compartido/telefono.js'
import { CLAVE_MINIMA, ESTILOS, ID_VALIDO, IDS_RESERVADOS, RUBROS, idDesde } from '../../../compartido/tienda.js'
import { destinoDe } from './Ingresar'
import '../panel/panel.css'
import '../panel/propio.css'
import './admin.css'
import '../panel/tema.css'

const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789'
const claveNueva = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => LETRAS[n % LETRAS.length]).join('')

function EtiquetaPlan({ tienda }) {
  const plan = planDe(tienda)
  if (plan.vencida) return <Etiqueta tono="error">Prueba vencida</Etiqueta>
  if (plan.prueba)
    return (
      <Etiqueta tono="generada">
        Prueba{plan.dias !== null && `, ${plan.dias === 1 ? 'queda 1 día' : `quedan ${plan.dias} días`}`}
      </Etiqueta>
    )
  return <Etiqueta tono={plan.id === 'pro' ? 'parcial' : 'apagado'}>{plan.nombre}</Etiqueta>
}

function Entrega({ datos }) {
  const { cerrar } = useDialogo()
  const [copiado, setCopiado] = useState(false)
  const texto = [
    `Tienda de ${datos.nombre}`,
    `Para tus clientes: ${linkPublico(datos.id)}`,
    `Tu panel: ${linkPublico('ingresar')}`,
    `Usuario: ${datos.usuario}`,
    `Contraseña: ${datos.clave}`,
  ].join('\n')
  return (
    <div className="formulario">
      <p className="aviso">Copiá estos datos ahora. La contraseña no se vuelve a mostrar.</p>
      <pre className="entrega">{texto}</pre>
      <div className="acciones">
        <button
          type="button"
          className="btn"
          onClick={() =>
            navigator.clipboard.writeText(texto).then(
              () => setCopiado(true),
              () => {},
            )
          }
        >
          {copiado ? 'Copiado' : 'Copiar para mandar'}
        </button>
        <button type="button" className="btn btn--suave" onClick={cerrar}>
          Cerrar
        </button>
      </div>
    </div>
  )
}

function Error({ children }) {
  return children ? (
    <p className="aviso aviso--error" role="alert">
      {children}
    </p>
  ) : null
}

function NuevaTienda({ solicitud }) {
  const { cerrar } = useDialogo()
  const { ocupado, error, ejecutar, setError } = useAccion()
  const [entrega, setEntrega] = useState(null)
  const [tocado, setTocado] = useState({})
  const [datos, setDatos] = useState(() => {
    const id = idDesde(solicitud?.negocio)
    return {
      nombre: solicitud?.negocio ?? '',
      id,
      rubro: solicitud?.rubro ?? 'general',
      plan: 'prueba',
      whatsapp: solicitud ? telefonoLegible(solicitud.telefono) : '',
      usuario: id.slice(0, 30),
      clave: claveNueva(),
    }
  })

  const cambiar = (campo) => (e) => {
    const { value } = e.target
    setTocado((t) => ({ ...t, [campo]: true }))
    setDatos((d) => {
      if (campo !== 'nombre') return { ...d, [campo]: campo === 'id' ? value.toLowerCase() : value }
      const id = tocado.id ? d.id : idDesde(value)
      return { ...d, nombre: value, id, usuario: tocado.usuario ? d.usuario : id.slice(0, 30) }
    })
  }

  if (entrega) return <Entrega datos={entrega} />

  const crear = async (e) => {
    e.preventDefault()
    if (!ID_VALIDO.test(datos.id) || IDS_RESERVADOS.includes(datos.id))
      return setError('El link lleva de 3 a 40 letras, números y guiones.')
    if (datos.clave.length < CLAVE_MINIMA) return setError(`La contraseña tiene al menos ${CLAVE_MINIMA} caracteres.`)
    const usuario = datos.usuario.trim().toLowerCase()
    const ok = await ejecutar(() => crearTienda({ ...datos, tiendaId: datos.id, usuario }))
    if (!ok) return undefined
    if (solicitud) borrarSolicitud(solicitud.id).catch(() => {})
    return setEntrega({ id: datos.id, nombre: datos.nombre.trim(), usuario, clave: datos.clave })
  }

  return (
    <form className="formulario" onSubmit={crear}>
      <div className="campos">
        <Campo etiqueta="Nombre" className="campo--ancho">
          <input required maxLength={80} value={datos.nombre} onChange={cambiar('nombre')} />
        </Campo>
        <Campo
          etiqueta="Link"
          className="campo--ancho"
          ayuda={datos.id ? linkPublico(datos.id) : 'Se arma solo con el nombre'}
        >
          <input
            required
            maxLength={40}
            autoCapitalize="none"
            spellCheck={false}
            value={datos.id}
            onChange={cambiar('id')}
          />
        </Campo>
        <Campo etiqueta="Rubro" ayuda={`Arranca con: ${RUBROS[datos.rubro].categorias.join(', ')}`}>
          <select value={datos.rubro} onChange={cambiar('rubro')}>
            {Object.entries(RUBROS).map(([id, r]) => (
              <option key={id} value={id}>
                {r.titulo}
              </option>
            ))}
          </select>
        </Campo>
        <Campo
          etiqueta="Plan"
          ayuda={solicitud?.plan ? `En el pedido eligió el ${PLANES[solicitud.plan].nombre}` : undefined}
        >
          <select value={datos.plan} onChange={cambiar('plan')}>
            <option value="prueba">Prueba de {DIAS_PRUEBA} días</option>
            {Object.entries(PLANES).map(([id, p]) => (
              <option key={id} value={id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="WhatsApp de la tienda" ayuda="Opcional. Después lo cambia el cliente.">
          <input type="tel" value={datos.whatsapp} onChange={cambiar('whatsapp')} />
        </Campo>
        <Campo etiqueta="Usuario del cliente">
          <input
            required
            maxLength={30}
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            value={datos.usuario}
            onChange={cambiar('usuario')}
          />
        </Campo>
        <Campo etiqueta="Contraseña del cliente">
          <input
            required
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            value={datos.clave}
            onChange={cambiar('clave')}
          />
        </Campo>
      </div>
      <Error>{error}</Error>
      <div className="acciones acciones--pie">
        <span className="acciones__relleno" />
        <button type="button" className="btn btn--suave" onClick={cerrar}>
          Cancelar
        </button>
        <button className="btn" disabled={ocupado}>
          {ocupado ? 'Creando…' : 'Crear tienda'}
        </button>
      </div>
    </form>
  )
}

function Plan({ tienda }) {
  const { cerrar } = useDialogo()
  const { ocupado, error, ejecutar } = useAccion()
  const actual = planDe(tienda)
  const [plan, setPlan] = useState(actual.prueba ? 'pro' : actual.id)
  return (
    <form
      className="formulario"
      onSubmit={async (e) => {
        e.preventDefault()
        if (await ejecutar(() => cambiarPlan(tienda.id, plan))) cerrar()
      }}
    >
      <p className="grupo__nota">
        Ahora: <EtiquetaPlan tienda={tienda} />
      </p>
      <div className="segmentado" role="radiogroup" aria-label="Plan">
        <Gota hacia="input:checked + span" clave={plan} />
        {Object.entries(PLANES).map(([id, p]) => (
          <label key={id} className="segmentado__opcion">
            <input type="radio" name="plan" checked={plan === id} onChange={() => setPlan(id)} />
            <span>
              {p.nombre}
              {p.precio ? `, ${precioTexto(p.precio)}` : ''}
            </span>
          </label>
        ))}
      </div>
      <p className="grupo__nota">
        {plan === 'pro'
          ? 'Suma el agente de WhatsApp y el tablero de chats.'
          : 'La tienda y el panel completos, sin agente. Lo que cargó del Pro queda guardado.'}
      </p>
      <Error>{error}</Error>
      <button className="btn" disabled={ocupado || (!actual.prueba && plan === actual.id)}>
        Guardar
      </button>
    </form>
  )
}

function Acceso({ tienda, usuario: anterior }) {
  const { ocupado, error, ejecutar } = useAccion()
  const [usuario, setUsuario] = useState(anterior ?? tienda.id.slice(0, 30))
  const [clave, setClave] = useState(claveNueva)
  const [entrega, setEntrega] = useState(null)
  if (entrega) return <Entrega datos={entrega} />
  return (
    <form
      className="formulario"
      onSubmit={async (e) => {
        e.preventDefault()
        const limpio = usuario.trim().toLowerCase()
        if (await ejecutar(() => definirAcceso({ tiendaId: tienda.id, usuario: limpio, clave })))
          setEntrega({ id: tienda.id, nombre: tienda.nombre, usuario: limpio, clave })
      }}
    >
      <p className="grupo__nota">La contraseña anterior deja de servir.</p>
      <Campo etiqueta="Usuario">
        <input
          required
          maxLength={30}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
        />
      </Campo>
      <Campo etiqueta="Contraseña nueva">
        <input
          required
          minLength={CLAVE_MINIMA}
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
      </Campo>
      <Error>{error}</Error>
      <button className="btn" disabled={ocupado}>
        {ocupado ? 'Guardando…' : 'Guardar acceso'}
      </button>
    </form>
  )
}

function Eliminar({ tienda }) {
  const { cerrar } = useDialogo()
  const { ocupado, error, ejecutar } = useAccion()
  const [texto, setTexto] = useState('')
  return (
    <form
      className="formulario"
      onSubmit={async (e) => {
        e.preventDefault()
        if (await ejecutar(() => eliminarTienda({ tiendaId: tienda.id, confirmacion: texto }))) cerrar()
      }}
    >
      <p className="aviso aviso--atencion">
        Se borran los productos, ventas, chats y accesos. No se puede deshacer. Si dejó de pagar, conviene pausarla.
      </p>
      <Campo etiqueta={`Para confirmar escribí ${tienda.id}`}>
        <input
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </Campo>
      <Error>{error}</Error>
      <button className="btn btn--peligro" disabled={ocupado || texto !== tienda.id}>
        Eliminar para siempre
      </button>
    </form>
  )
}

const DIALOGOS = {
  plan: ['Plan', Plan],
  acceso: ['Acceso del cliente', Acceso],
  eliminar: ['Eliminar tienda', Eliminar],
}

function Fila({ ficha, usuario, onAbrir }) {
  const tienda = completarTienda(ficha)
  const { vars, fondo } = tokensDe(tienda.colores, tienda.estilo)
  const { ocupado, error, ejecutar } = useAccion()
  const pausada = tienda.activo === false
  return (
    <li className="tienda-fila" data-pausada={pausada || undefined}>
      <span className="tienda-fila__sello" style={{ background: fondo }} aria-hidden="true">
        {tienda.logo ? (
          <img src={tienda.logo} alt="" />
        ) : (
          <b style={{ background: vars['--principal'], color: vars['--sobre-principal'] }}>{tienda.nombre[0]}</b>
        )}
        <i style={{ background: vars['--secundario'] }} />
        <i style={{ background: vars['--acento'] }} />
      </span>
      <div className="tienda-fila__datos">
        <h2>{tienda.nombre}</h2>
        <p>
          /{tienda.id}, {ESTILOS[tienda.estilo].nombre}
        </p>
        <p>{usuario ? `Usuario ${usuario}` : 'Sin acceso de cliente'}</p>
        <div className="acciones">
          <EtiquetaPlan tienda={tienda} />
          {pausada && <Etiqueta tono="apagado">En pausa</Etiqueta>}
        </div>
      </div>
      <div className="tienda-fila__acciones">
        <Link className="btn btn--chico" to={`/${tienda.id}/panel`}>
          Entrar al panel
        </Link>
        <Link className="btn btn--suave btn--chico" to={`/${tienda.id}`}>
          Ver tienda
        </Link>
        <button type="button" className="btn btn--suave btn--chico" onClick={() => onAbrir('plan')}>
          Plan
        </button>
        <button type="button" className="btn btn--suave btn--chico" onClick={() => onAbrir('acceso')}>
          Acceso
        </button>
        <button
          type="button"
          className="btn btn--suave btn--chico"
          disabled={ocupado}
          onClick={() => ejecutar(() => pausarTienda(tienda.id, pausada))}
        >
          {pausada ? 'Reactivar' : 'Pausar'}
        </button>
        <button
          type="button"
          className="icono-boton icono-boton--peligro"
          onClick={() => onAbrir('eliminar')}
          aria-label={`Eliminar ${tienda.nombre}`}
        >
          <Icono nombre="papelera" />
        </button>
      </div>
      <Error>{error}</Error>
    </li>
  )
}

function Solicitudes({ lista, onCrear }) {
  const { error, ejecutar } = useAccion()
  if (lista.length === 0) return null
  return (
    <section className="seccion">
      <h2 className="seccion__titulo">
        {lista.length === 1 ? 'Un pedido de tienda' : `${lista.length} pedidos de tienda`}
      </h2>
      <ul className="lista">
        {lista.map((s) => (
          <li key={s.id} className="pedido">
            <div className="pedido__cabecera">
              <div>
                <p className="pedido__cliente">{s.negocio}</p>
                <p className="pedido__meta">
                  {s.nombre}, {RUBROS[s.rubro]?.titulo.toLowerCase()}. {formatearFechaCorta(aFecha(s.creado))}
                </p>
              </div>
              {PLANES[s.plan] && <Etiqueta tono="parcial">Quiere el {PLANES[s.plan].nombre}</Etiqueta>}
            </div>
            {s.mensaje && <p className="pedido__entrega">“{s.mensaje}”</p>}
            <div className="acciones">
              <button type="button" className="btn btn--chico" onClick={() => onCrear(s)}>
                Crear su tienda
              </button>
              <a
                className="btn btn--suave btn--chico"
                href={linkWhatsApp(
                  s.telefono,
                  `Hola ${s.nombre.split(' ')[0]}, te escribo de ${MARCA} por la tienda de ${s.negocio}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icono nombre="chat" />
                Escribirle
              </a>
              <button
                type="button"
                className="btn btn--peligro-suave btn--chico"
                onClick={() => ejecutar(() => borrarSolicitud(s.id))}
              >
                Descartar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <Error>{error}</Error>
    </section>
  )
}

function MisTiendas() {
  const { logout } = useAuth()
  const [tiendas, setTiendas] = useState(null)
  const [accesos, setAccesos] = useState([])
  const [solicitudes, setSolicitudes] = useState([])
  const [falla, setFalla] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [nueva, setNueva] = useState(null)
  const [abierto, setAbierto] = useState(null)

  useEffect(() => {
    const parar = [
      escucharTiendas(setTiendas, () => setFalla(true)),
      escucharAccesos(setAccesos, () => setAccesos([])),
      escucharSolicitudes(setSolicitudes, () => setSolicitudes([])),
    ]
    return () => parar.forEach((p) => p())
  }, [])

  const filtro = idDesde(busqueda)
  const visibles = (tiendas ?? []).filter((t) => !filtro || idDesde(`${t.nombre} ${t.id}`).includes(filtro))
  const usuarioDe = (id) => accesos.find((a) => a.tiendaId === id)?.usuario
  const tiendaAbierta = abierto && tiendas?.find((t) => t.id === abierto.id)
  const [titulo, Contenido] = DIALOGOS[abierto?.que] ?? []

  return (
    <div className="panel panel--admin">
      <header className="admin-barra">
        <Link to="/">
          <Marca tam={38} />
        </Link>
        <button type="button" className="btn btn--suave btn--chico" onClick={logout}>
          Salir
        </button>
      </header>
      <main className="panel__contenido">
        <header className="panel__encabezado">
          <div>
            <h1 className="panel__titulo">Mis tiendas</h1>
            <p className="panel__bajada">
              Entrás a cualquiera con tu cuenta maestra, sin pedirle la contraseña a nadie.
            </p>
          </div>
          <button type="button" className="btn" onClick={() => setNueva({})}>
            <Icono nombre="mas" />
            Nueva tienda
          </button>
        </header>

        <Solicitudes lista={solicitudes} onCrear={(solicitud) => setNueva({ solicitud })} />

        {falla && <Error>No pudimos leer las tiendas. Revisá las reglas de Firestore.</Error>}
        {tiendas === null && !falla && <Cargando />}
        {tiendas?.length > 5 && (
          <Campo etiqueta="Buscar">
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </Campo>
        )}
        {tiendas?.length === 0 && (
          <div className="vacio">
            <p className="vacio__titulo">Todavía no hay tiendas</p>
            <p>Creá la primera y mandale el acceso a tu cliente.</p>
          </div>
        )}
        <ul className="lista">
          {visibles.map((t) => (
            <Fila key={t.id} ficha={t} usuario={usuarioDe(t.id)} onAbrir={(que) => setAbierto({ que, id: t.id })} />
          ))}
        </ul>
      </main>

      {nueva && (
        <Dialogo
          titulo="Nueva tienda"
          subtitulo={nueva.solicitud && `Para ${nueva.solicitud.nombre}`}
          onClose={() => setNueva(null)}
          ancho
        >
          <NuevaTienda solicitud={nueva.solicitud} />
        </Dialogo>
      )}
      {tiendaAbierta && (
        <Dialogo titulo={titulo} subtitulo={tiendaAbierta.nombre} onClose={() => setAbierto(null)}>
          <Contenido tienda={tiendaAbierta} usuario={usuarioDe(tiendaAbierta.id)} />
        </Dialogo>
      )}
    </div>
  )
}

export default function Admin() {
  const { user, loading, esMaestra } = useAuth()
  const entrar = USA_MEMORIA && !loading && !esMaestra

  useLayoutEffect(() => {
    document.title = `Mis tiendas, ${MARCA}`
  }, [])
  useEffect(() => {
    if (entrar) entrarComo('admin')
  }, [entrar])

  if (loading || entrar) return <Cargando />
  if (!esMaestra) return <Navigate to={destinoDe(user) ?? '/ingresar'} replace />
  return <MisTiendas />
}
