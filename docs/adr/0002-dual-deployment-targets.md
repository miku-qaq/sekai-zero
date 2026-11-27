# ADR 0002：Sites 与 GitHub Pages 双目标发布

- 状态：已接受
- 日期：2026-08-09

## 背景

Sites 提供 Worker、D1 和 R2 的长期扩展空间，但当前公开 `chatgpt.site` 地址会在部分网络环境触发 Cloudflare 安全拦截。站点所有者同时决定使用公开 GitHub 仓库。

## 决定

保留 Sites 作为动态部署目标，并增加 GitHub Pages 静态目标。两者共用页面、内容与样式，只在构建入口处分流：

- 默认构建加载 Vinext、Sites 打包插件和 Cloudflare 插件。
- 两个目标都生成按内容命名的教材搜索索引。Pages 启用 `output: "export"`、仓库路径前缀和静态 metadata。
- GitHub Actions 只发布整理后的 `dist/pages`，不上传 Worker、数据库配置或构建缓存。

## 后果

当前多页面网站可以通过 Pages 获得纯静态公开入口，也能继续在 Sites 迭代。任何新增的服务端功能必须明确提供静态降级，或仅在动态目标开放。两个目标都需要独立契约测试，避免某一条发布路径长期失修。

升级到 Vinext 1.4.7 后，Pages 直接使用 `basePath` 和 `trailingSlash`。框架在仓库前缀目录内生成每条路由的 `index.html` 和用于客户端导航的 `index.txt`。打包脚本将此前缀目录挂到 Pages 发布根，同时保留根级 404、构建资源与旧版 `.html` 书签。原有 `sitePath()` 继续负责普通锚点及 public 资源。静态测试核对 HTML、导航数据和文件位置，浏览器验收通过收藏馆跳转与后退验证同一文档中的客户端导航。
