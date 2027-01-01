import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { LanguageProvider } from './context/LanguageContext'
import { TeacherAuthProvider } from './context/TeacherAuthContext'
import { ThemeProvider } from './context/ThemeContext'
import App from './App'
import './index.css'
import './design-upgrade.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <TeacherAuthProvider>
          <ThemeProvider>
            <LanguageProvider>
              <App />
            </LanguageProvider>
          </ThemeProvider>
        </TeacherAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
