import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'

import { QuotaMeter } from '@/components/quota-meter'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { adminApi, type AdminUser } from '@/lib/api/admin'
import { filesApi, type FileItem } from '@/lib/api/files'
import { formatBytes } from '@/lib/format-bytes'
import { useAuthStore } from '@/stores/auth-store'

export function AdminUserDetailPage() {
  const { userId = '' } = useParams()
  const role = useAuthStore((state) => state.role)
  const canViewFiles = role === 'admin'
  const [user, setUser] = useState<AdminUser | null>(null)
  const [files, setFiles] = useState<FileItem[]>([])
  const [error, setError] = useState('')
  const [filesError, setFilesError] = useState('')

  useEffect(() => {
    let active = true
    setUser(null)
    setFiles([])
    setError('')
    setFilesError('')
    void adminApi
      .getUser(userId)
      .then((profile) => {
        if (!active) return
        setUser(profile)
      })
      .catch((loadError: unknown) => {
        if (!active) return
        setError(loadError instanceof Error ? loadError.message : '用户资料加载失败')
      })
    if (!canViewFiles) {
      return () => {
        active = false
      }
    }
    void filesApi
      .listAllByUserAdmin(userId)
      .then((fileItems) => {
        if (!active) return
        setFiles(fileItems)
      })
      .catch((loadError: unknown) => {
        if (!active) return
        setFilesError(loadError instanceof Error ? loadError.message : '用户文件加载失败')
      })
    return () => {
      active = false
    }
  }, [canViewFiles, userId])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">用户资料</h1>
        <Button variant="outline" asChild>
          <Link to="/admin/users">返回用户列表</Link>
        </Button>
      </div>
      {error ? <div className="text-sm text-destructive">{error}</div> : null}
      {user ? (
        <Card>
          <CardHeader>
            <CardTitle>{user.email}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>角色：{user.role}</div>
            <div>状态：{user.status}</div>
            <QuotaMeter quota={user.quota} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>该用户文件</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!canViewFiles ? (
            <div className="text-muted-foreground">仅管理员可查看该用户文件</div>
          ) : null}
          {canViewFiles && filesError ? (
            <div className="text-sm text-destructive">{filesError}</div>
          ) : null}
          {canViewFiles && !filesError && files.length === 0 ? (
            <div className="text-muted-foreground">暂无文件</div>
          ) : null}
          {canViewFiles
            ? files.map((file) => (
                <div key={file.id} className="flex justify-between border-b border-border py-2">
                  <span>{file.name}</span>
                  <span>
                    {file.currentVersion ? formatBytes(file.currentVersion.sizeBytes) : '-'}
                  </span>
                </div>
              ))
            : null}
        </CardContent>
      </Card>
    </div>
  )
}
