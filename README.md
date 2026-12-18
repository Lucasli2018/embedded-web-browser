# 内嵌网页浏览器（Cloudflare Pages）

一个部署在 Cloudflare Pages 上的网页浏览器：输入网址，在当前页面内查看目标网站内容。

## 原理

纯前端无法直接加载任意网站（CORS + `X-Frame-Options` + CSP 限制）。本方案分三层：

1. `functions/api/proxy.js` — Cloudflare Pages Function 作为服务端代理，抓取目标网页，剥离 `X-Frame-Options` / CSP，注入 `<base>` 标签与防跳出脚本。
2. `sw.js` — Service Worker 拦截内嵌页面发出的所有子资源请求（图片、脚本、样式、接口），统一改写到代理，解决相对路径与跨域问题。
3. `index.html` / `app.js` — 浏览器外壳：地址栏、前进/后退/刷新、历史记录、加载状态。

## 部署

1. 在 Cloudflare Pages 新建项目，连接本仓库。
2. 构建配置：
   - Framework preset: **None**
   - Build command: **留空**
   - Build output directory: `/`
   - Functions directory: `functions`（默认）
3. 保存并部署。访问分配的 `*.pages.dev` 域名即可使用。

无需构建步骤，纯静态文件 + Pages Functions。

## 本地开发

零依赖预览（需 Node.js 18+）：

```bash
node test/dev-server.mjs
# 打开 http://localhost:8788
```

该脚本用原生 Node 模拟 Pages Function，无需安装任何包。

也可用官方 CLI（更贴近线上行为）：

```bash
npm install -g wrangler
wrangler pages dev . --compatibility-date=2024-01-01
```

Service Worker 需要 localhost 或 HTTPS 才能生效。首次打开会自动刷新一次以激活 Service Worker。

## 限制

- 目标站点自身的登录态、验证码、反爬策略无法绕过。
- WebSocket 连接不受 Service Worker 拦截，实时类站点可能不完整。
- 这是一个**开放代理**：任何人都可通过你的 Pages 域名代理请求。生产环境建议加 Cloudflare Access 或速率限制，避免被滥用。

## 文件

| 文件 | 作用 |
| --- | --- |
| `index.html` | 浏览器 UI |
| `styles.css` | 样式 |
| `app.js` | 地址栏 / 历史 / 导航逻辑 |
| `sw.js` | 子资源请求重写 |
| `functions/api/proxy.js` | 边缘代理函数 |
