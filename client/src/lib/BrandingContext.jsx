import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from './api'
import defaultLogo from '../assets/ssas_logo.png'

const BrandingContext = createContext(null)

export function BrandingProvider({ children }) {
  const [schoolName, setSchoolName] = useState('SSAS')
  const [logoUrl, setLogoUrl] = useState(null)

  // Ask the server for the school name and logo (public, no sign-in needed)
  const refresh = useCallback(async () => {
    try {
      const settings = await api('/api/settings')
      setSchoolName(settings.schoolName)
      setLogoUrl(settings.logoUrl)
    } catch {
      // If the server can't be reached, keep the defaults
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  // Show the school name in the browser tab
  useEffect(() => {
    document.title = schoolName
  }, [schoolName])

  // Use the uploaded logo as the tab icon, once one exists
  useEffect(() => {
    if (!logoUrl) return
    let link = document.querySelector("link[rel~='icon']")
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.removeAttribute('type') // uploaded logos may be PNG, JPG or WebP
    link.href = logoUrl
  }, [logoUrl])


  const value = {
    schoolName,
    logo: logoUrl || defaultLogo, // fall back to the built-in logo
    refresh,
  }

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}

// Any component can call useBranding() to get the school name and logo
export function useBranding() {
  return useContext(BrandingContext)
}