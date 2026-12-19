import { useState, type KeyboardEvent } from 'react'
import { formatFechaCorta } from '../lib/format.ts'
import type { Producto } from '../lib/supabase.ts'
import { CheckIcon } from './Icons.tsx'

interface AdminProductRowProps {
  producto: Producto
  categoriaNombre: string
  onSavePrice: (producto: Producto, nuevoPrecio: number | null) => Promise<boolean>
  onToggleActivo: (producto: Producto) => Promise<void>
}

function toInputValue(precio: number | null): string {
  if (precio === null || !Number.isFinite(precio)) return ''
  return precio.toFixed(2)
}

export function AdminProductRow({
  producto,
  categoriaNombre,
  onSavePrice,
  onToggleActivo,
}: AdminProductRowProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [savingPrice, setSavingPrice] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [savedFlag, setSavedFlag] = useState(false)

  const currentStr = toInputValue(producto.precio)
  const priceValue = draft ?? currentStr
  const trimmed = priceValue.trim()

  const parsedPrice: number | null = trimmed === '' ? null : Number.parseFloat(trimmed)
  const isPriceValid =
    parsedPrice === null || (Number.isFinite(parsedPrice) && parsedPrice >= 0)

  const hasPriceChanged = (() => {
    if (draft === null || !isPriceValid) return false
    if (parsedPrice === null && producto.precio === null) return false
    if (parsedPrice === null || producto.precio === null) return true
    return Math.abs(parsedPrice - producto.precio) > 0.0001
  })()

  const sinPrecioDefinido =
    producto.precio === null || !Number.isFinite(producto.precio) || producto.precio <= 0

  const handleSave = async () => {
    if (!hasPriceChanged || savingPrice) return
    setSavingPrice(true)
    setSavedFlag(false)
    const valueToSave =
      parsedPrice === null ? null : Math.round(parsedPrice * 100) / 100
    const ok = await onSavePrice(producto, valueToSave)
    setSavingPrice(false)
    if (ok) {
      setDraft(null)
      setSavedFlag(true)
      window.setTimeout(() => setSavedFlag(false), 1800)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void handleSave()
    } else if (event.key === 'Escape') {
      setDraft(null)
    }
  }

  const handleToggle = async () => {
    if (toggling) return
    setToggling(true)
    await onToggleActivo(producto)
    setToggling(false)
  }

  return (
    <li
      className={`flex flex-col gap-3 px-4 py-3.5 transition md:flex-row md:items-center md:justify-between ${
        producto.activo ? 'bg-white' : 'bg-slate-50/90'
      }`}
    >
      {/* Info */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-sm font-semibold sm:text-base ${
              producto.activo
                ? 'text-slate-900'
                : 'text-slate-500 line-through decoration-slate-300'
            }`}
          >
            {producto.nombre}
          </span>
          {!producto.activo && (
            <span className="rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              Inactivo
            </span>
          )}
          {sinPrecioDefinido && (
            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              No definido
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
            {categoriaNombre}
          </span>
          <span className="text-[11px] text-slate-400">
            Actualizado: {formatFechaCorta(producto.actualizado_en)}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
        {/* Price edit + Save */}
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-2.5 text-xs font-semibold text-slate-500">
              S/
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={priceValue}
              placeholder="—"
              onChange={(e) => {
                setDraft(e.target.value)
                if (savedFlag) setSavedFlag(false)
              }}
              onKeyDown={handleKeyDown}
              aria-label={`Precio de ${producto.nombre}`}
              className={`w-28 rounded-lg border py-1.5 pl-7 pr-2 text-right text-sm font-semibold tabular-nums placeholder:text-slate-300 focus:outline-none focus:ring-2 ${
                !isPriceValid
                  ? 'border-red-400 bg-red-50 text-red-900 focus:ring-red-200'
                  : hasPriceChanged
                    ? 'border-amber-400 bg-amber-50/40 text-slate-900 focus:border-amber-500 focus:ring-amber-200'
                    : 'border-slate-300 bg-white text-slate-900 focus:border-slate-900 focus:ring-slate-900/15'
              }`}
            />
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!hasPriceChanged || savingPrice}
            className={`inline-flex h-8 min-w-[78px] items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
              savedFlag
                ? 'bg-emerald-100 text-emerald-800'
                : hasPriceChanged
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'cursor-not-allowed bg-slate-100 text-slate-400'
            }`}
          >
            {savingPrice ? (
              '...'
            ) : savedFlag ? (
              <>
                <CheckIcon className="h-3.5 w-3.5" />
                <span>Guardado</span>
              </>
            ) : (
              'Guardar'
            )}
          </button>
        </div>

        {/* Active switch */}
        <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
          <button
            type="button"
            role="switch"
            aria-checked={producto.activo}
            aria-label={`${producto.activo ? 'Desactivar' : 'Activar'} ${producto.nombre}`}
            onClick={() => void handleToggle()}
            disabled={toggling}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:opacity-50 ${
              producto.activo ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                producto.activo ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <span
            className={`w-14 text-xs font-semibold ${
              producto.activo ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {producto.activo ? 'Activo' : 'Inactivo'}
          </span>
        </div>
      </div>
    </li>
  )
}
