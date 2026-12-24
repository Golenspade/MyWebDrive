import { Navigate, Outlet, useLocation } from 'react-router'

import { useAuthStore } from '@/stores/auth-store'
import type { Role } from '@/lib/api/auth'

function staff(role: Role | null) {
  return role === 'admin' || role === 'superuser'
}

export function RequireAuth() {
  const hasHydrated = useAuthStore((state) => state.hasHydrated)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const location = useLocation()
  if (!hasHydrated) return <div className="p-8 text-sm text-muted-foreground">正在恢复会话…</div>
  if (!isAuthenticated) return <Navigate to="/signin" replace state={{ from: location.pathname }} />
  return <Outlet />
}

export function RequireStaff() {
  const hasHydrated = useAuthStore((state) => state.hasHydrated)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const role = useAuthStore((state) => state.role)
  if (!hasHydrated) return <div className="p-8 text-sm text-muted-foreground">正在恢复会话…</div>
  if (!isAuthenticated) return <Navigate to="/signin" replace />
  if (!staff(role)) return <Navigate to="/files" replace />
  return <Outlet />
}

export function RequireAdmin() {
  const hasHydrated = useAuthStore((state) => state.hasHydrated)
  const role = useAuthStore((state) => state.role)
  if (!hasHydrated) return <div className="p-8 text-sm text-muted-foreground">正在恢复会话…</div>
  if (role !== 'admin')
    return <Navigate to={role === 'superuser' ? '/admin/users' : '/files'} replace />
  return <Outlet />
}
