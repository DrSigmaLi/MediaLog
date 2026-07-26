# MediaLog

MediaLog 是一个 Obsidian 插件，用来在同一个卡片墙中记录和浏览影视、游戏、书籍。

本项目基于 [MovieLog](https://github.com/zzditto/MovieLog) 修改开发。原项目作者为 tinazz / zzditto，采用 MIT License。

## 当前状态

这是一个 Beta fork。影视记录流程继承自 MovieLog；游戏和书籍标签页读取由导入/同步脚本生成的结构化 JSON 数据。

## 功能

- 影视：继承 MovieLog 的 TMDB 搜索、记录生成、卡片墙
- 顶层标签页：影视 / 游戏 / 书籍
- 每个模式都有独立的年份、分类/平台/类型、状态、排序筛选
- 界面语言支持跟随 Obsidian、简体中文、繁体中文、英文、日文、韩文、西班牙文、法文、德文和巴西葡萄牙文
- 游戏：读取 `gamelog.json`，支持 Steam 游戏库字段和游戏时间
- 书籍：读取 `booklog.json`，支持 Open Library/Google Books 风格字段
- 支持本地封面和远程封面链接

## 默认数据路径

- 影视：`Media/Movie Tracker/MovieLog`
- 游戏：`Media/Game Tracker/GameLog/gamelog.json`
- 书籍：`Media/Book Tracker/BookLog/booklog.json`

这些路径可以在插件设置中修改。

当前 beta 版本仍然使用一个兼容 MovieLog 的影视文件夹来读取电影、剧集和动漫。初始引导规划中包含可选的电影 / 剧集 / 动漫分源，以及自定义媒体分类：

- 英文：`MEDIALOG_ONBOARDING_STRATEGY.md`
- 中文：`MEDIALOG_ONBOARDING_STRATEGY_zh.md`

本地化的初始化说明 note 模板放在 `templates/en-US/` 和 `templates/zh-CN/`。

## 安装测试版

把构建后的文件复制到：

```text
{你的 vault}/.obsidian/plugins/medialog/
```

需要三个文件：

- `manifest.json`
- `main.js`
- `styles.css`

然后在 Obsidian 的第三方插件设置中启用 MediaLog。

## 构建

```bash
npm install
npm run build
```

## 隐私

MediaLog 的记录保存在你的 Obsidian vault 中。TMDB、Steam、Google Books、Open Library 等网络请求只在用户配置或触发时使用。不要把 API Key 提交到仓库。

## 许可证

MIT。本 fork 保留原 MovieLog 的 MIT License 和版权声明。
