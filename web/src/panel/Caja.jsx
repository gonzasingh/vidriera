import { useState } from 'react'
import { DESTINOS_EGRESO } from './constantes'
import { guardarSaldos } from '../servicios/caja'
import { aFecha, claveSemana, formatearFechaCorta, formatearHora, rangoSemana } from '../utiles/fechas'
import { formatearPrecio } from '../../../compartido/precios.js'
import { calcularCaja, origenDe, resumenItems } from '../utiles/ventas'
import { useDatos } from './datos'
import { conSigno } from './efectos'
import MovimientoEditor from './MovimientoEditor'
import { VentaEditor } from './VentaEditor'
import { Campo, Cifras, Etiqueta, Icono, NumeroEditable } from './ui'

const CUENTAS = [
  { id: 'efectivo', nombre: 'Efectivo', detalle: 'Billetes en mano' },
  { id: 'cuenta', nombre: 'Cuenta', detalle: 'Transferencias y tarjeta' },
]

const MOSTRAR = {
  todo: 'Todo',
  cobros: 'Cobros de ventas',
  egresos: 'Egresos',
  ingresos: 'Otros ingresos',
}

const SEMANAS_POR_TANDA = 6

const nombreVenta = (venta) => venta.buyer?.name || origenDe(venta)

const armarFilas = (ventas, movimientos) => [
  ...ventas
    .filter((venta) => venta.status !== 'cancelada')
    .flatMap((venta) =>
      (venta.payments ?? []).map((pago, indice) => ({
        clave: `${venta.id}-${indice}`,
        tipo: 'cobros',
        fecha: aFecha(pago.at) ?? venta.fecha,
        monto: Number(pago.amount) || 0,
        cuenta: pago.method === 'efectivo' ? 'efectivo' : 'cuenta',
        titulo: `Cobro · ${nombreVenta(venta)}`,
        detalle: resumenItems(venta),
        ventaId: venta.id,
      })),
    ),
  ...movimientos.map((movimiento) => ({
    clave: movimiento.id,
    tipo: movimiento.type === 'ingreso' ? 'ingresos' : 'egresos',
    fecha: movimiento.fecha,
    monto: movimiento.type === 'ingreso' ? Number(movimiento.amount) || 0 : -(Number(movimiento.amount) || 0),
    cuenta: movimiento.method === 'efectivo' ? 'efectivo' : 'cuenta',
    titulo:
      movimiento.type === 'ingreso' ? 'Ingreso' : `Egreso · ${DESTINOS_EGRESO[movimiento.category] ?? 'Sin destino'}`,
    detalle: movimiento.note,
    movimientoId: movimiento.id,
  })),
]

const diferenciaDe = (deberia, real) => {
  if (real === null || real === undefined) return ['apagado', 'Sin contar']
  const diferencia = real - deberia
  if (diferencia === 0) return ['ok', 'Cuadra']
  if (diferencia < 0) return ['error', `Faltan ${formatearPrecio(-diferencia)}`]
  return ['parcial', `Sobran ${formatearPrecio(diferencia)}`]
}

function Caja() {
  const { ventas, movimientos, caja } = useDatos()
  const [mostrar, setMostrar] = useState('todo')
  const [cuenta, setCuenta] = useState('')
  const [tandas, setTandas] = useState(1)
  const [movimientoAbierto, setMovimientoAbierto] = useState(null)
  const [ventaAbierta, setVentaAbierta] = useState(null)

  const { saldos, porDestino } = calcularCaja({ ventas, movimientos, inicial: caja.inicial })
  const totalEgresos = Object.values(porDestino).reduce((s, n) => s + n, 0)
  const otrosIngresos = movimientos.filter((m) => m.type === 'ingreso').reduce((s, m) => s + (Number(m.amount) || 0), 0)

  const filas = armarFilas(ventas, movimientos)
    .filter((fila) => (mostrar === 'todo' || fila.tipo === mostrar) && (!cuenta || fila.cuenta === cuenta))
    .sort((a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0))
  const semanas = [...new Set(filas.map((fila) => claveSemana(fila.fecha)))].sort((a, b) => b - a)
  const semanasVisibles = semanas.slice(0, tandas * SEMANAS_POR_TANDA)

  const movimiento =
    movimientoAbierto && movimientoAbierto !== 'nuevo' && movimientos.find((m) => m.id === movimientoAbierto)
  const venta = ventaAbierta && ventas.find((v) => v.id === ventaAbierta)

  return (
    <main className="panel__contenido">
      <header className="panel__encabezado">
        <div>
          <h1 className="panel__titulo">Caja</h1>
          <p className="panel__bajada">
            Lo que debería haber en efectivo y en la cuenta: saldo inicial, más lo cobrado en ventas, más o menos cada
            movimiento.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => setMovimientoAbierto('nuevo')}>
          <Icono nombre="mas" />
          Registrar movimiento
        </button>
      </header>

      <section className="saldos" aria-label="Saldos">
        {CUENTAS.map(({ id, nombre, detalle }) => {
          const [tono, texto] = diferenciaDe(saldos[id], caja.real[id])
          return (
            <article key={id} className="saldo">
              <header className="saldo__cabecera">
                <h2 className="saldo__nombre">{nombre}</h2>
                <p className="saldo__detalle">{detalle}</p>
              </header>
              <dl className="saldo__datos">
                <div>
                  <dt>Debería haber</dt>
                  <dd className="saldo__monto">{conSigno(saldos[id])}</dd>
                </div>
                <div>
                  <dt>Hay en realidad</dt>
                  <dd>
                    <NumeroEditable
                      valor={caja.real[id]}
                      prefijo="$"
                      etiqueta={`Lo que hay en realidad en ${nombre.toLowerCase()} (vacío: sin contar)`}
                      onGuardar={(valor) => guardarSaldos({ counted: { [id]: valor } })}
                    />
                  </dd>
                </div>
              </dl>
              <Etiqueta tono={tono}>{texto}</Etiqueta>
            </article>
          )
        })}
      </section>

      <details className="desplegable">
        <summary className="desplegable__titulo">
          Saldo inicial
          <span className="desplegable__resumen">
            {formatearPrecio(caja.inicial.efectivo)} en efectivo · {formatearPrecio(caja.inicial.cuenta)} en la cuenta
          </span>
        </summary>
        <p className="seccion__texto">
          Con cuánto arrancó la caja antes de usar el panel. Todo lo demás se suma o se resta a partir de acá.
        </p>
        <div className="campos">
          {CUENTAS.map(({ id, nombre }) => (
            <div key={id} className="campo">
              <span className="campo__etiqueta">{nombre}</span>
              <NumeroEditable
                valor={caja.inicial[id]}
                prefijo="$"
                etiqueta={`Saldo inicial en ${nombre.toLowerCase()}`}
                onGuardar={(valor) => guardarSaldos({ initial: { [id]: Number(valor) || 0 } })}
              />
            </div>
          ))}
        </div>
      </details>

      <Cifras
        items={[
          ...Object.entries(DESTINOS_EGRESO).map(([id, nombre]) => ({
            rotulo: nombre,
            valor: formatearPrecio(porDestino[id] ?? 0),
            detalle:
              totalEgresos > 0
                ? `${Math.round(((porDestino[id] ?? 0) / totalEgresos) * 100)} % de los egresos`
                : undefined,
          })),
          { rotulo: 'Otros ingresos', valor: formatearPrecio(otrosIngresos), detalle: 'Aportes que no son ventas' },
        ]}
      />

      <section className="seccion" aria-labelledby="titulo-movimientos">
        <div className="seccion__cabecera">
          <h2 className="seccion__titulo" id="titulo-movimientos">
            Movimientos
          </h2>
          <div className="filtros">
            <Campo etiqueta="Mostrar">
              <select value={mostrar} onChange={(e) => setMostrar(e.target.value)}>
                {Object.entries(MOSTRAR).map(([id, texto]) => (
                  <option key={id} value={id}>
                    {texto}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Cuenta">
              <select value={cuenta} onChange={(e) => setCuenta(e.target.value)}>
                <option value="">Las dos</option>
                {CUENTAS.map(({ id, nombre }) => (
                  <option key={id} value={id}>
                    {nombre}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
        </div>

        {filas.length === 0 ? (
          <div className="vacio">
            <p className="vacio__titulo">Todavía no hay movimientos</p>
            <p>Los cobros de las ventas aparecen solos. Los gastos y retiros se cargan con “Registrar movimiento”.</p>
          </div>
        ) : (
          <>
            {semanasVisibles.map((semana) => {
              const deLaSemana = filas.filter((fila) => claveSemana(fila.fecha) === semana)
              const neto = deLaSemana.reduce((s, fila) => s + fila.monto, 0)
              return (
                <section key={semana} className="semana" aria-label={rangoSemana(semana)}>
                  <h3 className="semana__titulo">
                    <span>{rangoSemana(semana)}</span>
                    <span className="semana__total">Neto {conSigno(neto)}</span>
                  </h3>
                  <ul className="lista">
                    {deLaSemana.map((fila) => (
                      <li key={fila.clave}>
                        <button
                          type="button"
                          className="movimiento"
                          onClick={() =>
                            fila.ventaId ? setVentaAbierta(fila.ventaId) : setMovimientoAbierto(fila.movimientoId)
                          }
                        >
                          <span className="movimiento__fecha">
                            {formatearFechaCorta(fila.fecha)}
                            <small>{formatearHora(fila.fecha)}</small>
                          </span>
                          <span className="movimiento__texto">
                            <span className="movimiento__titulo">{fila.titulo}</span>
                            {fila.detalle && <span className="movimiento__detalle">{fila.detalle}</span>}
                          </span>
                          <span className="movimiento__cuenta">
                            {fila.cuenta === 'efectivo' ? 'Efectivo' : 'Cuenta'}
                          </span>
                          <span className={`movimiento__monto${fila.monto < 0 ? ' movimiento__monto--resta' : ''}`}>
                            {fila.monto < 0 ? conSigno(fila.monto) : `+ ${formatearPrecio(fila.monto)}`}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
            {semanas.length > semanasVisibles.length && (
              <button type="button" className="btn btn--suave btn--centro" onClick={() => setTandas((n) => n + 1)}>
                Ver semanas anteriores
              </button>
            )}
          </>
        )}
      </section>

      {movimientoAbierto === 'nuevo' && (
        <MovimientoEditor movimiento={null} onClose={() => setMovimientoAbierto(null)} />
      )}
      {movimiento && <MovimientoEditor movimiento={movimiento} onClose={() => setMovimientoAbierto(null)} />}
      {venta && <VentaEditor venta={venta} onClose={() => setVentaAbierta(null)} />}
    </main>
  )
}

export default Caja
