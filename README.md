# SEKAI / 00

Mikureina 长期维护、持续迭代的动漫主题个人网站。首页以明亮的「白昼动画杂志」作为世界入口，用个人简介、当前学习、世界地图、三位喜欢的角色频道与次元扭蛋帮助访客快速认识 Mikureina；详细内容沿「关于我、奇妙收藏馆、学习笔记、导航终端、日志」五条清晰路线展开。奇妙收藏馆把动画、游戏、手办、Fufu 毛绒与手柄收进同一座馆：动画分馆忠实整理 89 部已看作品，游戏分馆从本地 Steam 记录生成 146 条可维护的公开目录，手办分馆记录 16 件已经核对角色与作品出处的收藏，其中 6 件为初音未来，Fufu 分馆记录大 Fufu 与寅、卯、辰、巳、午五件生肖款，手柄分馆收录 Xbox 碳黑、Switch Pro、Switch 2 Pro 与八爪鱼 4 八重神子联名款，共计 261 条真实记录。重点不是堆砌功能，而是建立稳定的工程地基、鲜明但克制的视觉系统，以及可以安全扩展的内容边界。

## 在线入口

- [访问 SEKAI / 00](https://miku-qaq.github.io/sekai-zero/)
- [查看公开源码](https://github.com/miku-qaq/sekai-zero)

## 技术路线

- **TypeScript**：公开接口和内容模型都有静态类型，降低长期修改时的回归风险。
- **React 19 + Vinext**：使用组件化 UI 与 App Router 结构；馆内入口由 `next/link` 提供客户端导航，同时输出 Cloudflare Worker 兼容产物。
- **Tailwind CSS 4 + CSS design tokens**：Tailwind 负责构建管线，站点自己的颜色、间距与主题通过可维护的 CSS 变量表达。
- **Node.js 22 + npm**：Windows 与 macOS 使用同一套锁文件和脚本。
- **GitHub Actions**：每个提交自动执行格式、Lint、类型、构建与服务端渲染检查。

> 项目使用 Vinext 1.4 和 React 19.3。Worker 和 GitHub Pages 使用同一份锁文件，分别验证服务端渲染和静态导出。

## 本地开发

要求 Node.js `>=22.14.0`，推荐使用仓库内 `.nvmrc` / `.node-version` 指定的版本。

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run doctor
npm run dev
```

访问终端中显示的本地地址。常用命令：

```bash
npm run format       # 自动格式化
npm run lint         # 代码规范与可访问性检查
npm run typecheck    # TypeScript 静态检查
npm audit            # 核对锁文件中的生产与开发依赖
npm test             # 构建并验证服务端输出
npm run build:pages  # 生成 GitHub Pages 静态产物
npm run test:pages   # 验证全部静态页面、路由与资源路径
npm run sync:anime   # 按已核对的 Bangumi 条目同步并压缩动画封面
npm run sync:games   # 从本机 Steam 缓存生成游戏目录并压缩已有封面
npm run doctor       # 核对当前电脑的 Node、npm、Git 与仓库边界
npm run check        # 提交前完整质量门禁
npm run check:pages  # 用真实项目子路径构建并验证 GitHub Pages
```

Windows PowerShell 如果因本机执行策略拦截 `npm.ps1`，请使用 `npm.cmd run dev`；不要为了运行本项目降低系统安全策略。

准备换到 Mac 时，请直接从 GitHub 克隆，不要复制 Windows 工作目录。完整的首次安装、GitHub 登录、双设备切换和可选 Steam 同步步骤见 [macOS 开发接管指南](docs/MACOS_SETUP.md)。

新增已看动画时，在 `content/anime-source.json` 追加唯一 ID、本人提供的标题和核对后的 Bangumi 条目 ID，再运行 `npm run sync:anime`。受限 Windows 网络若无法让 Node 直接下载，可运行 `scripts/sync-anime-covers.ps1`；它与 macOS 使用的主脚本生成同一份内容和本地 WebP 资源。页面只展示一个资料条目正式名称，不显示别名。

游戏目录由 `scripts/sync-steam-library.mjs` 从本机 Steam 客户端缓存生成。脚本会自动探测 Windows 与 macOS 的常见安装位置；非默认安装可以运行 `npm run sync:games -- --steam-dir "<Steam 目录>"`，也可以设置 `STEAM_DIR`。存在多个本地用户缓存时，用 `--steam-user <数字目录名>` 或 `STEAM_USER_ID` 明确选择，不删除其他用户数据。脚本先在忽略目录中生成并校验完整目录与封面，缺少本地封面时复用已公开版本，并默认拒绝删除既有条目；确需删除时必须在核对后显式传入 `--allow-removals`。可恢复事务完整提交后公开快照才会变化，清理备份失败也不会撤销新快照；独立进程锁会拒绝并发同步，避免两次恢复互相破坏。当前目录包含 146 条有正向游玩记录的 Steam 游戏，其中 146 条拥有可用的本地 WebP 封面（104 张原缓存与 42 张官方补图）；Steamworks 测试应用不会进入收藏。生成结果只保留公开作品名、Steam App ID、平台、封面路径与商店入口，不写入账号标识、游玩时长、最近上线或授权信息。

实体收藏的两张截图去重后共有 17 条原始记录：16 件手办与 1 件大 Fufu。大 Fufu 迁入独立分馆后仍保留原始 `figure-003` 编号，其余手办也不因分类变化而重新编号。手办分馆已经完成 16 / 16 件角色与作品出处核对，其中 6 件为初音未来；现已按截图与商品页匹配 16 款商品图、款式名与厂商，确认的比例逐项登记，截图中的价格、订单、购买日期和第三方 App 界面不会公开。

Fufu 分馆另外记录寅、卯、辰、巳、午五件生肖款。六件 Fufu 的正式商品名均以对应 SEGA 商品页为准，并逐字保留官方原文的空格、半角或全角括号与 `LL` / `ＬＬ`，不为了视觉统一擅自改写标点。生肖数量、首尾年份与时间线都从 `content/fufu.ts` 的实际记录派生，未来新增生肖不需要同步修改页面里的固定数字。Fufu 已补入六款 SEGA 官方商品图并注明非本人实拍；手办也已补齐 16 款对应图片，并提供大图查看、款式与厂商搜索。本人照片在加入 `public/figures/` 或 `public/fufu/` 前记录来源、替代文本与优化规格。

手柄分馆的数据维护在 `content/controllers.ts`，当前收录 4 只。Xbox 型号与颜色由本人确认为 Series X|S 标准款碳黑；NS Pro 1 / 2 分别使用 Nintendo Switch Pro 与 Switch 2 Pro 的标准款资料。八爪鱼 4 只记录八重神子联名手柄，不推断是否拥有礼盒、底座或其他配件。图片均保存为本地 WebP，标注非本人实拍；来源统一登记在 `content/collection-image-sources.json`。

`/collections/` 是五类收藏唯一的顶层公开入口，并继续连接 `/collections/anime/`、`/collections/games/`、`/collections/figures/`、`/collections/fufu/` 与 `/collections/controllers/` 五个馆内子路由。自 EP.016 起，总馆与分馆入口统一使用 `next/link`：在浏览器脚本可用时，切换动画、游戏、手办、Fufu 与手柄 不再触发整页刷新，分馆之间切换还会保持当前浏览位置；每个分馆仍拥有独立 URL，可直接分享并支持浏览器前进、后退。链接继续渲染为标准 `<a href>`，因此关闭 JavaScript 时可以普通跳转，GitHub Pages 的静态导出也不依赖单页状态。原 `/anime/` 与 `/games/` 继续作为旧书签兼容地址存在，但不再进入顶层导航；它们通过 `noindex` 与 canonical 元数据分别把搜索索引统一到对应的新分馆。

EP.017 完成手办目录核对与页面重整：访客可以按角色或作品搜索，并在全部、初音未来与其他角色之间筛选；每张卡继续显示稳定的原始记录编号，不会因为第 003 号大 Fufu 迁馆而错位。本轮根据重新提供的原图与精确商品页补全资料与配图，并修正第 007 号为《主播女孩重度依赖》的超天酱；收藏总数不变。

EP.018 为开学后的 Mac 开发准备迁移护栏：新电脑从 GitHub 全新克隆后可运行 `npm run doctor` 核对版本、Git、依赖、换行与版本库边界；Windows/macOS 冒烟构建进入 Pull Request 门禁，Steam 同步也改为完整生成、校验并备份后再替换，避免换机时因本地缓存差异破坏已公开的收藏目录。

## 每周更新方式

1. 从 `main` 创建 `codex/feat-主题` 或 `feat/主题` 短分支。
2. 身份、文案、动画、游戏、手办与 Fufu 清单、学习内容和导航终端收藏优先修改 `content/`；每一话统一登记在 `content/releases.ts`，当前学习与兴趣信号维护在 `content/now.ts`，页面组合放在 `app/`。
3. 完成一个可验证的小目标，在世界线日志中记录对访客有意义的变化，并按需更新路线图或架构决定。
4. 运行 `npm run check`，通过后再提交 Pull Request。
5. 使用 Conventional Commits，例如 `feat: expand study notes`。

## 公开部署

项目保留两条相互隔离的发布路径：

- **Sites / Cloudflare Worker**：保留未来登录、数据库和服务端能力。
- **GitHub Pages**：当前公开首页的静态备用入口，避免服务端安全层阻断访问。

公开仓库已经使用 **GitHub Actions** 作为 Pages 发布源。`main` 更新会由 `.github/workflows/pages.yml` 自动读取仓库子路径、构建并整理 `dist/pages`、验证资源地址后发布；不要手工维护 `gh-pages` 分支。

目录边界、部署约束与未来扩展方式见 [架构说明](docs/ARCHITECTURE.md)，计划见 [项目路线图](docs/ROADMAP.md)。

## 素材与隐私

动漫角色相关内容只使用自制、生成、获得授权或有明确资料来源的素材，并记录来源。当前主视觉采用原创角色群像，以色彩和人物原型回应站点兴趣，不复制官方立绘、官方服装或 Logo；奇妙收藏馆的动画封面来自已核对的公开作品条目，游戏封面来自站点所有者本机的 Steam 客户端缓存与官方 CDN，版权均归各作品权利方。Steam 同步遵循最小披露，不公开账号、时长、最近上线或授权信息；实体收藏核对截图不作为公开素材，价格、日期、订单和第三方 App 界面不会进入站点。Fufu 正式商品名与图片引用 SEGA 公开商品资料；手办图片来自对应厂商或商品资料页，均注明非本人实拍。逐图来源登记在 `content/collection-image-sources.json`。完整登记见 `docs/ASSETS.md`。公开个人资料、联系方式和统计能力必须经过站点所有者确认。

本仓库当前不声明开源许可证；除非后续明确授权，否则保留全部权利。

收藏馆的五个分馆统一使用 `app/collections/layout.tsx` 的紧凑页头与标题层级，保留原有浅色杂志风和深色主题。手机端导航与筛选减少纵向占用；动画、游戏保留每批 24 条的渐进加载；游戏的待补平台信息移至目录之后，Fufu 年份可直接跳到对应藏品，长目录可快捷回到顶部。

## MIKU AI Infra Lab

本地启动后打开 `/infra/` 进入教学中心。课程、分步模拟、实验源码和论文索引独立于 `/study/` 的个人笔记。模块范围、内容维护方式、验证命令和后续建设计划见 [教学中心维护文档](docs/INFRA-LAB.md)。
