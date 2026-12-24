import { Link } from 'react-router'

import { Button } from '@/components/ui/button'

export function HomePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-6 py-16">
      <div className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight">安全存储，随时协作</h1>
        <p className="text-muted-foreground">
          用邮箱验证码登录，管理个人文件，通过公开下载中心分发已发布内容。
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/signin">登录并管理文件</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/download">打开下载中心</Link>
        </Button>
      </div>
      <ul className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-3">
        <li className="rounded-lg border border-border p-4">邮箱验证码登录，首次验证即创建账户</li>
        <li className="rounded-lg border border-border p-4">上传、下载、分享个人文件</li>
        <li className="rounded-lg border border-border p-4">管理员可管理用户、配额与发布</li>
      </ul>
    </main>
  )
}
