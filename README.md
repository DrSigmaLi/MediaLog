# MediaLog

MediaLog is an Obsidian plugin for building a personal media library across movies, TV shows, anime, games, and books.

MediaLog 是一个 Obsidian 插件，用来构建个人媒体库，集中记录和浏览电影、剧集、动漫、游戏和书籍。

It brings multiple kinds of media records into one card wall, while keeping the actual data inside your Obsidian vault as plain Markdown or JSON files.

它把不同类型的媒体记录汇集到同一个卡片墙中，同时把数据保留在你的 Obsidian vault 里，以 Markdown 或 JSON 文件保存。

[中文单独说明 / Chinese README](README_zh.md)

This project is based on [MovieLog](https://github.com/zzditto/MovieLog) by tinazz / zzditto, licensed under the MIT License.

本项目基于 [MovieLog](https://github.com/zzditto/MovieLog) 修改开发。原项目作者为 tinazz / zzditto，采用 MIT License。

## What MediaLog Is For / MediaLog 适合做什么

MediaLog is designed for users who want to keep long-term personal records of what they watch, play, and read inside Obsidian.

MediaLog 面向希望在 Obsidian 中长期保存个人观看、游玩、阅读记录的用户。

It is not a cloud service and does not maintain an external database. Your records stay in your vault, and MediaLog reads them from configurable local paths.

它不是云服务，也不维护外部数据库。你的记录保存在自己的 vault 中，MediaLog 只会从可配置的本地路径读取数据。

## Current Status / 当前状态

MediaLog is currently a beta fork.

MediaLog 目前是 beta fork。

- Movies and TV shows inherit the MovieLog workflow: TMDB search, record generation, and MovieLog-style year files.
- 电影和剧集继承 MovieLog 的工作流：TMDB 搜索、记录生成、MovieLog 风格年份文件。
- Games and books are displayed from structured JSON files, currently intended for import or sync scripts.
- 游戏和书籍通过结构化 JSON 文件显示，目前适合由导入或同步脚本生成。
- The onboarding design for separated Movies / TV Shows / Anime / custom media sources is documented but not fully implemented yet.
- 电影 / 剧集 / 动漫 / 自定义媒体分类的分源引导已经完成设计，但还没有完整实现。

## Features / 功能

- Unified card wall with top-level tabs: Media, Games, Books
- 统一卡片墙，顶层标签页为：影视 / 游戏 / 书籍
- Movie and TV show records via TMDB
- 通过 TMDB 创建电影和剧集记录
- Search and add movies directly from the card wall
- 可在卡片墙中直接搜索并添加电影
- Click movie, TV, or anime cards to update status, date, rating, platform, and review
- 点击电影、剧集、动漫卡片即可修改状态、日期、评分、平台和评价
- Game library display from `gamelog.json`, including playtime fields
- 从 `gamelog.json` 显示游戏库，支持游戏时间字段
- Book library display from `booklog.json`, compatible with Open Library / Google Books style metadata
- 从 `booklog.json` 显示书籍库，兼容 Open Library / Google Books 风格元数据
- Mode-aware filters for year, category/platform/type, status, and sorting
- 每个模式都有独立的年份、分类/平台/类型、状态、排序筛选
- Icon-based sort menu using Obsidian-style UI
- 使用接近 Obsidian 原生体验的图标式排序菜单
- Local and remote cover image support
- 支持本地封面和远程封面链接
- Responsive card layout for poster covers and Steam-style wide game images
- 针对电影海报和 Steam 横向游戏图优化了响应式卡片布局
- Interface language setting: follow Obsidian, Simplified Chinese, Traditional Chinese, English, Japanese, Korean, Spanish, French, German, or Brazilian Portuguese
- 界面语言支持跟随 Obsidian、简体中文、繁体中文、英文、日文、韩文、西班牙文、法文、德文和巴西葡萄牙文

## Screenshots / 截图

![MediaLog card wall](image.png)

## Default Data Paths / 默认数据路径

```text
Media/
├─ Movie Tracker/
│  └─ MovieLog/
│     ├─ 2024.md
│     ├─ 2025.md
│     └─ 2026.md
├─ Game Tracker/
│  └─ GameLog/
│     └─ gamelog.json
└─ Book Tracker/
   └─ BookLog/
      └─ booklog.json
```

Default paths:

默认路径：

- Movies and TV shows / 影视：`Media/Movie Tracker/MovieLog`
- Games / 游戏：`Media/Game Tracker/GameLog/gamelog.json`
- Books / 书籍：`Media/Book Tracker/BookLog/booklog.json`

These paths can be changed in the plugin settings.

这些路径可以在插件设置中修改。

## Onboarding Plan / 初始引导规划

The current beta uses one MovieLog-compatible folder for movies, TV shows, and anime.

当前 beta 版本仍然使用一个兼容 MovieLog 的影视文件夹来读取电影、剧集和动漫。

The planned onboarding flow supports optional separate sources for Movies, TV Shows, Anime, and custom media categories.

后续规划支持可选的电影、剧集、动漫分源，以及自定义媒体分类。

- English: `MEDIALOG_ONBOARDING_STRATEGY.md`
- 中文：`MEDIALOG_ONBOARDING_STRATEGY_zh.md`

Localized initial guide note templates are stored in:

本地化的初始化说明 note 模板放在：

- `templates/en-US/`
- `templates/zh-CN/`

## Installation / 安装

For beta testing, download the latest release files and copy them into:

下载最新 Release 中的文件，并复制到：

```text
{vault}/.obsidian/plugins/medialog/
```

Required files:

需要三个文件：

- `manifest.json`
- `main.js`
- `styles.css`

Then enable MediaLog in Obsidian's Community Plugins settings.

然后在 Obsidian 的第三方插件设置中启用 MediaLog。

## Build / 构建

```bash
npm install
npm run build
```

## Privacy / 隐私

MediaLog stores records in your Obsidian vault. It does not provide a cloud service, external account system, telemetry, or analytics.

MediaLog 的记录保存在你的 Obsidian vault 中。插件不提供云服务、外部账号系统、遥测或分析统计。

MediaLog reads and writes only the media paths configured in plugin settings:

MediaLog 只会读取和写入插件设置中配置的媒体路径：

- Movie and TV year files in the configured media folder.
- 配置的影视文件夹中的年份记录文件。
- Game and book JSON files configured by the user.
- 用户配置的游戏和书籍 JSON 文件。

Network requests are limited to user-invoked metadata and image workflows:

网络请求仅限用户触发的元数据和图片流程：

- TMDB requests are made when the user searches for or creates movie / TV records.
- 用户搜索或创建电影 / 剧集记录时，会向 TMDB 请求元数据。
- The TMDB API key is stored locally in Obsidian plugin data (`data.json`) and is sent only to TMDB API endpoints.
- TMDB API key 保存在本地 Obsidian 插件数据文件（`data.json`）中，只会发送到 TMDB API 端点。
- Remote cover images are loaded from their configured image URLs. If local poster cache is enabled, posters are downloaded into the user's vault.
- 远程封面会从记录中的图片 URL 加载。如果启用本地海报缓存，海报会下载到用户 vault 中。
- Game and book data are read from local JSON files. Steam, Google Books, and Open Library URLs may appear as metadata or cover links, but MediaLog does not upload vault content to those services.
- 游戏和书籍数据从本地 JSON 文件读取。Steam、Google Books、Open Library 的 URL 可能作为元数据或封面链接出现，但 MediaLog 不会向这些服务上传 vault 内容。

Do not commit personal plugin data, API keys, or generated `.obsidian/plugins/medialog/data.json` files to a public repository.

不要把个人插件数据、API Key 或生成的 `.obsidian/plugins/medialog/data.json` 提交到公开仓库。

## License / 许可证

MIT. This fork retains the original MovieLog MIT license and copyright notice.

MIT。本 fork 保留原 MovieLog 的 MIT License 和版权声明。
