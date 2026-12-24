import { createBrowserRouter, Navigate } from 'react-router'

import { AdminLayout, AppLayout, PublicLayout } from '@/app/layouts'
import { RequireAdmin, RequireAuth, RequireStaff } from '@/app/protected'
import { AdminIndexPage } from '@/pages/admin-redirect'
import { AdminNotificationsPage } from '@/pages/admin-notifications-page'
import { AdminOverviewPage } from '@/pages/admin-overview-page'
import { AdminPublishPage } from '@/pages/admin-publish-page'
import { AdminStoragePage } from '@/pages/admin-storage-page'
import { AdminUserDetailPage } from '@/pages/admin-user-detail-page'
import { AdminUsersPage } from '@/pages/admin-users-page'
import { DownloadPage } from '@/pages/download-page'
import { FileDetailPage } from '@/pages/file-detail-page'
import { FilesPage } from '@/pages/files-page'
import { HomePage } from '@/pages/home-page'
import { SharePage } from '@/pages/share-page'
import { SignInPage } from '@/pages/signin-page'

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/signin', element: <SignInPage /> },
      { path: '/download', element: <DownloadPage /> },
      { path: '/s/:token', element: <SharePage /> },
      { path: '/login', element: <Navigate to="/signin" replace /> },
      { path: '/登录', element: <Navigate to="/signin" replace /> },
      { path: '/register', element: <Navigate to="/signin" replace /> },
      { path: '/signup', element: <Navigate to="/signin" replace /> },
      { path: '/注册', element: <Navigate to="/signin" replace /> },
      { path: '/reset-password', element: <Navigate to="/signin" replace /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/files', element: <FilesPage /> },
          { path: '/files/:fileId', element: <FileDetailPage /> },
          { path: '/account', element: <Navigate to="/files" replace /> },
        ],
      },
    ],
  },
  {
    element: <RequireStaff />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { path: '/admin', element: <AdminIndexPage /> },
          { path: '/admin/users', element: <AdminUsersPage /> },
          { path: '/admin/users/:userId', element: <AdminUserDetailPage /> },
          { path: '/admin/storage', element: <AdminStoragePage /> },
          {
            element: <RequireAdmin />,
            children: [
              { path: '/admin/overview', element: <AdminOverviewPage /> },
              { path: '/admin/publish', element: <AdminPublishPage /> },
              { path: '/admin/notifications', element: <AdminNotificationsPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
