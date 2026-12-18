import React from 'react'; import { createRoot } from 'react-dom/client'; import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'; import { AuthProvider } from './context/AuthContext.jsx'; import { SettingsProvider } from './context/SettingsContext.jsx'; import { ThemeProvider } from './context/ThemeContext.jsx'; import './styles/global.css'
createRoot(document.getElementById('root')).render(<ThemeProvider><BrowserRouter><SettingsProvider><AuthProvider><App /></AuthProvider></SettingsProvider></BrowserRouter></ThemeProvider>)
