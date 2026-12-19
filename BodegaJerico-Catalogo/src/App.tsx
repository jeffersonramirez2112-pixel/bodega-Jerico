import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshIcon, SearchIcon, StoreIcon, XIcon } from './components/Icons.tsx'
import {
  formatPrecio,
  getCategoriaNombre,
  hasValidPrice,
  mapProductoRow,
  normalizeText,
} from './lib/format.ts'
import { supabase, type Categoria, type Producto } from './lib/supabase.ts'

export default function App() {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<string>('todas')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const fetchCatalog = useCallback(async () => {
    const [catRes, prodRes] = await Promise.all([
      supabase
        .from('categorias')
        .select('id, nombre, orden')
        .order('orden', { ascending: true }),
      supabase
        .from('productos')
        .select('id, nombre, categoria_id, precio, activo, actualizado_en, categorias(nombre)')
        .eq('activo', true)
        .order('nombre', { ascending: true }),
    ])

    if (catRes.error) throw catRes.error
    if (prodRes.error) throw prodRes.error

    return {
      categorias: (catRes.data ?? []) as Categoria[],
      productos: (prodRes.data ?? []).map(mapProductoRow),
    }
  }, [])

  const cargarDatos = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      try {
        const result = await fetchCatalog()
        setCategorias(result.categorias)
        setProductos(result.productos)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'No se pudo cargar la lista de precios.',
        )
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [fetchCatalog],
  )

  useEffect(() => {
    let cancelled = false
    fetchCatalog()
      .then((result) => {
        if (cancelled) return
        setCategorias(result.categorias)
        setProductos(result.productos)
        setError(null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof Error ? err.message : 'No se pudo cargar la lista de precios.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [fetchCatalog])

  const categoriasMap = useMemo(() => {
    const map = new Map<string, Categoria>()
    for (const cat of categorias) {
      map.set(String(cat.id), cat)
    }
    return map
  }, [categorias])

  const productosFiltrados = useMemo(() => {
    const query = normalizeText(busqueda)
    return productos.filter((producto) => {
      const matchCategoria =
        categoriaSeleccionada === 'todas' ||
        String(producto.categoria_id) === categoriaSeleccionada
      if (!matchCategoria) return false
      if (!query) return true
      return normalizeText(producto.nombre).includes(query)
    })
  }, [productos, busqueda, categoriaSeleccionada])

  const tieneFiltros = busqueda.trim() !== '' || categoriaSeleccionada !== 'todas'

  const limpiarFiltros = () => {
    setBusqueda('')
    setCategoriaSeleccionada('todas')
  }

  return (
    <div className="flex min-h-svh flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 bg-slate-900 text-white shadow-sm">
        <div className="mx-auto max-w-4xl px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-400 ring-1 ring-amber-400/30">
                <StoreIcon className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold leading-tight tracking-tight">
                  BodegaJerico
                </h1>
                <p className="text-xs text-slate-300">Consulta de precios</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void cargarDatos(true)}
              disabled={loading || refreshing}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 transition hover:bg-slate-700 hover:text-white disabled:opacity-50"
              aria-label="Actualizar precios"
              title="Actualizar precios"
            >
              <RefreshIcon className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="relative mt-4">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar producto por nombre..."
              aria-label="Buscar producto por nombre"
              className="w-full rounded-xl border border-slate-700 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-inner focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Limpiar búsqueda"
              >
                <XIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {categorias.length > 0 && (
          <div className="border-t border-slate-800 bg-slate-900/95">
            <div className="no-scrollbar mx-auto flex max-w-4xl gap-2 overflow-x-auto px-4 py-2.5">
              <button
                type="button"
                onClick={() => setCategoriaSeleccionada('todas')}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  categoriaSeleccionada === 'todas'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Todas
              </button>
              {categorias.map((categoria) => {
                const idStr = String(categoria.id)
                const active = categoriaSeleccionada === idStr
                return (
                  <button
                    key={idStr}
                    type="button"
                    onClick={() => setCategoriaSeleccionada(idStr)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {categoria.nombre}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5">
        {error && (
          <div
            role="alert"
            className="mb-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center"
          >
            <div>
              <p className="font-semibold">Error al cargar los precios</p>
              <p className="text-red-700">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void cargarDatos()}
              className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700"
            >
              Reintentar
            </button>
          </div>
        )}

        {loading ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="divide-y divide-slate-100">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div className="space-y-2">
                    <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
                    <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="h-6 w-20 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          </div>
        ) : productosFiltrados.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="text-base font-semibold text-slate-800">
              No se encontraron productos
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {tieneFiltros
                ? 'Prueba con otro nombre o cambia la categoría seleccionada.'
                : 'Aún no hay productos disponibles en el catálogo.'}
            </p>
            {tieneFiltros && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between px-1 text-xs font-medium text-slate-500">
              <span>
                {productosFiltrados.length}{' '}
                {productosFiltrados.length === 1 ? 'producto' : 'productos'}
                {tieneFiltros ? ` de ${productos.length}` : ''}
              </span>
              {tieneFiltros && (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900"
                >
                  Mostrar todos
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <ul className="divide-y divide-slate-100">
                {productosFiltrados.map((producto) => {
                  const categoriaNombre = getCategoriaNombre(producto, categoriasMap)
                  const definido = hasValidPrice(producto.precio)
                  return (
                    <li
                      key={String(producto.id)}
                      className="flex items-center justify-between gap-4 px-4 py-3.5 transition hover:bg-slate-50/80"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                          {producto.nombre}
                        </p>
                        <span className="mt-1 inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {categoriaNombre}
                        </span>
                      </div>

                      <div className="shrink-0 text-right">
                        {definido ? (
                          <span className="text-base font-bold tabular-nums tracking-tight text-slate-900 sm:text-lg">
                            {formatPrecio(producto.precio)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                            No definido
                          </span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white/70">
        <div className="mx-auto max-w-4xl px-4 py-4 text-center text-xs text-slate-400">
          BodegaJerico · Precios en soles (PEN)
        </div>
      </footer>
    </div>
  )
}
