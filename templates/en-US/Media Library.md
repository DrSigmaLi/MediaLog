# Media Library

This note was created by MediaLog to explain the recommended media library structure.

## Sources

MediaLog reads records from these paths by default:

```text
Media/Movie Tracker/Movies
Media/Movie Tracker/TV Shows
Media/Movie Tracker/Anime
Media/Game Tracker/GameLog/gamelog.json
Media/Book Tracker/BookLog/booklog.json
```

Movies, TV Shows, and Anime use MovieLog-style year files such as `2026.md`.

Games and Books use structured JSON files. These can be created manually at first, and later by import or sync tools.

## Optional Sources

You can disable sources you do not use, or add custom media categories such as Documentary, YouTube, Manga, Course, or Podcast.

Folder paths stay in English so your data remains stable when you switch the MediaLog interface language.

## Next Steps

- Add a movie or TV show from the command palette.
- Connect an existing MovieLog folder if you already have records.
- Create or import game and book records when those integrations are configured.
