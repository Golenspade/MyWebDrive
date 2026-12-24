# 前端 Vite+ 重写

- 状态：草案，待产品所有者确认
- 日期：2026-12-23
- 决策：用一套新的 Web 应用替换 `frontend/cruip-landing`。后端、OpenAPI、Nginx 同源边界保持不变。新应用目录是 `frontend/web`。

## 1. 目标

把当前叠了 Cruip 模板、MyGO 文档站、Nothing UI 合同和占位页的 Next.js 前端，收成一个只服务 MyWebDrive 文件存储产品的 SPA。

完成后：

- 浏览器仍只访问同源入口，本地是 `http://127.0.0.1:8080`
- 公开 API 仍以 `docs/openapi.yaml` 为准
- 登录、上传、下载、分享、发布、配额和管理后台都能走通
- 仓库权威 Web 应用从 `frontend/cruip-landing` 切到 `frontend/web`

## 2. 非目标

- 不改 Core、Storage、Email Provider 的业务合同
- 不恢复拆分控制面、Vite 旧前端或 `apps/web`
- 不重建 MyGO / WebGAL / Nextra 文档站
- 不实现 OpenAPI 没有的文件能力：删除、重命名、新建文件夹
- 不把 `@geist-ui/core` 或未公开发布的 `@vercel/geistcn` 写进依赖
- 本轮不把生产切流演练当作完成条件
- 不在同一交互面上同时使用 Radix 和 UI SDK 两套 Dialog / Select / Tabs

## 3. 技术栈

按指定组合落地，并给每一层固定职责，避免组件库互相覆盖。

| 层 | 选择 | 职责 |
|---|---|---|
| 语言 | TypeScript strict，ESM | 全应用类型 |
| 工具链 | Vite+（`vite-plus`，CLI `vp`） | `vp dev` / `vp check` / `vp test` / `vp build` |
| UI 运行时 | React 19 | 页面与组件。UI SDK 要求 React 19+ |
| 路由 | React Router | SPA 路由与受保护路由 |
| 样式 | Tailwind CSS 4 | 布局与 Geist token 映射 |
| 设计语言 | Vercel Geist | 颜色、字体、密度、文案和组件外观 |
| 应用组件 | shadcn/ui | 业务页面使用的按钮、表格、对话框等 |
| 默认无障碍原语 | Radix UI | shadcn 以 `--base radix` 初始化 |
| 补充交互原语 | Vercel UI SDK（`@ui-sdk/react` + `@ui-sdk/core`） | OTP、文件选择、配额 Meter、文件夹 Tree、Toast |
| 客户端状态 | Zustand | 会话、上传队列、少量跨页 UI 状态 |

字体使用公共包 `geist`。Geist 的颜色、间距和组件外观按 [Geist Design System](https://vercel.com/geist/introduction) 复刻到 CSS 变量和 shadcn theme。`@vercel/geistcn` 当前不在公共 npm 上，因此不作为安装依赖。

### 3.1 组件选用规则

1. 页面优先用 shadcn 组件。
2. shadcn 底层保持 Radix，不再给同一组件换成 UI SDK。
3. UI SDK 只用于这些控件：
   - 登录验证码：`OTP Input`
   - 上传选文件：`File Input`
   - 配额用量：`Meter`
   - 文件夹浏览：`Tree`
   - 全局反馈：`Toast`
4. 缺的 shadcn 组件按需加入 `frontend/web/src/components/ui`，不预装用不到的库存。

### 3.2 运行时约束

- 当前仓库 `engines.node` 是 `>=20.0.0`。`vite-plus@1.11.1` 要求 Node `^22.18.0 || ^24.11.0 || >=26.0.0`。
- Web 镜像和前端本地工具链升到 Node 22.18+ 或 24.11+。Core / Storage / Email 镜像继续用现有 Node 20，除非另开变更。
- 包管理继续用仓库的 `pnpm@9.7.0`。Vite+ 的全局 `vp env` 不接管本仓库 Node 和包管理器。
- 前端格式继续遵守仓库约定：两空格、单引号、省略分号。Vite+ 的 `fmt` 配置必须对齐，不能改成工具默认的双引号或保留分号。

## 4. 产品范围

新前端只做文件存储产品页。营销文案按真实能力写：邮箱验证码登录、个人文件、公开下载、管理后台。

### 4.1 路由

| 路径 | 访问 | 作用 |
|---|---|---|
| `/` | 公开 | 产品首页，进入登录或下载中心 |
| `/signin` | 公开 | 邮箱验证码登录；首次验证成功即由 Core 创建账户 |
| `/download` | 公开 | 已发布目录，点击后签发 publication download ticket |
| `/s/:token` | 公开 | 分享下载；如需密码则提交后签发 share download ticket |
| `/files` | 登录用户 | 个人文件、文件夹浏览、上传、新版本、下载、分享 |
| `/files/:fileId` | 登录用户 | 版本列表与该文件的分享管理 |
| `/admin` | Superuser / Admin | 重定向到该角色默认可进页 |
| `/admin/overview` | Admin | 业务分析与系统健康 |
| `/admin/users` | Superuser / Admin | 用户列表、配额池预览；Admin 可改角色、手动配额、按池分配 |
| `/admin/users/:userId` | Superuser / Admin | 用户资料、配额、该用户文件 |
| `/admin/storage` | Superuser / Admin | 用户用量与配额对照 |
| `/admin/publish` | Admin | 选择已有版本文件并发布 |
| `/admin/notifications` | Admin | 通知列表、已读、SSE |

旧路径做一次性重定向：`/login`、`/登录`、`/register`、`/signup`、`/注册`、`/reset-password` 到 `/signin`；`/account` 到 `/files`。

不实现：`/docs`、`/tutorials`、`/article`、`/api/hello`。

### 4.2 角色跳转

- `user` 登录后进入 `/files`
- `superuser` 登录后进入 `/admin/users`
- `admin` 登录后进入 `/admin/overview`

Superuser 可看用户列表和配额池预览，不能改他人角色，也不能执行 Rebalance。这与 `CONTEXT.md` 一致。

## 5. API 与会话

前端只调用 `docs/openapi.yaml` 中的公开路径。禁止再请求这些已失效路径：

- `/users/:id/storage`
- `/users/:id/quota`
- `/admin/audit`
- `/admin/health`
- `/storage/downloads/by-file/:id`
- `/storage/files/:id/*`

### 5.1 会话

沿用现有合同：

- `POST /api/v1/auth/email/request`
- `POST /api/v1/auth/email/verify`：返回短时 access token，并设置 `mwd_refresh` HttpOnly cookie
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

实现要求：

- 请求带 `credentials: 'include'`
- access token 只放内存，由 Zustand auth store 持有
- 401 时单飞刷新，再重放原请求
- 所有会写 refresh cookie 的响应串行化；退出登录排在已开始的 cookie 写入之后
- 保留现有 `CookieMutationCoordinator` 的行为，并把它迁到新应用后继续用测试锁住

### 5.2 文件、上传、下载

- 列表：`GET /api/v1/files`，用 `parentId` 浏览根目录和已有文件夹
- 版本：`GET /api/v1/files/{fileId}/versions`
- 配额：`GET /api/v1/quota`，字节数字段保持十进制字符串，展示时再格式化
- 新文件上传：`POST /api/v1/upload-intents`，带 `Idempotency-Key`
- 新版本上传：`POST /api/v1/files/{fileId}/upload-intents`
- 取消：`POST /api/v1/upload-intents/{id}/cancel`
- 分片：`PUT /api/v1/storage/uploads/{objectKey}/parts/{partNumber}`，`Authorization: Bearer <uploadGrant>`
- 完成：`POST /api/v1/storage/uploads/{objectKey}/complete`
- 私有下载：先 `POST /api/v1/files/{fileId}/download-ticket`，再 `GET /api/v1/storage/objects/{objectKey}`，`Authorization: Bearer <downloadGrant>`

分片大小沿用当前客户端的 5 MiB，除非 Storage 合同另有上限。上传完成后轮询文件列表，直到出现可用 `currentVersion`。

### 5.3 分享与发布

- 创建分享：`POST /api/v1/files/{fileId}/shares`，明文 token 只在创建响应出现一次
- 列出 / 撤销：`GET /api/v1/files/{fileId}/shares`、`POST /api/v1/shares/{shareId}/revoke`
- 分享下载：`POST /api/v1/shares/{token}/download-ticket`
- 发布：`PUT /api/v1/files/{fileId}/publication`
- 公开目录：`GET /api/v1/publications`
- 公开下载：`POST /api/v1/publications/{slug}/download-ticket`

分享 token 出现在 URL 路径中。页面不得把 token 写入日志或第三方分析。

### 5.4 管理后台

- 用户：`GET /api/v1/admin/users`、`GET /api/v1/admin/users/{userId}`、`PATCH /api/v1/admin/users/{userId}/role`
- 配额：`PATCH /api/v1/admin/users/{userId}/quota`、`GET /api/v1/admin/quota/pool`、`POST /api/v1/admin/quota/rebalance`
- 用户文件：`GET /api/v1/admin/users/{userId}/files`
- 仪表盘：`GET /api/v1/admin/dashboard/business` 与 `GET /api/v1/admin/dashboard/system` 分开请求，互不阻塞
- 通知：`GET/POST /api/v1/admin/notifications`、`POST /api/v1/admin/notifications/mark-read`、`GET /api/v1/admin/notifications/stream`

仪表盘范围只使用 `today`、`7d`、`30d`。字节数和计数继续按字符串处理。业务分析和系统健康各自维护 loading / error / ready。

## 6. 应用结构

```text
frontend/web/
  Dockerfile
  index.html
  package.json
  vite.config.ts
  src/
    main.tsx
    app/                 路由与布局
    pages/               路由页面
    components/ui/       shadcn 组件
    components/          业务组件
    lib/api/             OpenAPI 客户端
    lib/auth/            cookie 协调与会话
    stores/              Zustand
    styles/              Geist token 与 Tailwind 入口
```

页面数据默认放在页面内。Zustand 只保存：

- 当前用户、角色、access token、hydrated 状态
- 进行中的上传队列和进度
- 主题等跨页 UI 偏好

开发时如果单独跑前端，Vite 把 `/api` 代理到 `http://127.0.0.1:8080`。完整栈仍由 Nginx 同源提供页面和 API。

## 7. 运行与发布

当前 Nginx 把非 API 流量转到 `web:4323`，Web 健康检查访问 `http://127.0.0.1:4323/`。重写后保持这个端口和探活方式。

- 生产镜像构建静态资源
- 运行时用只读、非 root 的静态文件服务监听 `4323`
- 未知路径回退到 `index.html`，保证 `/files`、`/s/:token` 可刷新
- 不使用 `vite preview` 作为生产服务器
- 前端继续同源访问 `/api/v1`，不引入 `API_BASE_URL`、Next rewrite 或独立网关

切换前，`frontend/cruip-landing` 仍是可运行旧应用。切换时一次性改这些权威入口：

- 根 `package.json` 的 build / test / lint / typecheck filter
- `pnpm-workspace.yaml` 仍是 `frontend/*`，因此旧目录必须在切换完成后删除，不能长期并列
- `infrastructure/docker-compose.core-dev.yml` 的 Web Dockerfile
- `.github/workflows/ci.yml`
- `scripts/smoke-core-e2e.sh`
- `scripts/verify-core-release-contract.sh`
- `scripts/test-core-dev-contract.sh`
- `scripts/test-core-cutover-contract.sh`
- `scripts/verify-doc-authority.mjs` 及测试
- `README.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CLAUDE.md`、`docs/manage-services.md`

`scripts/verify-nothing-ui-contract.mjs` 及其测试从质量门移除。新视觉以 Geist token 和页面行为测试为准，不再锁 Nothing UI 点阵背景和旧品牌禁词表。

## 8. 界面原则

- 中文产品文案，按钮写清动作，例如「发送验证码」「按池自动分配」
- 默认跟随系统浅色 / 深色，并允许手动切换
- 表格、空状态、错误状态、配额不足、上传失败都要有可见反馈
- 管理后台用单一导航，不再叠模板 Team Switcher
- 首页不承诺端到端加密、评论、全文检索或未提供的桌面客户端
- 关键流程满足键盘操作和可见焦点；图标按钮必须有可访问名称

## 9. 测试与完成条件

### 9.1 前端单测

用 Vite+ 的 Vitest 覆盖：

- cookie 写入串行化、刷新单飞、退出后旧 refresh 不能复活会话
- API 客户端的 401 刷新重放
- 上传分片、grant 头、取消和完成后的列表可见
- 仪表盘两个资源独立失败

不再用读取源码字符串的合同测试代替行为测试。

### 9.2 浏览器验收

Playwright 至少覆盖：

- 首页、登录页、下载中心可打开且无严重无障碍违规
- 管理员邮箱验证码登录后能看到概览、用户、存储、通知
- 登录用户能上传并下载自己的文件
- 分享链接能打开并在需要时提交密码

旧截图里的「写下你的第一笔」、Nothing UI 和 Next 路由文案全部替换。视觉快照如果保留，必须按新界面重录。

### 9.3 仓库门禁

切换完成后：

- `pnpm run build:all`、`typecheck`、`lint:all`、`test:all` 指向 `frontend/web`
- `./manage-services.sh quality` 通过
- `./manage-services.sh start` 后，`http://127.0.0.1:8080` 提供新前端
- 工作树不再包含 `frontend/cruip-landing`、`frontend/Homepage_sample.html`、`frontend/_templates`、`frontend/.eslintrc.json`

## 10. 实施顺序

1. 脚手架：`frontend/web`，接入 Vite+、React 19、Tailwind、shadcn/Radix、Zustand、Geist token、UI SDK 补充控件
2. 会话与 API 客户端
3. 登录、文件、上传、下载、分享
4. 公开首页与下载中心
5. 管理后台
6. 替换 Docker / Nginx 探活 / CI / 文档 / 质量门
7. 删除旧前端和 Nothing UI 合同

每一步都保持旧应用可运行，直到第 6 步切换权威路径。

## 11. 待确认

1. 产品范围按第 4 节执行：只做文件网盘和管理后台，不重做营销长页和文档站。
2. 组件分层按第 3.1 节执行：shadcn + Radix 做默认组件，UI SDK 只补 OTP / 文件选择 / Meter / Tree / Toast。
3. 新目录使用 `frontend/web`，切换完成后删除 `frontend/cruip-landing`。
