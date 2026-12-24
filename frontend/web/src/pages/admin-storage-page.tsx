import { useEffect, useState } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { adminApi, type AdminUser } from '@/lib/api/admin'
import { formatBytes } from '@/lib/format-bytes'

export function AdminStoragePage() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    adminApi
      .listAllUsers()
      .then((users) => setUsers(users))
      .catch((loadError: unknown) =>
        setError(loadError instanceof Error ? loadError.message : '存储面板加载失败'),
      )
  }, [])

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">存储面板</h1>
      {error ? <div className="text-sm text-destructive">{error}</div> : null}
      <Card>
        <CardHeader>
          <CardTitle>用户用量与配额</CardTitle>
        </CardHeader>
        <CardContent>
          <Table aria-label="存储对照">
            <TableHeader>
              <TableRow>
                <TableHead>邮箱</TableHead>
                <TableHead>已用</TableHead>
                <TableHead>限额</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>{formatBytes(user.quota?.committedBytes ?? null)}</TableCell>
                  <TableCell>{formatBytes(user.quota?.limitBytes ?? null)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
