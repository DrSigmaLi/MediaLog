# MediaLog 初始引导策略

## 默认媒体库结构

MediaLog 应该向新用户推荐一个简单、稳定、语言无关的默认根目录：

```text
Media/
├─ Movie Tracker/
│  ├─ Movies/
│  │  ├─ 2024.md
│  │  ├─ 2025.md
│  │  └─ 2026.md
│  ├─ TV Shows/
│  │  └─ 2026.md
│  └─ Anime/
│     └─ 2026.md
├─ Game Tracker/
│  └─ GameLog/
│     └─ gamelog.json
└─ Book Tracker/
   └─ BookLog/
      └─ booklog.json
```

用户可以在设置中修改每个路径，但新用户默认应该看到 `Media` 作为推荐根目录。

界面文案、引导说明和初始化说明 note 应该支持多语言。底层文件夹路径保持英文，避免用户切换界面语言后数据路径跟着变化。

## 可配置数据源

MediaLog 不应该把电影、剧集、动漫固定绑定到一个 `MovieLog` 文件夹。推荐模型是“可配置来源列表”：

| 来源 | 默认启用 | 默认路径 | 记录格式 |
| --- | --- | --- | --- |
| 电影 | 是 | `Media/Movie Tracker/Movies` | MovieLog 年份文件 |
| 剧集 | 可选 | `Media/Movie Tracker/TV Shows` | MovieLog 年份文件 |
| 动漫 | 可选 | `Media/Movie Tracker/Anime` | MovieLog 年份文件 |
| 游戏 | 是 | `Media/Game Tracker/GameLog/gamelog.json` | JSON 数组 |
| 书籍 | 是 | `Media/Book Tracker/BookLog/booklog.json` | JSON 数组 |

用户应该可以：

- 启用或禁用每个默认来源。
- 修改任意来源路径。
- 添加自定义媒体来源，例如纪录片、单口喜剧、YouTube、播客、漫画、课程。
- 选择自定义来源归属到哪个顶层标签或类别。
- 自定义来源初期可以先只读，直到 MediaLog 为该来源提供生成器或导入器。

自定义媒体来源可以先复用 MovieLog 年份文件解析器：

```text
Media/Movie Tracker/Documentary/2026.md
Media/Movie Tracker/YouTube/2026.md
```

## 目标

- 空 vault 首次打开时也能告诉用户下一步怎么做。
- 清楚说明 MediaLog 从 vault 的哪些位置读取和写入记录。
- 允许用户连接已有 MovieLog 数据，不要求手动移动文件。
- 电影、剧集、动漫、游戏、书籍的缺失状态独立处理。
- 不在用户理解前强制导入、创建或移动数据。

## 首次启动流程

1. 检测所有已启用的数据源。
2. 如果任一配置路径中已有记录，直接打开卡片墙。
3. 如果没有发现记录，显示设置引导状态，而不是空白卡片墙。
4. 提供三个主要动作：
   - 创建默认 `Media` 媒体库
   - 连接已有 MovieLog 或媒体文件夹
   - 打开设置
5. 询问用户想启用哪些可选媒体来源：
   - 电影
   - 剧集
   - 动漫
   - 自定义分类

## 空状态文案

中文：

```text
还没有连接媒体库
MediaLog 会从你的 Obsidian vault 中读取影视、游戏和书籍记录。
你可以创建默认 Media 结构，也可以连接已有的 MovieLog、剧集、动漫或自定义分类文件夹。
```

英文：

```text
No media library connected yet
MediaLog reads movie, game, and book records from your Obsidian vault.
Create the default Media library or connect existing MovieLog, TV show, anime, or custom category folders.
```

这些文案应该放在插件 i18n 表中，不应该硬编码在视图代码里。

## 初始化说明 Note

当 MediaLog 创建默认 `Media` 媒体库时，也应该创建一个本地化说明 note：

```text
Media/Media Library.md
Media/媒体库说明.md
```

只创建其中一个，取决于初始化时解析出的界面语言。note 标题可以本地化，但 note 内部出现的数据源路径应保持同一套稳定英文路径。

模板文件：

```text
templates/en-US/Media Library.md
templates/zh-CN/媒体库说明.md
```

## 路径状态模型

每个来源都应该有明确状态：

- Ready：路径存在，并且记录解析成功。
- Empty：路径存在，但没有找到记录。
- Missing：路径不存在。
- Invalid：配置路径类型错误，例如 JSON 路径实际是文件夹。
- Parse error：文件存在，但内容无法解析。
- Disabled：可选来源被用户主动禁用。

卡片墙应该显示来源级别的提示，而不是用一个全局失败状态覆盖全部内容。

被禁用的可选来源不应该显示为错误。

## 建议 UI

当数据缺失时，在卡片墙顶部显示一个紧凑的设置面板：

- 电影
  - 状态：Ready / Empty / Missing / Invalid
  - 路径：`Media/Movie Tracker/Movies`
  - 动作：添加电影、连接文件夹、创建文件夹、禁用
- 剧集
  - 状态：Ready / Empty / Missing / Invalid / Disabled
  - 路径：`Media/Movie Tracker/TV Shows`
  - 动作：添加剧集、连接文件夹、创建文件夹、禁用
- 动漫
  - 状态：Ready / Empty / Missing / Invalid / Disabled
  - 路径：`Media/Movie Tracker/Anime`
  - 动作：添加动漫、连接文件夹、创建文件夹、禁用
- 游戏
  - 状态：Ready / Empty / Missing / Invalid
  - 路径：`Media/Game Tracker/GameLog/gamelog.json`
  - 动作：创建文件、从 Steam 导入、打开设置
- 书籍
  - 状态：Ready / Empty / Missing / Invalid
  - 路径：`Media/Book Tracker/BookLog/booklog.json`
  - 动作：创建文件、从书籍 API 导入、打开设置
- 自定义分类
  - 状态：Ready / Empty / Missing / Invalid / Disabled
  - 路径：用户自定义
  - 动作：连接文件夹、创建文件夹、重命名、禁用、移除

## 设置页引导

设置页应该显示：

- 当前配置路径。
- 路径是否存在。
- 该路径期望的数据格式示例。
- 恢复默认和创建缺失路径按钮。

示例：

```text
电影记录文件夹
MediaLog 会从这个文件夹读取 MovieLog 风格的年份文件，例如 2026.md。
状态：Missing
[创建文件夹] [恢复默认]
```

媒体来源设置建议使用可重复行：

```text
[x] 电影     Media/Movie Tracker/Movies      [创建] [恢复默认]
[ ] 剧集     Media/Movie Tracker/TV Shows    [创建] [恢复默认]
[ ] 动漫     Media/Movie Tracker/Anime       [创建] [恢复默认]
[+] 添加自定义媒体分类
```

## 从 MovieLog 迁移

当插件检测到旧的 `MovieLog/` 年份文件夹时，应该提示：

```text
发现已有 MovieLog 记录
可以把 MovieLog/ 作为电影来源使用，也可以复制到 Media/Movie Tracker/Movies。
```

动作：

- 使用已有文件夹
- 复制到默认 Media 媒体库
- 作为自定义分类连接
- 忽略

不要自动移动旧文件。

同样也应该检测常见的剧集和动漫文件夹：

```text
MovieLog/TV
MovieLog/TV Shows
MovieLog/Anime
Media/Movie Tracker/TV Shows
Media/Movie Tracker/Anime
```

如果旧文件夹里混合了电影、剧集和动漫，MediaLog 应该先把它作为单一混合来源读取，并按解析出来的类型分类。只有用户明确选择拆分时才进行复制或整理。

## 实现阶段

1. 为每个已启用来源添加路径诊断。
2. 添加来源配置模型，包括启用开关和路径。
3. 添加设置型空状态，包括创建、连接、打开设置等动作。
4. 在设置页添加状态指示和恢复默认 / 创建按钮。
5. 添加旧 MovieLog、剧集、动漫路径检测。
6. 添加自定义媒体分类行。
7. 添加 Steam 和书籍来源的导入动作。
