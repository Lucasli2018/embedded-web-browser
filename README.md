# 内嵌网页浏览器（Cloudflare Pages）

部署在 Cloudflare Pages 上的网页浏览器：输入网址或关键词，在当前页面内查看内容。

## 功能

- 多标签页：每个标签独立 iframe 与浏览历史，可新增 / 关闭 / 拖拽排序
- 地址栏：输入网址直接访问；输入关键词自动用 Bing 搜索
- 页内查找（`Ctrl+F`）、页面缩放（`Ctrl +/-/0`）
- 浏览历史侧栏：列出当前标签访问记录，点击跳转
- 书签栏：一键收藏当前页，右键移除，本地持久化
- 表单提交：支持站内搜索、登录等 POST 请求
- 深浅主题切换、全屏模式
- 前进 / 后退 / 刷新 / 主页，加载进度与状态指示
- 快捷键：`Ctrl+L` 地址栏、`Ctrl+T` 新标签、`Ctrl+W` 关标签、`Ctrl+F` 查找、`F5` 刷新、`Alt+←/→` 前进后退

## 原理

纯前端无法直接加载任意网站（CORS + `X-Frame-Options` + CSP 限制）。本方案分三层：

1. `functions/api/proxy.js` — Cloudflare Pages Function 服务端代理，抓取目标网页，剥离 `X-Frame-Options` / CSP，注入 `<base>` 标签与防跳出脚本；支持 GET/POST 等方法转发。
2. `sw.js` — Service Worker 拦截内嵌页面发出的所有子资源请求（图片、脚本、样式、接口、表单提交），统一改写到代理，解决相对路径与跨域问题。
3. `index.html` / `styles.css` / `app.js` — 浏览器外壳：标签管理、地址栏、书签、主题、导航逻辑。

## 部署

1. 在 Cloudflare Pages 新建项目，连接本仓库。
2. 构建配置：
   - Framework preset: **None**
   - Build command: **留空**
   - Build output directory: `/`
   - Functions directory: `functions`（默认）
3. 保存并部署。访问分配的 `*.pages.dev` 域名即可使用。

仓库已包含 `wrangler.toml`（指定 output 目录）与 `_headers`（基础安全响应头）。无需构建步骤，纯静态文件 + Pages Functions。

> 用「发布小工具 Publish Kit」部署时，**输出目录留空即可**（不要填 `dist` / `build`）。`wrangler.toml` 已声明 `pages_build_output_dir = "."`，发布工具会据此校正。项目带 `functions/`，发布工具会自动改走 wrangler（优先项目本地安装，其次全局命令，最后 `npx -y wrangler` 回退）。

> 也可手动部署：`npx wrangler pages deploy . --project-name=embedded-web-browser`。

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

- 目标站点自身的登录态、验证码、反爬策略无法绕过。Google 等站点对 Cloudflare 边缘 IP 有风控，命中时工具会显示友好提示并推荐 Bing 搜索（这类 IP 级限制无法从代理侧绕过）。
- 代理已补齐现代 Chrome 的 User-Agent 与 Client Hints，尽量降低被判定为机器人的概率。
- WebSocket 连接不受 Service Worker 拦截，实时类站点可能不完整。
- 书签与主题存在浏览器 localStorage，不跨设备同步。
- 这是一个**开放代理**：任何人都可通过你的 Pages 域名代理请求。生产环境建议加 Cloudflare Access 或速率限制，避免被滥用。

## 文件

| 文件 | 作用 |
| --- | --- |
| `index.html` | 浏览器 UI 结构 |
| `styles.css` | 现代浅色 / 深色主题样式 |
| `app.js` | 多标签 / 搜索 / 书签 / 主题 / 查找 / 缩放 / 历史逻辑 |
| `sw.js` | 子资源与表单请求重写 |
| `wrangler.toml` | Cloudflare Pages 部署配置 |
| `_headers` | 静态资源安全响应头 |
| `functions/api/proxy.js` | 边缘代理函数 |
| `test/dev-server.mjs` | 零依赖本地预览服务器 |
| `test/proxy.test.mjs` | 代理函数单测 |
