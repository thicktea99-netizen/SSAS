const API = 'http://localhost:3001'

// Call the student side of our server. Sends the student's session, if there is one.
// Throws an Error (with the server's message) if the request fails.
export async function studentApi(path, { session, ...options } = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { 'X-Student-Session': session } : {}),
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
    error.body = body
    throw error
  }

  return body
}