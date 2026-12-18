import { useState } from 'react'
import { useTienda } from '../contexto/Tienda'
import { linkPublico } from '../modo'
import { guardarTienda } from '../servicios/tienda'
import { esNumeroWhatsapp, limpiarNumero, mostrarNumero } from '../utiles/whatsapp'
import { planDe } from '../../../compartido/planes.js'
import { Campo, useAccion } from './ui'

const CAMPOS = ['nombre', 'descripcion', 'direccion', 'horarios', 'envios', 'pagos', 'instagram']

const aFormulario = (tienda) => ({
  ...Object.fromEntries(CAMPOS.map((c) => [c, tienda[c] ?? ''])),
  numero: tienda.whatsapp.numero ? mostrarNumero(tienda.whatsapp.numero) : '',
  cuenta: tienda.compra.cuenta,
  pack: String(tienda.compra.pack),
})

const limpiarInstagram = (texto) =>
  texto
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[/?].*$/, '')

export default function MiTienda() {
  const { tienda } = useTienda()
  const { ocupado, error, ejecutar, setError } = useAccion()
  const [datos, setDatos] = useState(() => aFormulario(tienda))
  const [guardado, setGuardado] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const link = linkPublico(tienda.id)
  const plan = planDe(tienda)

  const cambiar = (campo) => (e) => {
    setGuardado(false)
    setDatos((d) => ({ ...d, [campo]: e.target.value }))
  }

  const guardar = async (e) => {
    e.preventDefault()
    const numero = datos.numero.trim() ? limpiarNumero(datos.numero) : ''
    if (numero && !esNumeroWhatsapp(numero))
      return setError('Revisá el WhatsApp: va con código de área, por ejemplo 383 455 1234.')
    const pack = Math.round(Number(datos.pack))
    if (!(pack >= 2 && pack <= 1000)) return setError('El precio por mayor arranca entre 2 y 1000 unidades.')
    const ok = await ejecutar(() =>
      guardarTienda({
        ...Object.fromEntries(CAMPOS.map((c) => [c, datos[c].trim()])),
        instagram: limpiarInstagram(datos.instagram),
        'whatsapp.numero': numero,
        compra: { cuenta: datos.cuenta, pack },
      }),
    )
    setGuardado(ok)
  }

  const copiar = () =>
    navigator.clipboard.writeText(link).then(
      () => setCopiado(true),
      () => setCopiado(false),
    )

  return (
    <main className="panel__contenido panel__contenido--angosto">
      <header>
        <h1 className="panel__titulo">Mi tienda</h1>
        <p className="panel__bajada">Lo que se ve en el pie de la tienda y lo que usa el agente para responder.</p>
      </header>

      <div className="link-tienda">
        <div>
          <b>{link.replace(/^https?:\/\//, '')}</b>
          <span>Plan {plan.nombre}</span>
        </div>
        <button type="button" className="btn btn--suave btn--chico" onClick={copiar}>
          {copiado ? 'Copiado' : 'Copiar link'}
        </button>
      </div>

      <form className="formulario" onSubmit={guardar}>
        <fieldset className="grupo">
          <legend className="grupo__titulo">Datos</legend>
          <div className="campos">
            <Campo etiqueta="Nombre" className="campo--ancho">
              <input required maxLength={80} value={datos.nombre} onChange={cambiar('nombre')} />
            </Campo>
            <Campo etiqueta="Descripción" className="campo--ancho" ayuda="Una o dos oraciones.">
              <textarea rows={2} maxLength={400} value={datos.descripcion} onChange={cambiar('descripcion')} />
            </Campo>
            <Campo etiqueta="WhatsApp que recibe los pedidos" ayuda="Con código de área, sin 0 ni 15.">
              <input type="tel" inputMode="tel" value={datos.numero} onChange={cambiar('numero')} />
            </Campo>
            <Campo etiqueta="Instagram">
              <input
                maxLength={80}
                autoCapitalize="none"
                placeholder="@tutienda"
                value={datos.instagram}
                onChange={cambiar('instagram')}
              />
            </Campo>
            <Campo etiqueta="Dirección" ayuda="Si la cargás, se puede elegir retiro por el local.">
              <input maxLength={160} value={datos.direccion} onChange={cambiar('direccion')} />
            </Campo>
            <Campo etiqueta="Horarios">
              <input maxLength={200} value={datos.horarios} onChange={cambiar('horarios')} />
            </Campo>
            <Campo etiqueta="Envíos" className="campo--ancho">
              <textarea
                rows={2}
                maxLength={600}
                placeholder="Por dónde mandás, cuánto tarda y cuánto sale"
                value={datos.envios}
                onChange={cambiar('envios')}
              />
            </Campo>
            <Campo
              etiqueta="Formas de pago"
              className="campo--ancho"
              ayuda="Si cobrás por transferencia, poné el alias o el CBU: el agente los pasa tal cual y nunca inventa otros."
            >
              <textarea
                rows={2}
                maxLength={600}
                placeholder="Transferencia al alias mitienda.mp, efectivo, tarjeta"
                value={datos.pagos}
                onChange={cambiar('pagos')}
              />
            </Campo>
          </div>
        </fieldset>

        <fieldset className="grupo">
          <legend className="grupo__titulo">Compra</legend>
          <div className="campos">
            <Campo etiqueta="Para comprar">
              <select value={datos.cuenta} onChange={cambiar('cuenta')}>
                <option value="opcional">Se puede sin crear cuenta</option>
                <option value="obligatoria">Hay que iniciar sesión</option>
              </select>
            </Campo>
            <Campo etiqueta="Precio por mayor desde" ayuda="Unidades iguales del mismo producto.">
              <input
                type="number"
                inputMode="numeric"
                min="2"
                max="1000"
                value={datos.pack}
                onChange={cambiar('pack')}
              />
            </Campo>
          </div>
        </fieldset>

        {error && (
          <p className="aviso aviso--error" role="alert">
            {error}
          </p>
        )}
        <div className="acciones acciones--pie">
          <button className="btn" disabled={ocupado}>
            {ocupado ? 'Guardando…' : 'Guardar'}
          </button>
          {guardado && <span role="status">Guardado.</span>}
        </div>
      </form>
    </main>
  )
}
