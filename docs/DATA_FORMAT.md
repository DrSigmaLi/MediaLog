# File formats

MediaLog keeps its records in three places. All paths can be changed in the plugin settings.

```text
Media/
├─ Movie Tracker/MovieLog/2026.md        films, shows and anime: one file per year
├─ Game Tracker/GameLog/gamelog.json     games
└─ Book Tracker/BookLog/booklog.json     books
```

## Films, shows and anime

MediaLog writes these records when you add a title. You can edit them by hand at any time. One record looks like this:

```markdown
## 🎬 Quiet Machines

### Movie Info

![Poster|350](Media/_posters/machines.png)

- **Genres**: Science Fiction
- **TMDB ID**: 900004
- **Rating**: ★ 8.4/10
- **Runtime**: 127 min
- **Release Date**: 2025-07-02
- **Overview**: The last repairman of a self-repairing city finds a part that nobody made.

### My Watch Record

- **Record Date**: 2026-05-20
- **Completed Date**: 2026-06-06
- **My Rating**: 8.5
- **Platform**: Cinema
- **Status**: Watched

### Review

Who made that part? I thought about it all night.

---
```

- The file name must be a year of four digits. The heading level is `##`.
- A record needs a title and a TMDB ID other than 0, or it is not shown.
- Text of your own can stand between two records if it begins with a heading (`#` to `######`). Without one, everything up to the last line of dashes counts as the review of the record above.
- Shows use *Season Info*, *Season Name*, *Episodes*, *Show Rating*, *Season Overview*, *Watch Progress* and *Season Notes*.
- Add `- **Category**: Anime` to the season information to list a show as anime.
- The Chinese field names of MovieLog (`电影信息`, `我的评分` and so on) are read as well.
- The poster may be a web address or a path in the vault.

## Games and books

Each file is a JSON array with one object per record. Only `title` is needed to see a card.

```json
[
  {
    "title": "Kite Courier",
    "poster": "Media/_posters/kite.png",
    "genres": ["Casual", "Physics"],
    "platform": "Handheld",
    "release_date": "2023-06-15",
    "playtime_hours": 23,
    "watch_date": "2026-04-11",
    "watch_status": "Played",
    "personal_rating": 8,
    "overview": "Deliver letters by wind."
  }
]
```

| Field | Games | Books | Meaning |
|---|:-:|:-:|---|
| `title` | ● | ● | name on the card |
| `poster` | ● | ● | cover: web address or path in the vault |
| `genres` | ● | ● | list; the first three are shown |
| `platform` | ● | | platform shown and used by the filter |
| `category` | ● | ● | used by the filter; for games it replaces `platform` |
| `release_date`, `published_date` | ● | ● | `YYYY-MM-DD`; books prefer `published_date` |
| `watch_date` | ● | ● | date played or read |
| `watch_status` | ● | ● | games: `To Play`, `Playing Now`, `Played`; books: `To Read`, `Reading`, `Read` |
| `personal_rating` | ● | ● | your score, 0 to 10 |
| `tmdb_rating` | ● | ● | a public score, 0 to 10, from any source |
| `playtime_hours` | ● | | hours played |
| `total_pages` | | ● | number of pages |
| `overview` or `description` | ● | ● | text on the card |
| `tmdb_link`, `steam_store_url`, `book_google_info_link` | ● | ● | link behind the small button |
| `added_date` | ● | ● | used by *sort by added date* |
| `year` | ● | ● | year for the filter; otherwise taken from the dates |

MediaLog does not remove fields it does not know. Books without `watch_date` and `year` are listed without a year.
