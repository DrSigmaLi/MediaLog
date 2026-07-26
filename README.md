# MediaLog

[中文说明](README_zh.md)

MediaLog is an Obsidian plugin for building a personal media library across movies, TV shows, anime, games, and books.

It brings multiple kinds of media records into one card wall, while keeping the actual data inside your Obsidian vault as plain Markdown or JSON files.

This project is based on [MovieLog](https://github.com/zzditto/MovieLog) by tinazz / zzditto, licensed under the MIT License.

## What MediaLog Is For

MediaLog is designed for users who want to keep long-term personal records of what they watch, play, and read inside Obsidian.

It is not a cloud service and does not maintain an external database. Your records stay in your vault, and MediaLog reads them from configurable local paths.

## Current Status

MediaLog is currently a beta fork.

- Movies and TV shows inherit the MovieLog workflow: TMDB search, record generation, and MovieLog-style year files.
- Games and books are displayed from structured JSON files, currently intended for import or sync scripts.
- The onboarding design for separated Movies / TV Shows / Anime / custom media sources is documented but not fully implemented yet.

## Features

- Unified card wall with top-level tabs: Media, Games, Books
- Movie and TV show records via TMDB
- Game library display from `gamelog.json`, including playtime fields
- Book library display from `booklog.json`, compatible with Open Library / Google Books style metadata
- Mode-aware filters for year, category/platform/type, status, and sorting
- Icon-based sort menu using Obsidian-style UI
- Local and remote cover image support
- Responsive card layout for poster covers and Steam-style wide game images
- Interface language setting: follow Obsidian, Simplified Chinese, Traditional Chinese, English, Japanese, Korean, Spanish, French, German, or Brazilian Portuguese

## Default Data Paths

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

- Movies and TV shows: `Media/Movie Tracker/MovieLog`
- Games: `Media/Game Tracker/GameLog/gamelog.json`
- Books: `Media/Book Tracker/BookLog/booklog.json`

These paths can be changed in the plugin settings.

## Onboarding Plan

The current beta uses one MovieLog-compatible folder for movies, TV shows, and anime.

The planned onboarding flow supports optional separate sources for Movies, TV Shows, Anime, and custom media categories:

- English: `MEDIALOG_ONBOARDING_STRATEGY.md`
- Chinese: `MEDIALOG_ONBOARDING_STRATEGY_zh.md`

Localized initial guide note templates are stored in:

- `templates/en-US/`
- `templates/zh-CN/`

## Installation

For beta testing, download the latest release files and copy them into:

```text
{vault}/.obsidian/plugins/medialog/
```

Required files:

- `manifest.json`
- `main.js`
- `styles.css`

Then enable MediaLog in Obsidian's Community Plugins settings.

## Build

```bash
npm install
npm run build
```

## Privacy

MediaLog stores records in your Obsidian vault.

TMDB, Steam, Google Books, and Open Library integrations only run when configured or invoked by the user. Do not commit API keys or generated plugin `data.json` files to the repository.

## License

MIT. This fork retains the original MovieLog MIT license and copyright notice.
