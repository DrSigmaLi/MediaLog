# MediaLog Onboarding Strategy

## Default Library Layout

MediaLog should present a simple default library root:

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

The user can override every path in settings, but new users should see `Media` as the recommended root.

Interface copy, setup notes, and generated library guide notes should be localized. Folder paths should remain language-neutral English paths so switching the interface language does not move or rename user data.

## Configurable Sources

MediaLog should not treat Movies, TV Shows, and Anime as one hard-coded MovieLog folder. The recommended model is a configurable source list:

| Source | Default enabled | Default path | Record format |
| --- | --- | --- | --- |
| Movies | Yes | `Media/Movie Tracker/Movies` | MovieLog year files |
| TV Shows | Optional | `Media/Movie Tracker/TV Shows` | MovieLog year files |
| Anime | Optional | `Media/Movie Tracker/Anime` | MovieLog year files |
| Games | Yes | `Media/Game Tracker/GameLog/gamelog.json` | JSON array |
| Books | Yes | `Media/Book Tracker/BookLog/booklog.json` | JSON array |

Users should be able to:

- Enable or disable each default source.
- Change any source path.
- Add custom media sources, such as Documentary, Stand-up, YouTube, Podcast, Manga, or Course.
- Choose which top-level tab or category a custom source belongs to.
- Keep custom sources read-only at first unless MediaLog has a generator/importer for that source.

Custom media sources can initially reuse the MovieLog year-file parser:

```text
Media/Movie Tracker/Documentary/2026.md
Media/Movie Tracker/YouTube/2026.md
```

## Goals

- Make first launch useful even in an empty vault.
- Explain clearly where MediaLog reads and writes records.
- Let users connect existing MovieLog data without moving files manually.
- Keep movies, TV shows, anime, games, and books independently recoverable when only one source is missing.
- Avoid forcing imports or folder creation before the user understands what will happen.

## First Launch Flow

1. Detect all enabled sources.
2. If any configured path contains records, open the card wall directly.
3. If no records are found, show a setup state instead of a blank wall.
4. Offer three primary actions:
   - Create default `Media` library
   - Connect existing MovieLog or media folders
   - Open settings
5. Ask which optional media sources the user wants:
   - Movies
   - TV Shows
   - Anime
   - Custom category

## Empty State Copy

Chinese:

```text
还没有连接媒体库
MediaLog 会从你的 Obsidian vault 中读取影视、游戏和书籍记录。
你可以创建默认 Media 结构，也可以连接已有的 MovieLog、剧集、动漫或自定义分类文件夹。
```

English:

```text
No media library connected yet
MediaLog reads movie, game, and book records from your Obsidian vault.
Create the default Media library or connect existing MovieLog, TV show, anime, or custom category folders.
```

These strings should live in the plugin i18n table, not inside the view code.

## Initial Guide Notes

When MediaLog creates the default `Media` library, it should also create one localized guide note:

```text
Media/Media Library.md
Media/媒体库说明.md
```

Only one guide should be created, based on the resolved interface language at setup time. The note title can be localized, but all source paths inside the note should use the same stable English folder paths.

Template files:

```text
templates/en-US/Media Library.md
templates/zh-CN/媒体库说明.md
```

## Path Status Model

Each source should have an explicit status:

- Ready: path exists and records were parsed.
- Empty: path exists but no records were found.
- Missing: path does not exist.
- Invalid: configured path points to the wrong type, such as a folder where JSON is expected.
- Parse error: file exists but cannot be parsed.

The card wall should show source-specific guidance instead of a global failure.

Disabled optional sources should not show as errors. They should appear as:

- Disabled: source is intentionally not used.

## Suggested UI

Use a compact setup panel at the top of the card wall when data is missing:

- Movies
  - Status: Ready / Empty / Missing / Invalid
  - Path: `Media/Movie Tracker/Movies`
  - Actions: Add movie, Connect folder, Create folder, Disable
- TV Shows
  - Status: Ready / Empty / Missing / Invalid / Disabled
  - Path: `Media/Movie Tracker/TV Shows`
  - Actions: Add TV series, Connect folder, Create folder, Disable
- Anime
  - Status: Ready / Empty / Missing / Invalid / Disabled
  - Path: `Media/Movie Tracker/Anime`
  - Actions: Add anime, Connect folder, Create folder, Disable
- Games
  - Status: Ready / Empty / Missing / Invalid
  - Path: `Media/Game Tracker/GameLog/gamelog.json`
  - Actions: Create file, Import from Steam, Open settings
- Books
  - Status: Ready / Empty / Missing / Invalid
  - Path: `Media/Book Tracker/BookLog/booklog.json`
  - Actions: Create file, Import from book API, Open settings
- Custom categories
  - Status: Ready / Empty / Missing / Invalid / Disabled
  - Path: user-defined
  - Actions: Connect folder, Create folder, Rename, Disable, Remove

## Settings Guidance

Settings should show:

- The current configured path.
- Whether the path exists.
- A short example of the expected data shape.
- Buttons for reset to default and create missing path.

Example:

```text
Movie records folder
MediaLog reads MovieLog-style year files from this folder, for example 2026.md.
Status: Missing
[Create folder] [Reset to default]
```

Media source settings should use repeatable rows:

```text
[x] Movies      Media/Movie Tracker/Movies      [Create] [Reset]
[ ] TV Shows   Media/Movie Tracker/TV Shows    [Create] [Reset]
[ ] Anime       Media/Movie Tracker/Anime       [Create] [Reset]
[+] Add custom media category
```

## Migration From MovieLog

When the plugin detects a legacy `MovieLog/` folder with year files, it should show:

```text
Existing MovieLog records found
Use MovieLog/ as the Movies source, or copy records into Media/Movie Tracker/Movies.
```

Actions:

- Use existing folder
- Copy into default Media library
- Connect as custom category
- Ignore

Do not move legacy files automatically.

The same detection should work for likely TV show and anime folders:

```text
MovieLog/TV
MovieLog/TV Shows
MovieLog/Anime
Media/Movie Tracker/TV Shows
Media/Movie Tracker/Anime
```

If a legacy folder mixes movies, TV shows, and anime in the same year files, MediaLog should keep it as a single source and classify records by parsed type until the user chooses to split it.

## Implementation Phases

1. Add path diagnostics for each enabled source.
2. Add a source configuration model with enable flags and paths.
3. Add setup empty state with create/connect/settings actions.
4. Add settings status indicators and reset/create buttons.
5. Add legacy MovieLog, TV show, and anime detection.
6. Add custom media category rows.
7. Add source-specific import actions for Steam and books.
