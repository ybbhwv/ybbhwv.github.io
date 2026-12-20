# Sveltia CMS 使用说明

## 目录说明
- `admin/index.html`：Sveltia CMS 后台入口
- `admin/config.yml`：CMS 集合、字段与媒体目录配置
- `content/site.json`：站点基础信息
- `content/start.json`：开始在一起的日期
- `content/anniversary.json`：纪念日列表
- `content/memories/`：精彩瞬间 markdown 内容目录
- `content/timeline_events/`：时间线 markdown 内容目录
- `content/images/`：页面与 CMS 使用的图片资源目录

## 本地预览
1. 在仓库根目录运行 `python -m http.server 8000`
2. 访问 `http://localhost:8000/` 查看页面
3. 访问 `http://localhost:8000/admin/` 打开 CMS（本地后台与线上一致，直连 GitHub 后端，登录需经 Cloudflare Worker，需要联网）

## CMS 配置
- `admin/index.html` 中的 Sveltia CMS 脚本已固定版本（当前为 `@sveltia/cms@5.13.0`），升级时显式修改版本号，避免跟随 CDN 最新版漂移；加载采用多 CDN 候选（jsDelivr → unpkg → jsdmirror 国内镜像，三源产物字节一致，已用 md5 验证），升级时三个 URL 与 `EXPECTED_SCRIPT_KB` 文件大小常量需同步修改
- 主脚本通过 XHR 取回后 `eval` 执行（被视为同源），错误可携带完整消息与堆栈，避免跨域脚本被屏蔽成笼统的 "Script error."：
  - 加载页实时显示当前源、已接收字节数/总大小与速度；单个源 20 秒无下载进度（停滞）或总时长超 120 秒即自动切换下一源；全部失败后回退为带 `crossorigin="anonymous"` 的 script 标签注入，仍失败则显示带「重试」按钮的提示页
  - **关键**：产物尾部的自动初始化条件是 `document.currentScript || script[src$="/sveltia-cms.js"]` 标签；XHR+eval 路径下两者均不成立（实测异步回调中 eval 的 `document.currentScript` 为 null），产物不会自动初始化，因此 eval 成功后必须显式调用 `window.initCMS()`（内部幂等，重复调用无副作用）——缺少该调用是页面长期停留在加载提示的根因
  - 下载完成后显示「正在初始化 CMS…」阶段提示；初始化阶段捕获 `console.error/warn` 输出（Via 等无控制台环境下 Svelte 的静默拒绝只能靠它暴露）；60 秒后 body 仍只有提示页（CMS 未挂载）则显示含捕获输出的「CMS 未启动」诊断页
- `admin/index.html` 内置两层兼容处理，使 Chrome 98+ 的老内核（如 MiuiBrowser 的 Chrome 109）也能运行 Sveltia CMS 5.x：
  - **源码补丁**：eval 前改写打包产物中三处正则 `v` 标志（unicodeSets，Chrome 112+）为等价的 `u` 写法（slug 不安全字符、搜索重音、西里尔重音），并通用处理 `new RegExp(变量, \`gv\`)` 形式的派生构造；替换未命中时控制台告警并暴露真实错误。升级 Sveltia 版本后若模式文本变化，需同步更新补丁
  - **API polyfill**：`Array.prototype.toSorted/toSpliced/with`、`Map.groupBy`、`Set` 集合运算方法（intersection/union/difference 等）、`URL.canParse`、`Promise.withResolvers`、`RegExp.escape`、`String.prototype.toWellFormed`、`AbortSignal.any`、`Uint8Array` base64/hex 转换、Iterator helpers、`Symbol.dispose`；缺失时 Sveltia 会静默拒绝启动或在保存/上传/引用校验等核心路径报错
  - 注：旧版 0.273.0（npm 上 0.x 与 5.x 之间无其他大版本）同样依赖 v 标志正则与上述新 API，降级并不能规避 Chrome 109 兼容性问题
- Sveltia CMS 5.x 要求 iOS 15.4+ / Chrome 98+ 及以上的浏览器内核；`admin/index.html` 内置 ES5 兼容性检测：语法或运行时 API 任一缺失、或 UA 内核版本低于 98 时显示提示页（附 User-Agent 便于排查）且不再加载主脚本；主脚本加载失败或初始化报错时也会显示提示页而非静默崩溃
- 早期文档中的 `local_backend: true` 与 `npx decap-server` 是 Decap CMS 时代的用法：Sveltia 5.x 会忽略 `local_backend`（仅在控制台告警），当前 `config.yml` 未设置该选项，本地与线上均直连 GitHub 后端，保存即提交到 `main` 分支
- `admin/config.yml` 中的 `backend.repo` 会被前端用作 GitHub API 回退读取目录的仓库信息，因此线上仓库应保持公开可读

## 内容编辑规则
- 所有日期统一保存为 `YYYY-MM-DD`
- 纪念日字段：`name`、`date`
- 精彩瞬间 frontmatter 字段：`title`、`date`、`image`，正文作为 `description`
- 时间线 frontmatter 字段：`title`、`date`，正文作为 `description`
- `memories` 与 `timeline_events` 文件名格式为 `年月日时分秒-标题`，前端会按日期升序渲染
- 图片统一保存在 `content/images/`

## 发布前检查
1. 确认 `content/memories/` 和 `content/timeline_events/` 下 markdown frontmatter 合法
2. 确认首页、纪念日、相册、时间线均能正常渲染
3. 确认 `登录 CMS` 链接指向 `admin/`
4. 本地测试时确认 `python -m http.server 8000` 与 `npx decap-server` 同时运行

## 回滚方式
- 内容回滚：使用 Git 恢复 `content/` 目录对应历史版本
- CMS 配置回滚：恢复 `admin/config.yml` 和 `admin/index.html`
- 页面回滚：恢复 `index.html`

