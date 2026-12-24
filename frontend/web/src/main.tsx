import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'

import { router } from '@/app/router'
import { AppToastRegion } from '@/components/app-toast'
import { applyTheme, useThemeStore } from '@/stores/theme-store'
import { useAuthStore } from '@/stores/auth-store'
import '@/styles/index.css'

function Bootstrap() {
  const bootstrap = useAuthStore((state) => state.bootstrap)
  const preference = useThemeStore((state) => state.preference)

  useEffect(() => {
    applyTheme(preference)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme(useThemeStore.getState().preference)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [preference])

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])

  return (
    <>
      <RouterProvider router={router} />
      <AppToastRegion />
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Bootstrap />
  </StrictMode>,
)
