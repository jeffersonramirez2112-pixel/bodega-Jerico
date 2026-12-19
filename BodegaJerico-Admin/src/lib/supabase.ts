import { createClient } from '@supabase/supabase-js'

export interface Categoria {
  id: number | string
  nombre: string
  orden: number
}

export interface Producto {
  id: number | string
  nombre: string
  categoria_id: number | string
  precio: number | null
  activo: boolean
  actualizado_en: string
  categorias?: { nombre: string }
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  console.error(
    'Faltan variables de entorno de Supabase: VITE_SUPABASE_URL y/o VITE_SUPABASE_PUBLISHABLE_KEY',
  )
}

export const supabase = createClient(
  supabaseUrl ?? '',
  supabasePublishableKey ?? '',
)
