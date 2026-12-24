# MyWebDrive Web（frontend/web）

本目录是仓库权威 Web 应用：面向文件存储产品的同源 SPA。浏览器入口在本地是 `http://127.0.0.1:8080`。

## 边界

- 公开 API 以 [`../../docs/openapi.yaml`](../../docs/openapi.yaml) 为准。
- 页面与 API 由 Nginx 同源提供；前端只请求 `/api/v1`。
- 登录使用邮箱验证码。首次验证成功由 Core 创建账户。

## 技术栈

- Vite+（`vp`）
- React 19、React Router
- Tailwind CSS 4 与 Geist token
- shadcn/ui（Radix）作为默认组件
- `@ui-sdk/react` 仅用于 OTP、文件选择、配额 Meter、文件夹 Tree 和 Toast
- Zustand 保存会话、上传队列和主题偏好

## 本地开发

完整栈：

```bash
./manage-services.sh setup
./manage-services.sh start
```

仅前端（API 代理到 `http://127.0.0.1:8080`）：

```bash
pnpm -C frontend/web dev
```

需要 Node 22.18+ 或 24.11+。

## 检查

```bash
pnpm -C frontend/web check
pnpm -C frontend/web test
pnpm -C frontend/web build
```
