import { useId, useState } from 'react'
import { useAuth } from '../contexto/Sesion'
import Gota from '../vidrio/Gota'
import { DESTINOS_EGRESO, MEDIOS_DE_PAGO } from './constantes'
import { actualizarMovimiento, agregarMovimiento, eliminarMovimiento } from '../servicios/caja'
import { aInputFecha, desdeInputFecha, formatearFecha } from '../utiles/fechas'
import { calcularCaja } from '../utiles/ventas'
import { useDatos } from './datos'
import { filasCaja } from './efectos'
import { Campo, Confirmar, Dialogo, Efecto, Icono, useAccion, useDialogo } from './ui'

const TIPOS = [
  ['egreso', 'Egreso (sale plata)'],
  ['ingreso', 'Ingreso (entra plata)'],
]

const VACIO = { type: 'egreso', amount: '', method: 'efectivo', category: 'reinversion', note: '' }

function FormularioMovimiento({ movimiento }) {
  const { user } = useAuth()
  const { ventas, movimientos, caja } = useDatos()
  const { cerrar } = useDialogo()
  const { ocupado, error, ejecutar } = useAccion()
  const idBase = useId()
  const [confirmando, setConfirmando] = useState(false)
  const [datos, setDatos] = useState(() =>
    movimiento
      ? {
          type: movimiento.type,
          amount: String(movimiento.amount ?? ''),
          method: movimiento.method === 'efectivo' ? 'efectivo' : 'cuenta',
          category: movimiento.type === 'egreso' ? movimiento.category : 'reinversion',
          note: movimiento.note ?? '',
        }
      : VACIO,
  )
  const [fecha, setFecha] = useState(aInputFecha(movimiento?.fecha))

  const cambiar = (campo) => (evento) => setDatos((actual) => ({ ...actual, [campo]: evento.target.value }))

  const monto = Number(datos.amount) || 0
  const otros = movimientos.filter((m) => m.id !== movimiento?.id)
  const antes = calcularCaja({ ventas, movimientos, inicial: caja.inicial }).saldos
  const despues = calcularCaja({
    ventas,
    movimientos: monto > 0 ? [...otros, { ...datos, amount: monto }] : otros,
    inicial: caja.inicial,
  }).saldos
  const sinEste = calcularCaja({ ventas, movimientos: otros, inicial: caja.inicial }).saldos

  const guardar = (evento) => {
    evento.preventDefault()
    if (monto <= 0) return
    ejecutar(async () => {
      if (movimiento) await actualizarMovimiento(movimiento.id, datos, desdeInputFecha(fecha))
      else await agregarMovimiento(datos, user.nombre)
      cerrar()
    })
  }

  const eliminar = () =>
    ejecutar(async () => {
      await eliminarMovimiento(movimiento.id)
      cerrar()
    })

  return (
    <form className="formulario" onSubmit={guardar}>
      <div className="segmentado" role="radiogroup" aria-label="Tipo de movimiento">
        <Gota hacia="input:checked + span" clave={datos.type} />
        {TIPOS.map(([tipo, texto]) => (
          <label key={tipo} className="segmentado__opcion">
            <input
              type="radio"
              name={`${idBase}-tipo`}
              value={tipo}
              checked={datos.type === tipo}
              onChange={cambiar('type')}
            />
            <span>{texto}</span>
          </label>
        ))}
      </div>

      <div className="campos">
        <Campo etiqueta="Monto">
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            required
            autoFocus={!movimiento}
            value={datos.amount}
            onChange={cambiar('amount')}
          />
        </Campo>
        <Campo etiqueta={datos.type === 'egreso' ? 'Sale de' : 'Entra en'}>
          <select value={datos.method} onChange={cambiar('method')}>
            {Object.entries(MEDIOS_DE_PAGO).map(([id, texto]) => (
              <option key={id} value={id}>
                {texto}
              </option>
            ))}
          </select>
        </Campo>
        {datos.type === 'egreso' && (
          <Campo etiqueta="Destino">
            <select value={datos.category} onChange={cambiar('category')}>
              {Object.entries(DESTINOS_EGRESO).map(([id, texto]) => (
                <option key={id} value={id}>
                  {texto}
                </option>
              ))}
            </select>
          </Campo>
        )}
        {movimiento && (
          <Campo etiqueta="Fecha">
            <input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Campo>
        )}
        <Campo
          etiqueta="Nota"
          className="campo--ancho"
          ayuda={
            datos.type === 'egreso'
              ? 'Por ejemplo: compra de esencias, envío, alquiler.'
              : 'Por ejemplo: aporte propio.'
          }
        >
          <input type="text" maxLength={140} value={datos.note} onChange={cambiar('note')} />
        </Campo>
      </div>

      {!confirmando && <Efecto titulo="Así queda la caja" filas={filasCaja(antes, despues)} />}

      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}

      {confirmando ? (
        <Confirmar textoSi="Sí, eliminar" onSi={eliminar} onNo={() => setConfirmando(false)} ocupado={ocupado}>
          <p>
            <b>¿Eliminar este movimiento?</b> No se puede deshacer.
          </p>
          <Efecto titulo="Así queda la caja" filas={filasCaja(antes, sinEste)} />
        </Confirmar>
      ) : (
        <div className="acciones acciones--pie">
          {movimiento && (
            <button
              type="button"
              className="btn btn--peligro-suave"
              onClick={() => setConfirmando(true)}
              disabled={ocupado}
            >
              <Icono nombre="papelera" />
              Eliminar
            </button>
          )}
          <span className="acciones__relleno" />
          <button type="button" className="btn btn--suave" onClick={cerrar} disabled={ocupado}>
            Cancelar
          </button>
          <button className="btn" disabled={ocupado || monto <= 0}>
            {ocupado ? 'Guardando…' : movimiento ? 'Guardar cambios' : 'Registrar'}
          </button>
        </div>
      )}
    </form>
  )
}

function MovimientoEditor({ movimiento, onClose }) {
  return (
    <Dialogo
      titulo={movimiento ? 'Corregir movimiento' : 'Registrar movimiento'}
      subtitulo={
        movimiento
          ? `Cargado el ${formatearFecha(movimiento.fecha)}${movimiento.by ? ` por ${movimiento.by}` : ''}`
          : 'Gastos, compras de mercadería, retiros o plata que entra y no es una venta.'
      }
      onClose={onClose}
    >
      <FormularioMovimiento movimiento={movimiento} />
    </Dialogo>
  )
}

export default MovimientoEditor
