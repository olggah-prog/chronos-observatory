import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/iosevka/400.css'
import { loadTexts } from './i18n'
import './index.css'

// Without its texts the page still works, in English.
loadTexts().catch(() => {}).then(() => import('./App.jsx')).then(({ default: App }) => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
