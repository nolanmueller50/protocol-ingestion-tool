import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY
if (!url || !key) throw new Error('Copy .env.example to .env.local and fill in the Supabase values.')

export const supabase = createClient(url, key)
