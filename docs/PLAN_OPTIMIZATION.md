# 前端页面优化方案与实施计划

> 对象：`index.html`（Vue 3 + Tailwind CDN 单页）及其内容加载链路。
> 状态标记：`[ ]` 待办 · `[x]` 已完成 · `[~]` 暂缓 / 需确认。
> 原则：不引入打包器与包管理器（见 AGENTS.md），改动保持静态站点可直接部署。
>
> **实施记录（2026-12-20）**：阶段一、二、三全部代码任务完成；剩余「部署后人工验证清单」需维护者在浏览器中确认。

## 阶段一：P0 修复（功能 Bug 与体验硬伤）

- [x] 1.1 修复纪念日倒计时跨日卡死
    - 问题：`sortedAnniversaries` computed 仅依赖 `anniversaries`，`buildNextOccurrence` 内的 `new Date()` 非响应式，跨过纪念日 0 点后 computed 不重算，倒计时停在 0；跨年同理。
    - 方案：新增 `nowTick` ref，`tick()` 每秒更新，作为 computed 依赖传入 `buildNextOccurrence(date, now)`。
    - 验证：node 单测 5 例通过（未到/已过/跨年/当天 0 点滚动/tick 推进滚动）。
- [x] 1.2 图片懒加载与渲染属性
    - 精彩瞬间卡片 `<img>` 增加 `loading="lazy"`、`decoding="async"`。
- [x] 1.3 压缩超大图片（PIL，原地重压缩，文件名不变）
    - `1000098715.jpg`：2615 KB → 126 KB（1200×900，q80）
    - `1000099236.jpg`：3293 KB → 169 KB（1200×900，q80）
    - `日本.jpg`：304 KB → 156 KB（800×1067，q78）
    - `p1.jpg`：137 KB → 45 KB、`p2.jpg`：116 KB → 46 KB（480×480，q82）
    - 合计约 6.6 MB → 0.6 MB。
- [x] 1.4 时间线移动端响应式
    - `md:` 以下：竖线 `left-4` + 卡片 `ml-10` 全宽；`md:` 以上：竖线居中 + 卡片 `w-5/12` 左右交替。
- [x] 1.5 错误提示友好化
    - 访客看到友好文案（"内容暂时无法加载，请稍后刷新重试"），原始错误收进 `<details>` 折叠块并输出 `console.error`。
- [x] 1.6 移动端导航
    - 新增汉堡按钮 + 下拉面板（Vue `mobileMenuOpen` 状态，`aria-expanded`），点击锚点后收起。

## 阶段二：性能优化

- [x] 2.1 内容请求缓存策略
    - 所有 `fetch` 的 `cache: "no-store"` 改为 `"no-cache"`（协商缓存，未变更时 304）。
- [x] 2.2 内容清单 manifest（降低 GitHub API 依赖）
    - 新增 `content/collections.json`：两个集合（memories / timeline_events）的文件名列表。
    - `listCollectionEntries` 读取顺序：本地目录列表（预览）→ manifest → GitHub Contents API → 本地目录列表。
    - 新增 GitHub Action `.github/workflows/content-manifest.yml`：`content/memories|timeline_events` 变更时自动重新生成并提交（`[skip ci]` 防循环）。
- [x] 2.3 CDN 锁版本与预热
    - Vue：`unpkg vue@3` → `cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.global.prod.js`（HTTP 200 验证）。
    - Tailwind：`cdn.tailwindcss.com` → `cdn.tailwindcss.com/3.4.17`（HTTP 200 验证）。
    - 增加 `<link rel="preconnect">`（fonts.googleapis / fonts.gstatic / cdn.jsdelivr.net）。
- [x] 2.4 字体加载优化
    - Google Fonts 由 `<style>` 内 `@import` 改为 `<link rel="stylesheet">`（消除串行阻塞）。
    - `body` / `.title-font` 字体族补充中文回退（PingFang SC / Hiragino Sans GB / Microsoft YaHei）。
- [x] 2.5 移除 Font Awesome
    - 页面 3 类图标（heart / calendar / warning）+ 菜单图标全部改为内联 SVG，删除 FA 全量 CSS + webfont。
- [x] 2.6 每秒 tick 开销
    - `Intl.DateTimeFormat` 实例模块级缓存（`longDateFormatter` / `shortDateFormatter`）。
    - `document.hidden` 时暂停定时器，`visibilitychange` 恢复并立即 tick；`onBeforeUnmount` 清理监听。
- [x] 2.7 在一起时长语义修正
    - 原实现 `hours/minutes/seconds` 显示当前钟表时间；改为「Y M D 锚定后的真实余数」（`now - anchor`）。
    - node 单测通过：常规 / 借位边界 / 起点当天 3 例。
    - 如需保留原「当前时间」语义，回退 `calculateTogetherTime` 中 anchor 段即可。
- [x] 2.8 新增上传图片自动压缩 Action
    - `.github/workflows/compress-images.yml`：push 到 `content/images/**` 时，>400 KB 的 jpg/png 用 ImageMagick 压缩（最长边 1600、质量 82），有变化才提交（`[skip ci]`）。
    - 防止 CMS 上传大图后问题复发。

## 阶段三：质量与工程化

- [x] 3.1 文件拆分（AGENTS.md 约定）
    - 内联 `<style>` → `styles/main.css`；内联 `<script>` → `scripts/main.js`；`index.html` 仅保留结构与引用。
- [x] 3.2 SEO / 社交分享
    - 增加 `meta description`、Open Graph（title/description/image/url）、Twitter Card、`theme-color`。
- [x] 3.3 可访问性
    - 时长切换 `div` 补 `role="button"`、`tabindex="0"`、`aria-label`、Enter/Space 键盘事件。
    - `prefers-reduced-motion` 下停用 heartbeat / fade-in / hover 动画与平滑滚动。
    - 锚点 `scroll-padding-top: 4.5rem`，避免被 sticky 导航遮挡。
- [x] 3.4 死代码清理
    - 移除注释掉的页脚社交、时间线红点、提示文案等死代码；三个新文件均无 BOM。
- [x] 3.5 本地验证
    - `node --check scripts/main.js` 通过；时间逻辑 node 单测 8 例全部通过。
    - `python -m http.server` 冒烟：index / styles / scripts / collections.json / site.json / 目录列表 / 图片全部 200。
    - 三个 YAML（两个 workflow + admin/config.yml）解析通过。

## 待确认 / 暂缓

- [~] `analysis.html`（50 KB，未跟踪）：提交则会随 Pages 发布。保留发布 / 加 `.gitignore` / 删除，需维护者决定。
- [~] 导航「登录 CMS」按钮对所有访客可见：双人站默认保留，如需隐藏可移到页脚。
- [~] `contentRepo` 硬编码在脚本中：可并入 `site.json`，涉及 CMS 配置改动，暂缓。
- [~] Markdown frontmatter 解析器较朴素（值含冒号 / 多行时会出错）：当前 CMS 模板可控，出现实际案例再增强。
- [~] 中文文件名 URL（如 `日本.jpg`）：依赖浏览器自动编码，长期建议 CMS slug ASCII 化。

## 部署后人工验证清单

- [ ] 提交并推送后，桌面 / 移动宽度下四个区块布局正常，移动端汉堡菜单可用。
- [ ] 倒计时跨 0 点后正常进入下一年（可临时把纪念日改为昨天验证）。
- [ ] 精彩瞬间图片明显变小，滚动到视口才加载（Network 面板确认 lazy）。
- [ ] 二次访问命中 304 / manifest 生效，Network 请求数下降。
- [ ] CMS 新增一条 memories / timeline 后，`collections.json` 由 Action 自动更新，页面出现新内容。
- [ ] CMS 上传一张 >400 KB 图片，确认 Action 自动压缩。