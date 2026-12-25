# MediaLog

[English README](README.md)

MediaLog 是一个 Obsidian 插件，用来构建个人媒体库，集中记录和浏览电影、剧集、动漫、游戏和书籍。

它把不同类型的媒体记录汇集到同一个卡片墙中，同时把数据保留在你的 Obsidian vault 里，以 Markdown 或 JSON 文件保存。

本项目基于 [MovieLog](https://github.com/zzditto/MovieLog) 修改开发。原项目作者为 tinazz / zzditto，采用 MIT License。

## MediaLog 适合做什么

MediaLog 面向希望在 Obsidian 中长期保存个人观看、游玩、阅读记录的用户。

它不是云服务，也不维护外部数据库。你的记录保存在自己的 vault 中，MediaLog 只会从可配置的本地路径读取数据。

## 当前状态

MediaLog 目前是 beta fork。

- 电影和剧集继承 MovieLog 的工作流：TMDB 搜索、记录生成、MovieLog 风格年份文件。
- 游戏和书籍通过结构化 JSON 文件显示，目前适合由导入或同步脚本生成。
- 电影 / 剧集 / 动漫 / 自定义媒体分类的分源引导已经完成设计，但还没有完整实现。

## 功能

- 统一卡片墙，顶层标签页为：影视 / 游戏 / 书籍
- 通过 TMDB 创建电影和剧集记录
- 在卡片墙中通过“添加新记录”按钮创建电影或剧集记录
- 通过“添加新记录”菜单手动添加游戏和书籍记录
- 使用放大镜搜索当前标签页中已经添加的记录
- 从 `gamelog.json` 显示游戏库，支持游戏时间字段
- 从 `booklog.json` 显示书籍库，兼容 Open Library / Google Books 风格元数据
- 每个模式都有独立的年份、分类/平台/类型、状态、排序筛选
- 排序菜单支持按观看日期、添加时间、上映/出版日期、评分和标题排序
- 使用接近 Obsidian 原生体验的图标式排序菜单
- 支持本地封面和远程封面链接
- 针对电影海报和 Steam 横向游戏图优化了响应式卡片布局
- 界面语言支持跟随 Obsidian、简体中文、繁体中文、英文、日文、韩文、西班牙文、法文、德文和巴西葡萄牙文

## 截图

![MediaLog 影视卡片墙](Movies.png)

![MediaLog 游戏卡片墙](Games.png)

## 默认数据路径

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

默认路径：

- 影视：`Media/Movie Tracker/MovieLog`
- 游戏：`Media/Game Tracker/GameLog/gamelog.json`
- 书籍：`Media/Book Tracker/BookLog/booklog.json`

这些路径可以在插件设置中修改。

## 初始引导规划

当前 beta 版本仍然使用一个兼容 MovieLog 的影视文件夹来读取电影、剧集和动漫。

后续规划支持可选的电影、剧集、动漫分源，以及自定义媒体分类：

- 英文：`MEDIALOG_ONBOARDING_STRATEGY.md`
- 中文：`MEDIALOG_ONBOARDING_STRATEGY_zh.md`

本地化的初始化说明 note 模板放在：

- `templates/en-US/`
- `templates/zh-CN/`

## 安装测试版

下载最新 Release 中的文件，并复制到：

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

MediaLog 的记录保存在你的 Obsidian vault 中。插件不提供云服务、外部账号系统、遥测或分析统计。

MediaLog 只会读取和写入插件设置中配置的媒体路径：

- 配置的影视文件夹中的年份记录文件。
- 用户配置的游戏和书籍 JSON 文件。

网络请求仅限用户触发的元数据和图片流程：

- 用户搜索或创建电影 / 剧集记录时，会向 TMDB 请求元数据。
- TMDB API key 保存在本地 Obsidian 插件数据文件（`data.json`）中，只会发送到 TMDB API 端点。
- 远程封面会从记录中的图片 URL 加载。如果启用本地海报缓存，海报会下载到用户 vault 中。
- 游戏和书籍数据从本地 JSON 文件读取。Steam、Google Books、Open Library 的 URL 可能作为元数据或封面链接出现，但 MediaLog 不会向这些服务上传 vault 内容。

不要把个人插件数据、API Key 或生成的 `.obsidian/plugins/medialog/data.json` 提交到公开仓库。

## 许可证

MIT。本 fork 保留原 MovieLog 的 MIT License 和版权声明。
