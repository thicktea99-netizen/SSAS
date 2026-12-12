import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import LoginScreen from './components/LoginScreen/LoginScreen'
import AdminHome from './components/AdminHome/AdminHome'
import AccessDenied from './components/AccessDenied/AccessDenied'

const API = 'http://localhost:3001'

function App() {
  const [session, setSession] = useState(null)
  const [sessionLoaded, setSessionLoaded] = useState(false)
  const [status, setStatus] = useState('checking') // checking | admin | denied | error
  const [admin, setAdmin] = useState(null)

  // Keep track of whether someone is signed in with Google
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessionLoaded(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const token = session?.access_token

  // Ask our server: is this person on the admin list?
  useEffect(() => {
    if (!token) return
    setStatus('checking')

    fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (response.ok) {
          setAdmin(await response.json())
          setStatus('admin')
        } else if (response.status === 401) {
          // Login token no longer valid: sign out cleanly
          await supabase.auth.signOut()
        } else if (response.status === 403) {
          setStatus('denied')
        } else {
          setStatus('error')
        }
      })
      .catch(() => setStatus('error'))
  }, [token])

  const signIn = () =>
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })

  const signOut = async () => {
    await supabase.auth.signOut()
    setAdmin(null)
  }

  if (!sessionLoaded) return null

  if (!session) return <LoginScreen onSignIn={signIn} />

  if (status === 'admin' && admin) return <AdminHome admin={admin} onSignOut={signOut} />

  if (status === 'denied') {
    return <AccessDenied email={session.user?.email} onSignOut={signOut} />
  }

  if (status === 'error') {
    return <AccessDenied serverError onSignOut={signOut} />
  }

  // Still checking
  return null
}

export default App