import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Supabase settings are missing. Check client/.env and restart the client.')
}

// This connection uses the publishable key only, which is safe in a browser.
// It keeps the admin signed in and refreshes the login automatically.
export const supabase = createClient(url, key)