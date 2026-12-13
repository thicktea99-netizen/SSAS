import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { api } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [sessionLoaded, setSessionLoaded] = useState(false)
  const [status, setStatus] = useState('checking') // checking | admin | denied | error
  const [admin, setAdmin] = useState(null)

  // Track whether someone is signed in with Google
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

  // Re-check the admin list only when the signed-in PERSON changes,
  // not every time the login token quietly refreshes
  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) {
      setAdmin(null)
      return
    }
    setStatus('checking')
    api('/api/auth/me')
      .then((me) => {
        setAdmin(me)
        setStatus('admin')
      })
      .catch(async (error) => {
        setAdmin(null)
        if (error.status === 401) await supabase.auth.signOut()
        else if (error.status === 403) setStatus('denied')
        else setStatus('error')
      })
  }, [userId])

  const signIn = () =>
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })

  const signOut = async () => {
    await supabase.auth.signOut()
    setAdmin(null)
  }

  const value = { session, sessionLoaded, status, admin, isRoot: admin?.role === 'root', signIn, signOut }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// Any component can call useAuth() to see who is signed in
export function useAuth() {
  return useContext(AuthContext)
}