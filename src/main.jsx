import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './auth/AuthProvider.jsx'
import { SavedListingsProvider } from './components/SavedListingsProvider.jsx'
import { Toaster } from './components/ui/sonner.jsx'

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
