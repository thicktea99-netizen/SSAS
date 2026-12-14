import { supabase } from './supabase'

const API = 'http://localhost:3001'

// Call our server. Adds the admin's login token automatically.
// Throws an Error (with the server's message) if the request fails.
export async function api(path, options = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token

  const response = await fetch(`${API}${path}`, {
    ...options,

    headers: {
      // Files set their own content type, so only label normal requests as JSON
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  let body = null
  try {
    body = await response.json()
  } catch {
    // the reply had no JSON body
  }

  if (!response.ok) {
    const error = new Error(body?.message || 'Something went wrong. Please try again.')
    error.status = response.status
    throw error
  }

  return body
}