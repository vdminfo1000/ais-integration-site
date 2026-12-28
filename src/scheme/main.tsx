import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { SchemeApp } from './SchemeApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SchemeApp />
  </StrictMode>,
)
