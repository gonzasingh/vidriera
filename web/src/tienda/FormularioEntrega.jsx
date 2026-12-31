import { useId, useState } from 'react'

const VACIO = { name: '', phone: '', address: '', city: '', notes: '' }

export function CampoTienda({ etiqueta, error, ayuda, como: Control = 'input', ...props }) {
  const id = useId()
  return (
    <div className="campo-tienda" data-error={Boolean(error) || undefined}>
      <label htmlFor={id}>{etiqueta}</label>
      <Control
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error || ayuda ? `${id}-nota` : undefined}
        {...props}
      />
      {(error || ayuda) && (
        <p id={`${id}-nota`} role={error ? 'alert' : undefined}>
          {error || ayuda}
        </p>
      )}
    </div>
  )
}

export default function FormularioEntrega({
  iniciales,
  retiro,
  sinDireccion = null,
  textoBoton,
  textoOcupado,
  ocupado,
  error,
  onEnviar,
  children,
}) {
  const [datos, setDatos] = useState({ ...VACIO, ...iniciales })
  const [eligeRetiro, setRetira] = useState(false)
  const retira = Boolean(sinDireccion) || (Boolean(retiro) && eligeRetiro)
  const [errores, setErrores] = useState({})
  const grupo = useId()

  const cambiar = (campo) => (e) => {
    setDatos((d) => ({ ...d, [campo]: e.target.value }))
    setErrores((x) => ({ ...x, [campo]: undefined }))
  }

  const enviar = (e) => {
    e.preventDefault()
    const limpio = Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, v.trim()]))
    const faltan = {}
    if (limpio.name.length < 3) faltan.name = 'Escribí tu nombre y apellido.'
    if (limpio.phone.replace(/\D/g, '').length < 8) faltan.phone = 'Escribí un teléfono con código de área.'
    if (!retira && limpio.address.length < 4) faltan.address = 'Escribí la calle y el número.'
    if (!retira && limpio.city.length < 2) faltan.city = 'Escribí la ciudad.'
    setErrores(faltan)
    if (Object.keys(faltan).length > 0) return
    onEnviar(retira ? { ...limpio, address: sinDireccion ?? 'Retira por el local', city: '' } : limpio)
  }

  return (
    <form className="formulario-tienda" onSubmit={enviar} noValidate>
      <CampoTienda
        etiqueta="Nombre y apellido"
        autoComplete="name"
        maxLength={120}
        value={datos.name}
        onChange={cambiar('name')}
        error={errores.name}
      />
      <CampoTienda
        etiqueta="Teléfono"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={40}
        value={datos.phone}
        onChange={cambiar('phone')}
        error={errores.phone}
      />
      {retiro && (
        <fieldset className="opcion">
          <legend>Entrega</legend>
          <div className="opcion__valores">
            <label>
              <input type="radio" name={grupo} checked={!retira} onChange={() => setRetira(false)} />
              <span>Envío</span>
            </label>
            <label>
              <input type="radio" name={grupo} checked={retira} onChange={() => setRetira(true)} />
              <span>Retiro por el local</span>
            </label>
          </div>
          {retira && <p className="nota">{retiro}</p>}
        </fieldset>
      )}
      {!retira && (
        <>
          <CampoTienda
            etiqueta="Dirección"
            autoComplete="street-address"
            maxLength={200}
            value={datos.address}
            onChange={cambiar('address')}
            error={errores.address}
          />
          <CampoTienda
            etiqueta="Ciudad y provincia"
            autoComplete="address-level2"
            maxLength={100}
            value={datos.city}
            onChange={cambiar('city')}
            error={errores.city}
          />
        </>
      )}
      <CampoTienda
        etiqueta="Aclaraciones (opcional)"
        como="textarea"
        rows={3}
        maxLength={500}
        value={datos.notes}
        onChange={cambiar('notes')}
      />
      {children}
      {error && (
        <p className="nota nota--error" role="alert">
          {error}
        </p>
      )}
      <button className="boton boton--grande" disabled={ocupado}>
        {ocupado ? textoOcupado : textoBoton}
      </button>
    </form>
  )
}
