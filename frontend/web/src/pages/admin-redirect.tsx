import { Navigate } from 'react-router'

import { defaultPathForRole, useAuthStore } from '@/stores/auth-store'

export function AdminIndexPage() {
  const role = useAuthStore((state) => state.role)
  return <Navigate to={defaultPathForRole(role)} replace />
}
