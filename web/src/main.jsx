import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/noto-sans/wdth.css'
import '@fontsource-variable/noto-sans/wdth-italic.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './marca/marca.css'

createRoot(document.getElementById('app')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
