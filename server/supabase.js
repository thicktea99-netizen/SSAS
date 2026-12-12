

import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error('SUPABASE_URL or SUPABASE_SECRET_KEY is missing. Check your server/.env file.')
}

const options = { auth: { persistSession: false, autoRefreshToken: false } }

// Shared client: used only to check login tokens
export const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, options)

// A fresh client for each login attempt, so one admin's login
// can never leak into another admin's request
export const newClient = () => createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, options)