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


// Download a file from our server (needs the admin's login, so a plain link will not work)
export async function downloadFile(path, fallbackName) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token

  const response = await fetch(`${API}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

  if (!response.ok) {
    let message = 'Could not download the file.'
    try {
      message = (await response.json()).message || message
    } catch {
      // the reply had no JSON body
    }
    throw new Error(message)
  }

  // Use the file name the server chose, if it sent one
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const match = disposition.match(/filename="([^"]+)"/)
  const fileName = match ? match[1] : fallbackName

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}