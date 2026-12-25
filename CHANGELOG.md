# Changelog

## [0.2.6]

Please update before editing on the wall: in 0.2.0 to 0.2.5, saving a film or show with empty fields could remove a line of its record.

### 修复

- Editing on the wall changes only the lines of the fields you changed. Empty fields no longer swallow the next line, and English records are stored as well.
- Adding a film or show keeps everything else in the year file: text above the records, sections of your own, and Windows line ends.
- A change that arrives from another device while you edit is kept. If a save fails, the dialog comes back with what you typed.
- A section of your own below a record is no longer taken for its review, whatever the size of its heading.
- A review that would not come back whole is refused before it is saved, and the text stays in the dialog: a heading right below a line of dashes, or the heading of the watch record.
- Switching tabs quickly always shows the last tab you chose, and a title with two pairs of brackets is shown whole.
- Adding a game or book leaves the other entries of the JSON file as they were written.
- "Today" is the day where you are, not in London.
- Cards show a dash instead of 0.0 when there is no score, and hours played for games. The current tab is easy to see in the dark theme.

## [0.2.5] - 2026-08-24

### 新增

- Keep the search icon for searching existing records in the current card-wall tab.
- Expand the add-record menu with manual game and book record creation.
- Persist manually created game and book records to the configured JSON files with an added timestamp.

## [0.2.4] - 2026-08-24

### 新增

- Add added-date sorting to the card wall, including newest-first and oldest-first options.
- Add a card-wall "Add new record" menu for movie and TV show records.
- Read common added/created/record date fields from game and book JSON records, with a source-note creation-time fallback.

## [0.2.3] - 2026-07-27

### 新增

- Version bump for the next release.

## [0.2.2] - 2026-07-26

### 新增

- Add a first-run onboarding empty state for unconfigured media libraries.
- Add a one-click default Media library scaffold for movie, game, and book paths.
- Add English MovieLog parsing support for year files, section headers, and bilingual field labels.

## [0.2.1] - 2026-07-26

### 新增

- Add a Card wall icon setting with a curated set of Obsidian/Lucide icon options.
- Update the ribbon and MediaLog view icon from the selected setting.

## [0.2.0] - 2026-07-26

### 新增

- Add a card-wall search action for creating new movie records directly from TMDB.
- Add click-to-edit interactions for movie, TV, and anime cards.
- Support editing watch status, watched date, rating, platform, and review from the card wall.

## [0.1.1] - 2026-07-26

### 新增

- Add common interface language options: Traditional Chinese, Japanese, Korean, Spanish, French, German, and Brazilian Portuguese.
- Add automatic Obsidian locale detection for the new UI languages.
- Add localized onboarding/status labels for the expanded language set, with English fallback for incomplete strings.

### 修复

- Fix `version-bump.mjs` so each plugin version is written to `versions.json` even when it shares the same `minAppVersion`.

## [0.1.0] - 2026-07-25

### 新增

- Fork MovieLog as MediaLog with an independent plugin ID.
- Add top-level tabs for 影视, 游戏, and 书籍.
- Add JSON-backed game and book card wall data sources.
- Add mode-aware filters for year, category/platform/type, status, and sorting.
- Add game playtime display and book published-date display.
- Add interface i18n for Simplified Chinese and English.

## [0.8.3] - 2026-06-13

### 修复

- 修正 `minAppVersion` 从 `1.6.0` 升级至 `1.7.2`，`workspace.revealLeaf()` 返回 `Promise<void>` 是 1.7.2 才引入的 API，修复 `obsidianmd/no-unsupported-api` 报错

## [0.8.2] - 2026-06-13

### 修复

- 修正 `minAppVersion` 从 `1.5.0` 升级至 `1.6.0`，`revealLeaf` 实际需要 1.6.0+

## [0.8.1] - 2026-06-13

### 修复

- 修复 `minAppVersion` 声明为 `0.15.0` 但使用了 `revealLeaf`、`openLinkText` 等较新 API 的问题，升级至 `1.5.0`
- 修复多处 Promise 未 await 的警告（`activateCardWall`、`saveData`、`revealLeaf`）
- 修复 async 回调传入期望 void 返回值的参数导致的类型警告
- 修复 `loadData()` 和 `response.json` 的 unsafe `any` 赋值警告
- 修复 `setTimeout`/`clearTimeout` 未使用 `window.` 前缀的 popout 窗口兼容性警告
- ESLint 配置新增 `.opencode/` 忽略规则，消除无关文件误报

## [0.8.0] - 2026-06-13

### 新增

- 海报本地缓存功能，支持将 TMDB 海报下载到本地 `_posters` 目录，避免每次加载都请求远程图片
- 设置面板新增"启用海报缓存"开关
- TMDB API 内存缓存 + data.json 持久化，减少重复 API 请求
- `writingPaths` 机制：插件自身写入文件时跳过 `modify`/`create` 事件监听，避免无限刷新
- 海报加载失败时的 fallback 显示，附带 TMDB 链接

### 修复

- 添加电影记录后海报墙不自动刷新的问题（缺少 `vault.on('create')` 事件监听）
- 本地海报文件不存在时海报墙显示"海报加载失败"的问题
- `resolveLocalPosterUrl` 在文件缺失时返回无效路径导致 `<img>` 加载失败
- `updateYearFileStats` 中无效的递减分支

### 优化

- 卡片墙刷新增加 300ms 防抖，避免频繁渲染
- 年份文件按 mtime 缓存 + 并行读取，大幅提升海报墙加载性能
- `doRefresh` 拆分为 `loadAllRecords` + `renderFilteredView`，数据加载与渲染分离
- `loadAllRecords` 中每个文件包裹 try/catch，单个文件损坏不影响整体
- `refreshCards` 使用 `.catch()` 替代 `void`，异常不再静默丢失
- 新增 `reportError` 工具函数统一错误处理，替代纯 `Notice` 的 catch 块
- 开源协议更换为 MIT
- Node.js 版本升级到 24.x

## [0.7.0] - 2026-06-13

- 海报墙年份筛选功能
- 竖向布局适配（窄面板自动切换）
- 排序功能（按观看日期/标题/评分/上映日期）
- 电影/剧集独立记录文件
- 观看状态追踪（计划/正在/已看完/已弃剧）
- 个人评分与观后感
