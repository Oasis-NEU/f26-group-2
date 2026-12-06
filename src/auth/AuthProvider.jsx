import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { supabase } from '../supabaseClient'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  // true until we've checked localStorage for a saved session, so pages
  // don't redirect to /login during the split second before we know.
  const [loading, setLoading] = useState(true)
  // Kept in a ref so the auth listener below is set up once, not again on
  // every page change (navigate can change identity when the URL changes).
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  useEffect(() => {
    // 1. On page load: is someone already logged in?
    const loadSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      setSession(session)
      setLoading(false)
    }

    loadSession()

    // 2. From then on: update whenever they log in, log out, verify their
    //    email, or Supabase refreshes their token.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)
      // Opened a password-reset link: always show the reset form (backup for
      // the check in main.jsx).
      if (event === 'PASSWORD_RECOVERY' && window.location.pathname !== '/reset-password') {
        navigateRef.current('/reset-password', { replace: true })
      }
    })

    // 3. Stop listening when this component unmounts.
    return () => subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, loading }}>
      {children}
    </AuthContext.Provider>
  )
}
