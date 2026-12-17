import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCategorias, useTienda } from '../contexto/Tienda'
import { MAX_CATEGORIAS } from './constantes'
import { crearIdCategoria, eliminarCategoria, guardarCategorias } from '../servicios/categorias'
import { useDatos } from './datos'
import { Campo, Confirmar, Icono, useAccion } from './ui'

const mismoNombre = (a, b) => a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es')

const productosTexto = (n) => (n === 1 ? '1 producto' : `${n} productos`)

function NombreCategoria({ categoria, repetido, onGuardar }) {
  const [texto, setTexto] = useState(categoria.nombre)
  const [anterior, setAnterior] = useState(categoria.nombre)
  const [estado, setEstado] = useState('')

  if (categoria.nombre !== anterior) {
    setAnterior(categoria.nombre)
    setTexto(categoria.nombre)
  }

  const guardar = async () => {
    const nombre = texto.trim()
    if (nombre === categoria.nombre) return
    if (!nombre || repetido(nombre)) {
      setTexto(categoria.nombre)
      setEstado(nombre ? 'repetido' : '')
      return
    }
    setEstado('guardando')
    try {
      await onGuardar(nombre)
      setEstado('guardado')
      setTimeout(() => setEstado(''), 1600)
    } catch (e) {
      console.error(e)
      setEstado('error')
      setTexto(categoria.nombre)
    }
  }

  return (
    <span className={`nombre-editable numero-editable--${estado === 'guardado' ? 'guardado' : 'quieto'}`}>
      <input
        type="text"
        maxLength={24}
        value={texto}
        aria-label={`Nombre de la categoría ${categoria.nombre}`}
        onChange={(evento) => {
          setTexto(evento.target.value)
          setEstado('')
        }}
        onBlur={guardar}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter') evento.currentTarget.blur()
          if (evento.key === 'Escape') {
            setTexto(categoria.nombre)
            evento.currentTarget.blur()
          }
        }}
      />
      <span className="numero-editable__estado" role="status">
        {estado === 'guardado' && <Icono nombre="check" />}
        <span className="sr-only">{estado === 'guardado' ? 'Guardado' : ''}</span>
      </span>
      {estado === 'repetido' && <span className="nombre-editable__aviso">Ya hay una categoría con ese nombre.</span>}
      {estado === 'error' && <span className="nombre-editable__aviso">No se pudo guardar.</span>}
    </span>
  )
}

function Categorias() {
  const { categorias } = useCategorias()
  const { a } = useTienda()
  const { productos } = useDatos()
  const accion = useAccion()
  const [nueva, setNueva] = useState('')
  const [borrando, setBorrando] = useState(null)
  const [destino, setDestino] = useState('')

  const cantidad = (id) => productos.filter((p) => p.category === id).length
  const huerfanos = productos.filter((p) => !categorias.some((c) => c.id === p.category))
  const lleno = categorias.length >= MAX_CATEGORIAS
  const repetido = (nombre, id) => categorias.some((c) => c.id !== id && mismoNombre(c.nombre, nombre))
  const nuevaRepetida = nueva.trim() !== '' && repetido(nueva)

  const mover = (indice, salto) => {
    const lista = [...categorias]
    const [categoria] = lista.splice(indice, 1)
    lista.splice(indice + salto, 0, categoria)
    accion.ejecutar(() => guardarCategorias(lista))
  }

  const renombrar = (id, nombre) => guardarCategorias(categorias.map((c) => (c.id === id ? { ...c, nombre } : c)))

  const agregar = async (evento) => {
    evento.preventDefault()
    const nombre = nueva.trim()
    if (!nombre || nuevaRepetida || lleno) return
    const ok = await accion.ejecutar(() =>
      guardarCategorias([...categorias, { id: crearIdCategoria(nombre, categorias), nombre }]),
    )
    if (ok) setNueva('')
  }

  const pedirBorrar = (id) => {
    setBorrando(id)
    setDestino(categorias.find((c) => c.id !== id)?.id ?? '')
  }

  const borrar = async () => {
    const tiene = cantidad(borrando) > 0
    const ok = await accion.ejecutar(() => eliminarCategoria(categorias, borrando, tiene ? destino : null))
    if (ok) setBorrando(null)
  }

  return (
    <main className="panel__contenido">
      <header className="panel__encabezado">
        <div>
          <h1 className="panel__titulo">Categorías</h1>
          <p className="panel__bajada">
            Las del menú de la tienda, en este orden. Cambiar un nombre no cambia la dirección de su página, así que los
            enlaces que ya compartiste siguen andando.
          </p>
        </div>
      </header>

      <div className="menu-vista">
        <span className="menu-vista__rotulo">Así se ve el menú</span>
        <ul className="menu-vista__lista">
          {categorias.map((c) => (
            <li key={c.id} className="menu-vista__item">
              {c.nombre}
            </li>
          ))}
        </ul>
      </div>

      {huerfanos.length > 0 && (
        <p className="aviso aviso--error">
          {productosTexto(huerfanos.length)} tienen una categoría que ya no existe y no aparecen en el menú:{' '}
          {huerfanos.map((p) => p.name).join(', ')}. Asignales una desde Stock.
        </p>
      )}

      {accion.error && (
        <p className="aviso aviso--error" role="alert">
          {accion.error}
        </p>
      )}

      <section className="seccion" aria-labelledby="titulo-categorias">
        <div className="seccion__cabecera">
          <h2 className="seccion__titulo" id="titulo-categorias">
            {categorias.length} de {MAX_CATEGORIAS} categorías
          </h2>
        </div>

        <ol className="lista">
          {categorias.map((categoria, indice) => {
            const n = cantidad(categoria.id)
            const otras = categorias.filter((c) => c.id !== categoria.id)
            return (
              <li key={categoria.id} className="categoria-fila">
                <div className="categoria-fila__principal">
                  <span className="banner-fila__posicion" aria-hidden="true">
                    {indice + 1}
                  </span>
                  <NombreCategoria
                    categoria={categoria}
                    repetido={(nombre) => repetido(nombre, categoria.id)}
                    onGuardar={(nombre) => renombrar(categoria.id, nombre)}
                  />
                  <Link className="categoria-fila__enlace" to={a(`/categoria/${categoria.id}`)}>
                    {productosTexto(n)}
                    <Icono nombre="externo" />
                  </Link>
                  <div className="banner-fila__acciones">
                    <button
                      type="button"
                      className="icono-boton"
                      onClick={() => mover(indice, -1)}
                      disabled={indice === 0 || accion.ocupado}
                      aria-label={`Subir ${categoria.nombre}`}
                    >
                      <Icono nombre="arriba" />
                    </button>
                    <button
                      type="button"
                      className="icono-boton"
                      onClick={() => mover(indice, 1)}
                      disabled={indice === categorias.length - 1 || accion.ocupado}
                      aria-label={`Bajar ${categoria.nombre}`}
                    >
                      <Icono nombre="abajo" />
                    </button>
                    <button
                      type="button"
                      className="icono-boton icono-boton--peligro"
                      onClick={() => pedirBorrar(categoria.id)}
                      disabled={categorias.length === 1 || accion.ocupado}
                      aria-label={`Eliminar ${categoria.nombre}`}
                    >
                      <Icono nombre="papelera" />
                    </button>
                  </div>
                </div>

                {borrando === categoria.id && (
                  <Confirmar
                    textoSi="Sí, eliminar"
                    onSi={borrar}
                    onNo={() => setBorrando(null)}
                    ocupado={accion.ocupado}
                  >
                    <p>
                      <b>¿Eliminar {categoria.nombre}?</b> Sale del menú de la tienda.
                    </p>
                    {n > 0 && (
                      <Campo etiqueta={`Sus ${productosTexto(n)} pasan a`}>
                        <select value={destino} onChange={(e) => setDestino(e.target.value)}>
                          {otras.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nombre}
                            </option>
                          ))}
                        </select>
                      </Campo>
                    )}
                  </Confirmar>
                )}
              </li>
            )
          })}
        </ol>

        <form className="fila-agregar" onSubmit={agregar}>
          <Campo
            etiqueta="Nueva categoría"
            ayuda={
              lleno
                ? `Ya hay ${MAX_CATEGORIAS}, el máximo para que el menú entre en una línea.`
                : nuevaRepetida
                  ? 'Ya hay una categoría con ese nombre.'
                  : 'Aparece al final del menú. Después podés moverla.'
            }
          >
            <input
              type="text"
              maxLength={24}
              placeholder="Por ejemplo: Regalos"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              disabled={lleno}
              aria-invalid={nuevaRepetida}
            />
          </Campo>
          <button className="btn" disabled={lleno || accion.ocupado || !nueva.trim() || nuevaRepetida}>
            <Icono nombre="mas" />
            Agregar
          </button>
        </form>
      </section>
    </main>
  )
}

export default Categorias
