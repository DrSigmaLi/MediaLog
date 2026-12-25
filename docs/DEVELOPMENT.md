# Development

```bash
npm install
npm run dev      # rebuilds main.js on every change
npm run lint
npm test
npm run build    # type check and production build
```

To try a build, copy `main.js`, `manifest.json` and `styles.css` into `.obsidian/plugins/medialog/` of a test vault and enable MediaLog in the community plugin settings. Use a vault made for testing, not your own.

## Releasing

1. Add a section for the version to `CHANGELOG.md`.
2. Raise the version in `package.json`, then run `npm run version`. It updates `manifest.json` and `versions.json`.
3. Commit, and push a tag equal to the `version` in `manifest.json`. The GitHub workflow builds the plugin and attaches the three files to the release.

## Where things are

| File | Content |
|---|---|
| `src/card-wall-view.ts` | the wall, its filters and its dialogs |
| `src/record-generator.ts`, `src/sort-records.ts`, `src/record-text.ts` | writing year files |
| `src/tmdb-api.ts` | requests to TMDB |
| `src/i18n.ts` | interface texts |
| `src/settings.ts`, `src/types.ts` | settings and their defaults |
| `tests/` | the plugin driven against a stand-in for Obsidian; no vault is opened |

A new interface language starts with a block in `src/i18n.ts`; missing texts fall back to English.
