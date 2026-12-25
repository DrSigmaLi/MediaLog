# MediaLog

**Your films, shows, games and books on one wall, kept in your own Obsidian vault as plain files.**

For people who already keep their notes in Obsidian and want their watching, playing and reading there too, without another account.

**English** · [简体中文](README_zh.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-en-dark.png">
  <img alt="Left: a Markdown file with one film record. Right: the same record as a card on the MediaLog wall." src="docs/images/hero-en-light.png">
</picture>

<sub>Left, the Markdown file. Right, the wall MediaLog draws from it. All titles and covers on this page are invented.</sub>

[**Install from Obsidian**](https://community.obsidian.md/plugins/medialog) · [Get started](#get-started) · [What it does](#what-it-does) · [Limits](#limits)

## Why MediaLog

### The wall is the view. The file is yours.

Click a card, change the status, date, rating or review, and save. MediaLog changes those lines in your file and nothing else. Uninstall it tomorrow and every record is still there, readable in any editor.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/edit-en-dark.gif">
  <img alt="Animation: a card is clicked, date, rating, platform and review are filled in, and the five changed lines light up in the Markdown file." src="docs/images/edit-en-light.gif">
</picture>

### Games and books stand beside films

Three tabs, one look. Games show the hours you played, books their pages and when you read them. Filter by year, platform or type, and status; sort by date, rating or title.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/games-en-dark.png">
  <img alt="The Games tab: wide covers, platform, release date, hours played and personal rating." src="docs/images/games-en-light.png" width="49%">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/books-en-dark.png">
  <img alt="The Books tab: covers, type, publication date, pages and personal rating." src="docs/images/books-en-light.png" width="49%">
</picture>

### Films and shows fill themselves in

Search by title. Cover, genres, running time, release date and plot come from [TMDB](https://www.themoviedb.org/). Shows are recorded season by season. You add the part no database has: when, where, and what you thought.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/search-en-dark.png">
  <img alt="The search dialog: a title is typed and three results with cover, year and score appear." src="docs/images/search-en-light.png" width="80%">
</picture>

## Get started

1. **Install.** In Obsidian: *Settings → Community plugins → Browse → MediaLog*, or use [this link](https://community.obsidian.md/plugins/medialog). Enable it.
2. **Open the wall.** Run *MediaLog: Open card wall* from the command palette and press **Create default Media library**.
3. **Add something.** Press **+**. Games and books need nothing more. For films and shows, put a free [TMDB API key](https://www.themoviedb.org/settings/api) into the plugin settings first, and choose your *TMDB language* there.

Coming from [MovieLog](https://github.com/zzditto/MovieLog)? Point *Media records folder* at your existing folder. MediaLog reads the same year files.

## What it does

| | Films, shows, anime | Games | Books |
|---|---|---|---|
| Add from the wall | search TMDB | by hand | by hand |
| Edit from the wall | status, date, rating, platform, review | in the file | in the file |
| Stored in | one Markdown file per year | one JSON file | one JSON file |
| Card shows | cover, genres, length or episodes, TMDB score, your score | cover, platform, hours played, your score | cover, type, pages, date read, your score |

- **Find:** search within a tab; filter by year, category or platform, and status.
- **Sort:** by date watched, played or read, date added, release date, rating or title, in both directions.
- **Covers:** from the web or from your vault. Optional: keep TMDB posters in the vault for offline use (off by default).
- **Interface:** Simplified and Traditional Chinese, English, Japanese, Korean, Spanish, French, German and Brazilian Portuguese. Some texts still appear in English in the newer languages.
- **Fits your vault:** follows the light or dark theme, narrows down for a side pane, all folders can be changed,
  and the sidebar icon is yours to pick.

Bringing in an existing library, for example from a script? See [the file formats](docs/DATA_FORMAT.md).

## Limits

- Desktop only, Obsidian 1.7.2 or later. This is a beta.
- Films and shows cannot be added without a TMDB key. A record that TMDB does not know cannot be added from the wall.
- Games and books are edited in their JSON file, not on the wall. Hours played and pages also go in there; the form has no field for them yet.
- There is no built-in import from Steam or a book service.
- MediaLog never deletes a record. To remove one, delete it in the file.
- Obsidian's *File recovery* keeps older versions of Markdown files but not of JSON files. Back up your vault as usual.

## Privacy

No account, no telemetry, no server of ours. MediaLog reads and writes only the paths in its settings.

It uses the network in two cases: your search goes to TMDB, with your API key, when you add a film or show; and covers given as web addresses are loaded from those addresses. The key is stored in the plugin's `data.json` inside your vault, so do not publish that file.

## Where it is going

Planned: separate folders for films, shows and anime, and categories of your own. Not there yet.

Ideas and bugs: [open an issue](https://github.com/DrSigmaLi/MediaLog/issues). To build it yourself, see [development](docs/DEVELOPMENT.md).

## Thanks

MediaLog grew out of [MovieLog](https://github.com/zzditto/MovieLog) by tinazz / zzditto: the year files, the TMDB search and the first card wall are theirs. Games, books, editing on the wall and the interface languages were added here.

This product uses the TMDB API but is not endorsed or certified by TMDB.

[MIT licence](LICENSE)
