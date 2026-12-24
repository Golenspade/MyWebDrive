import { NavLink, Outlet, useNavigate } from 'react-router'

import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/stores/auth-store'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'}`

export function PublicLayout() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <NavLink to="/" className="text-sm font-semibold">
          MyWebDrive
        </NavLink>
        <nav className="flex items-center gap-2">
          <NavLink to="/download" className={navClass}>
            下载中心
          </NavLink>
          {isAuthenticated ? (
            <NavLink to="/files" className={navClass}>
              我的文件
            </NavLink>
          ) : (
            <NavLink to="/signin" className={navClass}>
              登录
            </NavLink>
          )}
          <ThemeToggle />
        </nav>
      </header>
      <Outlet />
    </div>
  )
}

export function AppLayout() {
  const { user, role, logout } = useAuthStore()
  const navigate = useNavigate()
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-border px-6 py-4">
        <div className="flex items-center gap-3">
          <NavLink to="/files" className="text-sm font-semibold">
            MyWebDrive
          </NavLink>
          <NavLink to="/files" className={navClass}>
            我的文件
          </NavLink>
          {role === 'admin' || role === 'superuser' ? (
            <NavLink to="/admin" className={navClass}>
              管理后台
            </NavLink>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{user?.email}</span>
          <ThemeToggle />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void logout().then(() => navigate('/signin'))
            }}
          >
            退出登录
          </Button>
        </div>
      </header>
      <Outlet />
    </div>
  )
}

export function AdminLayout() {
  const { role, logout } = useAuthStore()
  const navigate = useNavigate()
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <NavLink to="/files" className="text-sm font-semibold">
            MyWebDrive
          </NavLink>
          {role === 'admin' ? (
            <NavLink to="/admin/overview" className={navClass}>
              概览
            </NavLink>
          ) : null}
          <NavLink to="/admin/users" className={navClass}>
            用户
          </NavLink>
          <NavLink to="/admin/storage" className={navClass}>
            存储
          </NavLink>
          {role === 'admin' ? (
            <NavLink to="/admin/publish" className={navClass}>
              发布
            </NavLink>
          ) : null}
          {role === 'admin' ? (
            <NavLink to="/admin/notifications" className={navClass}>
              通知
            </NavLink>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void logout().then(() => navigate('/signin'))
            }}
          >
            退出登录
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-6">
        <Outlet />
      </main>
    </div>
  )
}
