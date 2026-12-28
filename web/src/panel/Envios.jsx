import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTienda } from '../contexto/Tienda'
import { conectarTransportista, desconectarTransportista, guardarEnvios } from '../servicios/tienda'
import { PAQUETE_BASE, TRANSPORTISTAS, formaDeConectar } from '../../../compartido/envios.js'
import Gota from '../vidrio/Gota'
import { Campo, Etiqueta, useAccion } from './ui'

const aFormulario = (envio = {}) => ({
  cp: envio.cp ?? '',
  ciudad: envio.ciudad ?? '',
  paquete: Object.fromEntries(
    Object.entries({ ...PAQUETE_BASE, ...envio.paquete }).map(([clave, valor]) => [clave, String(valor)]),
  ),
  retiro: Boolean(envio.retiro),
  uber: {
    activo: Boolean(envio.uber?.activo),
    cps: (envio.uber?.cps ?? []).join(', '),
    lat: envio.uber?.lat ?? null,
    lng: envio.uber?.lng ?? null,
  },
})

function useOptimista(actual) {
  const [pendiente, setPendiente] = useState(null)
  const valor = pendiente && pendiente.desde === actual ? pendiente.valor : actual
  const cambiar = async (nuevo, guardar) => {
    setPendiente({ valor: nuevo, desde: actual })
    if (!(await guardar())) setPendiente(null)
  }
  return [valor, cambiar]
}

const aGuardar = (guardado = {}, cambios = {}) => ({
  activo: Boolean(guardado.activo),
  ...aFormulario(guardado),
  transportistas: guardado.transportistas ?? {},
  ...cambios,
})

function Transportista({ id }) {
  const { tienda } = useTienda()
  const definicion = TRANSPORTISTAS[id]
  const estado = tienda.envio?.transportistas?.[id] ?? {}
  const [abierto, setAbierto] = useState(false)
  const [datos, setDatos] = useState({})
  const [formaId, setFormaId] = useState(definicion.formas?.[0].id)
  const forma = formaDeConectar(id, formaId)
  const { ocupado, error, ejecutar, setError } = useAccion()
  const [ofrece, cambiarOfrece] = useOptimista(Boolean(estado.activo))
  const sinOrigen = !tienda.envio?.cp

  const cambiar = (clave) => (e) => setDatos((d) => ({ ...d, [clave]: e.target.value }))

  const conectar = async (e) => {
    e.preventDefault()
    const falta = forma.campos.find((c) => !c.opcional && !String(datos[c.clave] ?? '').trim())
    if (falta) return setError(`Falta completar: ${falta.etiqueta}`)
    const ok = await ejecutar(() =>
      conectarTransportista({ tiendaId: tienda.id, transportista: id, forma: formaId, datos }),
    )
    if (ok) {
      setDatos({})
      setAbierto(false)
    }
  }

  const ofrecer = (activo) =>
    cambiarOfrece(activo, () =>
      ejecutar(() =>
        guardarEnvios({
          tiendaId: tienda.id,
          envio: aGuardar(tienda.envio, {
            transportistas: { ...tienda.envio.transportistas, [id]: { ...estado, activo } },
          }),
        }),
      ),
    )

  return (
    <li className="transportista" data-conectado={estado.conectado || undefined}>
      <div className="transportista__cabeza">
        <b>{definicion.nombre}</b>
        <Etiqueta tono={estado.conectado ? (estado.activo ? 'ok' : 'apagado') : 'apagado'}>
          {estado.conectado ? (estado.activo ? 'En el carrito' : 'Conectado, sin ofrecer') : 'Sin conectar'}
        </Etiqueta>
      </div>
      {estado.conectado && (
        <label className="casilla">
          <input type="checkbox" checked={ofrece} disabled={ocupado} onChange={(e) => ofrecer(e.target.checked)} />
          <span>Mostrar sus precios en el carrito</span>
        </label>
      )}
      {abierto ? (
        <form className="transportista__datos" onSubmit={conectar}>
          {definicion.formas && (
            <div className="segmentado" role="radiogroup" aria-label={`Cómo conectás ${definicion.nombre}`}>
              <Gota hacia="input:checked + span" clave={formaId} />
              {definicion.formas.map((f) => (
                <label key={f.id} className="segmentado__opcion">
                  <input
                    type="radio"
                    name={`forma-${id}`}
                    checked={formaId === f.id}
                    onChange={() => {
                      setFormaId(f.id)
                      setError('')
                    }}
                  />
                  <span>{f.nombre}</span>
                </label>
              ))}
            </div>
          )}
          <p className="grupo__nota">
            {forma.ayuda} {forma.campos.length > 1 ? 'Se guardan cifrados' : 'Se guarda cifrado'} y no se{' '}
            {forma.campos.length > 1 ? 'vuelven' : 'vuelve'} a mostrar.{' '}
            {forma.enlace && (
              <a href={forma.enlace.url} target="_blank" rel="noopener noreferrer">
                {forma.enlace.texto}
              </a>
            )}
          </p>
          <div className="campos">
            {forma.campos.map((campo) => (
              <Campo
                key={campo.clave}
                etiqueta={campo.opcional ? `${campo.etiqueta} (opcional)` : campo.etiqueta}
                className={campo.ancho ? 'campo--ancho' : undefined}
                ayuda={campo.soloAlConectar ? 'Solo para validar la cuenta. No se guarda.' : undefined}
              >
                <input
                  type={campo.secreto ? 'password' : 'text'}
                  autoComplete="off"
                  maxLength={400}
                  value={datos[campo.clave] ?? ''}
                  onChange={cambiar(campo.clave)}
                />
              </Campo>
            ))}
          </div>
          {error && (
            <p className="aviso aviso--error" role="alert">
              {error}
            </p>
          )}
          <div className="acciones">
            <button className="btn btn--chico" disabled={ocupado}>
              {ocupado ? 'Comprobando…' : 'Conectar'}
            </button>
            <button
              type="button"
              className="btn btn--suave btn--chico"
              onClick={() => {
                setAbierto(false)
                setError('')
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <>
          {sinOrigen && !estado.conectado && (
            <p className="grupo__nota">Primero guardá el código postal desde donde despachás.</p>
          )}
          <div className="acciones">
            <button
              type="button"
              className="btn btn--suave btn--chico"
              disabled={sinOrigen}
              onClick={() => setAbierto(true)}
            >
              {estado.conectado ? 'Cambiar datos' : 'Conectar mi cuenta'}
            </button>
            {estado.conectado && (
              <button
                type="button"
                className="btn btn--peligro-suave btn--chico"
                disabled={ocupado}
                onClick={() =>
                  window.confirm(`¿Desconectar ${definicion.nombre}? Se borran los datos de la cuenta.`) &&
                  ejecutar(() => desconectarTransportista({ tiendaId: tienda.id, transportista: id }))
                }
              >
                Desconectar
              </button>
            )}
          </div>
          {error && (
            <p className="aviso aviso--error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </li>
  )
}

export default function Envios() {
  const { tienda, a } = useTienda()
  const guardado = tienda.envio ?? {}
  const [datos, setDatos] = useState(() => aFormulario(guardado))
  const [guardadoOk, setGuardadoOk] = useState(false)
  const [ubicando, setUbicando] = useState(false)
  const llave = useAccion()
  const formulario = useAccion()
  const [encendido, cambiarEncendido] = useOptimista(Boolean(guardado.activo))

  const poner = (cambios) => {
    setGuardadoOk(false)
    setDatos((d) => ({ ...d, ...cambios }))
  }
  const enPaquete = (clave) => (e) => poner({ paquete: { ...datos.paquete, [clave]: e.target.value } })
  const enUber = (cambios) => poner({ uber: { ...datos.uber, ...cambios } })

  const encender = () =>
    cambiarEncendido(!encendido, () =>
      llave.ejecutar(() => guardarEnvios({ tiendaId: tienda.id, envio: aGuardar(guardado, { activo: !encendido }) })),
    )

  const guardar = async (e) => {
    e.preventDefault()
    const ok = await formulario.ejecutar(() => guardarEnvios({ tiendaId: tienda.id, envio: aGuardar(guardado, datos) }))
    setGuardadoOk(ok)
  }

  const ubicar = () => {
    if (!navigator.geolocation) return formulario.setError('Este navegador no da la ubicación.')
    setUbicando(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setUbicando(false)
        enUber({ lat: Math.round(coords.latitude * 1e6) / 1e6, lng: Math.round(coords.longitude * 1e6) / 1e6 })
      },
      () => {
        setUbicando(false)
        formulario.setError('No pudimos leer la ubicación. Revisá el permiso del navegador.')
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const conectados = Object.values(guardado.transportistas ?? {}).filter((t) => t.activo).length
  const resumen = !guardado.activo
    ? 'Está apagado: el carrito dice que el envío se coordina por WhatsApp.'
    : conectados > 0
      ? `Desde el CP ${guardado.cp}. Muestra ${conectados === 1 ? '1 transportista' : `${conectados} transportistas`}${guardado.retiro ? ', retiro' : ''}${guardado.uber?.activo ? ' y Uber Moto' : ''}.`
      : 'Todavía no conectaste ningún transportista. Lo que no se pueda calcular queda a coordinar por WhatsApp.'

  return (
    <main className="panel__contenido panel__contenido--angosto">
      <header>
        <h1 className="panel__titulo">Envíos</h1>
        <p className="panel__bajada">
          El comprador escribe su código postal en el carrito y ve cuánto le sale el envío antes de pedir.
        </p>
      </header>

      <div className="encendido" data-activo={guardado.activo || undefined}>
        <div>
          <b>{guardado.activo ? 'El carrito calcula el envío' : 'Cálculo de envío apagado'}</b>
          <p>{resumen}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={encendido}
          aria-label="Calcular el envío en el carrito"
          className="llave"
          disabled={llave.ocupado || (!guardado.activo && !guardado.cp)}
          onClick={encender}
        >
          <i />
        </button>
      </div>
      {!guardado.cp && <p className="grupo__nota">Guardá el código postal de abajo para poder encenderlo.</p>}
      {llave.error && (
        <p className="aviso aviso--error" role="alert">
          {llave.error}
        </p>
      )}

      <form className="formulario" onSubmit={guardar}>
        <fieldset className="grupo">
          <legend className="grupo__titulo">Desde dónde despachás</legend>
          <div className="campos">
            <Campo etiqueta="Código postal" ayuda="4 números, por ejemplo 4700.">
              <input
                required
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={8}
                value={datos.cp}
                onChange={(e) => poner({ cp: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Ciudad">
              <input maxLength={80} value={datos.ciudad} onChange={(e) => poner({ ciudad: e.target.value })} />
            </Campo>
          </div>
        </fieldset>

        <fieldset className="grupo">
          <legend className="grupo__titulo">Paquete de una unidad</legend>
          <p className="grupo__nota">
            Lo que pesa y ocupa un producto ya embalado. Si llevan más de uno, el carrito lo multiplica.
          </p>
          <div className="campos campos--medidas">
            {[
              ['gramos', 'Peso (g)'],
              ['largo', 'Largo (cm)'],
              ['ancho', 'Ancho (cm)'],
              ['alto', 'Alto (cm)'],
            ].map(([clave, etiqueta]) => (
              <Campo key={clave} etiqueta={etiqueta}>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={clave === 'gramos' ? 30000 : 150}
                  value={datos.paquete[clave]}
                  onChange={enPaquete(clave)}
                />
              </Campo>
            ))}
          </div>
        </fieldset>

        <fieldset className="grupo">
          <legend className="grupo__titulo">En tu ciudad</legend>
          {!tienda.direccion && (
            <p className="aviso">
              Para ofrecer retiro o Uber Moto, cargá la dirección del local en{' '}
              <Link to={a('/panel/tienda')}>Mi tienda</Link>.
            </p>
          )}
          <label className="casilla">
            <input
              type="checkbox"
              checked={datos.retiro}
              disabled={!tienda.direccion}
              onChange={(e) => poner({ retiro: e.target.checked })}
            />
            <span>Retiro por el local, sin cargo</span>
          </label>
          <label className="casilla">
            <input
              type="checkbox"
              checked={datos.uber.activo}
              disabled={!tienda.direccion}
              onChange={(e) => enUber({ activo: e.target.checked })}
            />
            <span>Uber Moto para compradores de tu ciudad</span>
          </label>
          {datos.uber.activo && (
            <>
              <p className="grupo__nota">
                El comprador lo pide desde su celular con la app de Uber cuando le avisás que el paquete está listo, y
                lo paga ahí. El pedido te llega por WhatsApp con esa opción elegida.
              </p>
              <div className="campos">
                <Campo
                  etiqueta="Códigos postales donde ofrecerlo"
                  className="campo--ancho"
                  ayuda="Separados por coma. Si lo dejás vacío, solo el de tu local."
                >
                  <input
                    inputMode="numeric"
                    maxLength={200}
                    placeholder={datos.cp || '4700'}
                    value={datos.uber.cps}
                    onChange={(e) => enUber({ cps: e.target.value })}
                  />
                </Campo>
              </div>
              <div className="ubicacion">
                <div>
                  <b>Punto de retiro para Uber</b>
                  {datos.uber.lat !== null ? (
                    <p>
                      Uber pasa a buscar por el punto que marcaste.{' '}
                      <a
                        href={`https://www.google.com/maps?q=${datos.uber.lat},${datos.uber.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Ver en el mapa
                      </a>
                    </p>
                  ) : (
                    <p>
                      Uber usa la dirección del local: {tienda.direccion}. Para que sea exacto, marcá la ubicación
                      estando en el local.
                    </p>
                  )}
                </div>
                <div className="acciones">
                  <button type="button" className="btn btn--suave btn--chico" disabled={ubicando} onClick={ubicar}>
                    {ubicando ? 'Buscando…' : 'Usar mi ubicación actual'}
                  </button>
                  {datos.uber.lat !== null && (
                    <button
                      type="button"
                      className="btn btn--suave btn--chico"
                      onClick={() => enUber({ lat: null, lng: null })}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </fieldset>

        {formulario.error && (
          <p className="aviso aviso--error" role="alert">
            {formulario.error}
          </p>
        )}
        <div className="acciones acciones--pie">
          <button className="btn" disabled={formulario.ocupado}>
            {formulario.ocupado ? 'Guardando…' : 'Guardar'}
          </button>
          {guardadoOk && <span role="status">Guardado.</span>}
        </div>
      </form>

      <section className="grupo transportistas-grupo" aria-labelledby="titulo-transportistas">
        <h2 id="titulo-transportistas" className="grupo__titulo">
          Transportistas
        </h2>
        <p className="grupo__nota">
          Conectá tu cuenta de cada empresa para que el carrito muestre tus tarifas a domicilio y a sucursal, a todo el
          país. Con Andreani alcanza una cuenta gratuita. Si no conectás ninguna, dejá el retiro y Uber Moto: lo demás
          queda a coordinar por WhatsApp.
        </p>
        <ul className="transportistas">
          {Object.keys(TRANSPORTISTAS).map((id) => (
            <Transportista key={id} id={id} />
          ))}
        </ul>
      </section>
    </main>
  )
}
