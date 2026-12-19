import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AdminLoginForm } from './components/AdminLoginForm.tsx'
import { AdminProductRow } from './components/AdminProductRow.tsx'
import {
  LogOutIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  StoreIcon,
  XIcon,
} from './components/Icons.tsx'
import {
  getCategoriaNombre,
  mapProductoRow,
  normalizeText,
} from './lib/format.ts'
import { supabase, type Categoria, type Producto } from './lib/supabase.ts'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [loadingData, setLoadingData] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  // Filters
  const [busqueda, setBusqueda] = useState('')
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>('todas')

  // Add product form (precio inicial opcional / null)
  const [nuevoNombre, setNuevoNombre] = useState('')
  const [nuevaCategoriaId, setNuevaCategoriaId] = useState('')
  const [nuevoPrecio, setNuevoPrecio] = useState('')
  const [agregando, setAgregando] = useState(false)

  useEffect(() => {
    let mounted = true

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      if (data.session) setLoadingData(true)
      setCheckingSession(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      setCheckingSession(false)
      if (nextSession) {
        setLoadingData(true)
      } else {
        setProductos([])
        setCategorias([])
        setLoadingData(false)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    if (type === 'success') {
      window.setTimeout(() => {
        setFeedback((curr) => (curr?.text === text ? null : curr))
      }, 3000)
    }
  }, [])

  const fetchAdminData = useCallback(async () => {
    const [catRes, prodRes] = await Promise.all([
      supabase
        .from('categorias')
        .select('id, nombre, orden')
        .order('orden', { ascending: true }),
      supabase
        .from('productos')
        .select('id, nombre, categoria_id, precio, activo, actualizado_en, categorias(nombre)')
        .order('nombre', { ascending: true }),
    ])

    if (catRes.error) throw catRes.error
    if (prodRes.error) throw prodRes.error

    return {
      categorias: (catRes.data ?? []) as Categoria[],
      productos: (prodRes.data ?? []).map(mapProductoRow),
    }
  }, [])

  const applyAdminData = useCallback((cats: Categoria[], prods: Producto[]) => {
    setCategorias(cats)
    setProductos(prods)
    setNuevaCategoriaId((prev) =>
      prev && cats.some((c) => String(c.id) === prev)
        ? prev
        : cats[0]
          ? String(cats[0].id)
          : '',
    )
  }, [])

  const cargarDatos = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoadingData(true)
      }
      setFeedback(null)

      try {
        const result = await fetchAdminData()
        applyAdminData(result.categorias, result.productos)
      } catch (err) {
        showNotice(
          'error',
          err instanceof Error ? err.message : 'No se pudieron cargar los datos.',
        )
      } finally {
        setLoadingData(false)
        setRefreshing(false)
      }
    },
    [fetchAdminData, applyAdminData, showNotice],
  )

  useEffect(() => {
    if (!session) return
    let cancelled = false

    fetchAdminData()
      .then((result) => {
        if (cancelled) return
        applyAdminData(result.categorias, result.productos)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        showNotice(
          'error',
          err instanceof Error ? err.message : 'No se pudieron cargar los datos.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false)
      })

    return () => {
      cancelled = true
    }
  }, [session, fetchAdminData, applyAdminData, showNotice])

  const categoriasMap = useMemo(() => {
    const map = new Map<string, Categoria>()
    for (const cat of categorias) {
      map.set(String(cat.id), cat)
    }
    return map
  }, [categorias])

  const resumen = useMemo(() => {
    const total = productos.length
    let activos = 0
    for (const p of productos) {
      if (p.activo) activos += 1
    }
    return { total, activos, inactivos: total - activos }
  }, [productos])

  const productosFiltrados = useMemo(() => {
    const query = normalizeText(busqueda)
    return productos.filter((producto) => {
      const matchCategoria =
        categoriaFiltro === 'todas' ||
        String(producto.categoria_id) === categoriaFiltro
      if (!matchCategoria) return false
      if (!query) return true
      return normalizeText(producto.nombre).includes(query)
    })
  }, [productos, busqueda, categoriaFiltro])

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) {
      showNotice('error', error.message)
    }
  }

  const handleAddProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nombre = nuevoNombre.trim()
    const categoria = categoriasMap.get(nuevaCategoriaId)
    const precioTrimmed = nuevoPrecio.trim()

    if (!nombre) {
      showNotice('error', 'Ingresa el nombre del producto.')
      return
    }
    if (!categoria) {
      showNotice('error', 'Selecciona una categoría válida.')
      return
    }

    let precioValue: number | null = null
    if (precioTrimmed !== '') {
      const parsed = Number.parseFloat(precioTrimmed)
      if (!Number.isFinite(parsed) || parsed < 0) {
        showNotice('error', 'Ingresa un precio inicial válido o déjalo vacío.')
        return
      }
      precioValue = Math.round(parsed * 100) / 100
    }

    setAgregando(true)
    setFeedback(null)

    try {
      const { data, error } = await supabase
        .from('productos')
        .insert({
          nombre,
          categoria_id: categoria.id,
          precio: precioValue,
          activo: true,
          actualizado_en: new Date().toISOString(),
        })
        .select('id, nombre, categoria_id, precio, activo, actualizado_en, categorias(nombre)')
        .single()

      if (error) throw error

      const creado = mapProductoRow(data)
      setProductos((prev) =>
        [...prev, creado].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-PE')),
      )
      setNuevoNombre('')
      setNuevoPrecio('')
      showNotice('success', `"${creado.nombre}" agregado correctamente.`)
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'No se pudo agregar el producto.',
      )
    } finally {
      setAgregando(false)
    }
  }

  const handleSavePrice = async (
    producto: Producto,
    nuevoPrecioValue: number | null,
  ): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from('productos')
        .update({
          precio: nuevoPrecioValue,
          actualizado_en: new Date().toISOString(),
        })
        .eq('id', producto.id)
        .select('id, nombre, categoria_id, precio, activo, actualizado_en, categorias(nombre)')
        .single()

      if (error) throw error

      const actualizado = mapProductoRow(data)
      setProductos((prev) =>
        prev.map((item) => (String(item.id) === String(producto.id) ? actualizado : item)),
      )
      showNotice('success', `Precio de "${actualizado.nombre}" actualizado.`)
      return true
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'No se pudo actualizar el precio.',
      )
      return false
    }
  }

  const handleToggleActivo = async (producto: Producto): Promise<void> => {
    const siguienteEstado = !producto.activo
    try {
      const { data, error } = await supabase
        .from('productos')
        .update({
          activo: siguienteEstado,
          actualizado_en: new Date().toISOString(),
        })
        .eq('id', producto.id)
        .select('id, nombre, categoria_id, precio, activo, actualizado_en, categorias(nombre)')
        .single()

      if (error) throw error

      const actualizado = mapProductoRow(data)
      setProductos((prev) =>
        prev.map((item) => (String(item.id) === String(producto.id) ? actualizado : item)),
      )
      showNotice(
        'success',
        `"${actualizado.nombre}" marcado como ${actualizado.activo ? 'activo' : 'inactivo'}.`,
      )
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'No se pudo cambiar el estado del producto.',
      )
    }
  }

  if (checkingSession) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-slate-100">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-slate-900" />
      </div>
    )
  }

  if (!session) {
    return <AdminLoginForm />
  }

  const displayUser = session.user.email?.endsWith('@bodega.com')
    ? session.user.email.replace(/@bodega\.com$/, '')
    : (session.user.email ?? 'Admin')

  return (
    <div className="min-h-svh bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-slate-900 text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-400 ring-1 ring-emerald-400/30">
              <StoreIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight">
                BodegaJerico Admin
              </h1>
              <p className="truncate text-xs text-slate-300">
                Sesión: <span className="font-medium text-white">{displayUser}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void cargarDatos(true)}
              disabled={loadingData || refreshing}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 transition hover:bg-slate-700 hover:text-white disabled:opacity-50"
              aria-label="Recargar productos"
              title="Recargar productos"
            >
              <RefreshIcon className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-700 px-3 text-xs font-semibold text-white transition hover:bg-red-600"
            >
              <LogOutIcon className="h-3.5 w-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded p-1 opacity-70 transition hover:opacity-100"
              aria-label="Cerrar aviso"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick Summary */}
        <section
          aria-label="Resumen de productos"
          className="grid grid-cols-3 gap-3"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Total productos</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {resumen.total}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 shadow-xs">
            <p className="text-xs font-medium text-emerald-700">Activos</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-800">
              {resumen.activos}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-100/70 p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-600">Inactivos</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-700">
              {resumen.inactivos}
            </p>
          </div>
        </section>

        {/* Add Product Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <PlusIcon className="h-4 w-4 text-emerald-600" />
            Agregar producto
          </h2>

          <form
            onSubmit={(e) => void handleAddProduct(e)}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-5">
              <label
                htmlFor="nuevo-nombre"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Nombre
              </label>
              <input
                id="nuevo-nombre"
                type="text"
                value={nuevoNombre}
                onChange={(e) => setNuevoNombre(e.target.value)}
                placeholder="Ej. Arroz Costeño 1 kg"
                disabled={agregando}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="nueva-categoria"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Categoría
              </label>
              <select
                id="nueva-categoria"
                value={nuevaCategoriaId}
                onChange={(e) => setNuevaCategoriaId(e.target.value)}
                disabled={agregando || categorias.length === 0}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                {categorias.length === 0 ? (
                  <option value="">Sin categorías</option>
                ) : (
                  categorias.map((cat) => (
                    <option key={String(cat.id)} value={String(cat.id)}>
                      {cat.nombre}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="nuevo-precio"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Precio inicial <span className="text-slate-400">(opcional)</span>
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                  S/
                </span>
                <input
                  id="nuevo-precio"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={nuevoPrecio}
                  onChange={(e) => setNuevoPrecio(e.target.value)}
                  placeholder="Sin precio"
                  disabled={agregando}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-right text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                disabled={agregando || categorias.length === 0}
                className="inline-flex h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PlusIcon className="h-4 w-4" />
                <span>{agregando ? 'Agregando...' : 'Agregar'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Search & Category filter */}
        <section className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar producto (activos e inactivos)..."
                aria-label="Buscar producto"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Limpiar búsqueda"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              )}
            </div>

            <select
              value={categoriaFiltro}
              onChange={(e) => setCategoriaFiltro(e.target.value)}
              aria-label="Filtrar por categoría"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 sm:w-56"
            >
              <option value="todas">Todas las categorías</option>
              {categorias.map((cat) => (
                <option key={String(cat.id)} value={String(cat.id)}>
                  {cat.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between px-1 text-xs font-medium text-slate-500">
            <span>
              Mostrando {productosFiltrados.length} de {productos.length}{' '}
              {productos.length === 1 ? 'producto' : 'productos'} (activos e inactivos)
            </span>
            {(busqueda.trim() || categoriaFiltro !== 'todas') && (
              <button
                type="button"
                onClick={() => {
                  setBusqueda('')
                  setCategoriaFiltro('todas')
                }}
                className="font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {loadingData ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="divide-y divide-slate-100">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="space-y-2">
                      <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
                      <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-28 animate-pulse rounded bg-slate-200" />
                      <div className="h-8 w-20 animate-pulse rounded bg-slate-100" />
                      <div className="h-6 w-12 animate-pulse rounded-full bg-slate-200" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : productosFiltrados.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-800">
                No hay productos que coincidan con tu búsqueda
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Usa el formulario de arriba para agregar un nuevo producto o limpia los filtros.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <ul className="divide-y divide-slate-100">
                {productosFiltrados.map((producto) => (
                  <AdminProductRow
                    key={String(producto.id)}
                    producto={producto}
                    categoriaNombre={getCategoriaNombre(producto, categoriasMap)}
                    onSavePrice={handleSavePrice}
                    onToggleActivo={handleToggleActivo}
                  />
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
