# MediaLog

**把看过的影视、玩过的游戏、读过的书放在同一面墙上，记录就是你 Obsidian 仓库里的普通文件。**

适合已经用 Obsidian 记笔记，也想把观影、游戏和阅读记在一起，又不想再注册一个账号的人。

[English](README.md) · **简体中文**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-zh-dark.png">
  <img alt="左边是一份 Markdown 文件里的电影记录，右边是同一条记录在 MediaLog 卡片墙上的样子。" src="docs/images/hero-zh-light.png">
</picture>

<sub>左边是 Markdown 文件，右边是 MediaLog 根据它画出来的墙。本页所有片名、书名、游戏名和封面都是虚构的。</sub>

[**在 Obsidian 里安装**](https://community.obsidian.md/plugins/medialog) · [开始使用](#开始使用) · [功能](#功能) · [目前的限制](#目前的限制)

## 为什么用 MediaLog

### 墙只是界面，文件是你的

点开一张卡片，改状态、日期、评分或观后感，保存。MediaLog 只改文件里的那几行。哪天卸载了，记录都还在，任何编辑器都能打开。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/edit-zh-dark.gif">
  <img alt="动画：点开一张卡片，填写日期、评分、平台和观后感，Markdown 文件里被改动的五行随之亮起。" src="docs/images/edit-zh-light.gif">
</picture>

### 游戏和书与影视并排

三个标签页，同一种样子。游戏显示玩了多少小时，书显示页数和读完的日期。可以按年份、平台或类型、状态筛选，按日期、评分或标题排序。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/games-zh-dark.png">
  <img alt="游戏标签页：横版封面、平台、发行日期、游戏时间和个人评分。" src="docs/images/games-zh-light.png" width="49%">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/books-zh-dark.png">
  <img alt="书籍标签页：封面、类型、出版日期、页数和个人评分。" src="docs/images/books-zh-light.png" width="49%">
</picture>

### 影视信息自动填好

按片名搜索，封面、类型、片长、上映日期和简介来自 [TMDB](https://www.themoviedb.org/)，剧集按季记录。你只写数据库里没有的部分：什么时候看的，在哪里看的，觉得怎么样。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/search-zh-dark.png">
  <img alt="搜索对话框：输入片名后，出现三个带封面、年份和评分的结果。" src="docs/images/search-zh-light.png" width="80%">
</picture>

## 开始使用

1. **安装。** 在 Obsidian 里打开「设置 → 第三方插件 → 浏览」，搜索 MediaLog，或点[这个链接](https://community.obsidian.md/plugins/medialog)，然后启用。
2. **打开卡片墙。** 在命令面板运行「MediaLog: 打开卡片墙」，点「创建默认 Media 媒体库」。
3. **添加记录。** 点 **+**。游戏和书直接填写即可；添加影视前，先在插件设置里填入免费的 [TMDB API Key](https://www.themoviedb.org/settings/api)。

原来用 [MovieLog](https://github.com/zzditto/MovieLog)？把「影视记录文件夹」指向原来的文件夹就行，MediaLog 读取同样的年份文件。

## 功能

| | 电影、剧集、动漫 | 游戏 | 书 |
|---|---|---|---|
| 在墙上添加 | 搜索 TMDB | 手动填写 | 手动填写 |
| 在墙上修改 | 状态、日期、评分、平台、观后感 | 在文件里改 | 在文件里改 |
| 保存为 | 每年一个 Markdown 文件 | 一个 JSON 文件 | 一个 JSON 文件 |
| 卡片显示 | 封面、类型、片长或集数、TMDB 评分、你的评分 | 封面、平台、游戏时间、你的评分 | 封面、类型、页数、读完日期、你的评分 |

- **查找：** 在当前标签页内搜索；按年份、类别或平台、状态筛选。
- **排序：** 按观看、游玩或阅读日期、添加日期、上映或出版日期、评分、标题，正序倒序都可以。
- **封面：** 用网络图片或仓库里的图片。可选：把 TMDB 海报存进仓库，离线也能看（默认关闭）。
- **界面语言：** 简体中文、繁體中文、英语、日语、韩语、西班牙语、法语、德语、巴西葡萄牙语。较新的几种语言里，有些文字还是英文。
- **适应你的仓库：** 跟随深色和浅色主题，放进侧栏会自动变窄，所有路径都能改，侧边栏图标可以自选。

想把已有的记录批量导入？见[文件格式](docs/DATA_FORMAT.md)（英文）。

## 目前的限制

- 只支持桌面版，需要 Obsidian 1.7.2 或更新版本。仍是测试版。
- 没有 TMDB Key 就不能添加影视；TMDB 里没有的作品，不能从墙上添加。
- 游戏和书要在 JSON 文件里修改，不能在墙上改。游戏时间和页数也写在那里，添加时的表单还没有这两栏。
- 没有内置 Steam 或图书网站的导入。
- MediaLog 不会删除记录。要删，请在文件里删。
- Obsidian 自带的「文件恢复」只保留 Markdown 文件的旧版本，不包括 JSON。请照常备份仓库。

## 隐私

没有账号，没有统计，没有我们的服务器。MediaLog 只读写设置里填写的路径。

只在两种情况下联网：添加影视时，把你的搜索词和 API Key 发给 TMDB；封面是网址时，从那个网址加载。Key 保存在仓库里插件的 `data.json` 中，不要公开这个文件。

## 接下来

计划中：电影、剧集、动漫分开放在各自的文件夹，以及自定义分类。目前还没有做。

想法和问题请[提 issue](https://github.com/DrSigmaLi/MediaLog/issues)。想自己构建，见[开发说明](docs/DEVELOPMENT.md)（英文）。

## 致谢

MediaLog 源自 tinazz / zzditto 的 [MovieLog](https://github.com/zzditto/MovieLog)：年份文件、TMDB 搜索和最初的卡片墙都出自原作。游戏、书籍、在墙上修改和界面语言是这里加的。

本产品使用 TMDB API，但未经 TMDB 认可或认证。

[MIT 许可证](LICENSE)
