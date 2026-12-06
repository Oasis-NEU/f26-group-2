import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './auth/AuthProvider.jsx'
import { SavedListingsProvider } from './components/SavedListingsProvider.jsx'
import { Toaster } from './components/ui/sonner.jsx'

// A password-reset link carries "type=recovery" after the #. If it lands on
// any page but the reset form (Supabase falls back to the Site URL when the
// reset address isn't on its Redirect URLs list), move it to /reset-password
// before the app starts, keeping the # part so the link still signs them in.
// Otherwise the home page would just forward them to Browse.
if (
  new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery' &&
  window.location.pathname !== '/reset-password'
) {
  window.history.replaceState(null, '', `/reset-password${window.location.hash}`)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SavedListingsProvider>
          <App />
        </SavedListingsProvider>
        <Toaster />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
