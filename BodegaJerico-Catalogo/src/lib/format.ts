import type { Categoria, Producto } from './supabase.ts'

const penFormatter = new Intl.NumberFormat('es-PE', {
  style: 'currency',
  currency: 'PEN',
})

export function hasValidPrice(precio: number | null | undefined): precio is number {
  return precio !== null && precio !== undefined && Number.isFinite(precio) && precio > 0
}

export function formatPrecio(precio: number | null | undefined): string {
  if (!hasValidPrice(precio)) {
    return 'No definido'
  }
  return penFormatter.format(precio)
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

type RawProductoRow = {
  id: number | string
  nombre: string
  categoria_id: number | string
  precio: number | string | null | undefined
  activo: boolean
  actualizado_en: string
  categorias?: { nombre: string } | Array<{ nombre: string }> | null
}

export function mapProductoRow(row: RawProductoRow): Producto {
  const rel = Array.isArray(row.categorias) ? row.categorias[0] : row.categorias
  const parsedPrecio =
    row.precio === null || row.precio === undefined || row.precio === ''
      ? null
      : Number(row.precio)

  return {
    id: row.id,
    nombre: row.nombre,
    categoria_id: row.categoria_id,
    precio: parsedPrecio !== null && Number.isFinite(parsedPrecio) ? parsedPrecio : null,
    activo: Boolean(row.activo),
    actualizado_en: row.actualizado_en,
    categorias: rel ? { nombre: rel.nombre } : undefined,
  }
}

export function getCategoriaNombre(
  producto: Producto,
  categoriasMap: Map<string, Categoria>,
): string {
  return (
    producto.categorias?.nombre ??
    categoriasMap.get(String(producto.categoria_id))?.nombre ??
    'Sin categoría'
  )
}
