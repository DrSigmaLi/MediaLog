// @ts-nocheck
/** Drive the plugin the way a person does: open the wall, click a card, fill in the dialog, press the button. */
import { App, El, Menu, web } from 'obsidian';
import MediaLogPlugin from 'medialog-src/main';
import { t } from 'medialog-src/i18n';

export const FOLDER = 'Media/Movie Tracker/MovieLog';
export const GAMES = 'Media/Game Tracker/GameLog/gamelog.json';
export const BOOKS = 'Media/Book Tracker/BookLog/booklog.json';
export const Y2025 = `${FOLDER}/2025.md`;
export const Y2026 = `${FOLDER}/2026.md`;

export async function settle(): Promise<void> {
	for (let i = 0; i < 40; i++) await new Promise((resolve) => setImmediate(resolve));
}

export class Session {
	app: App;
	plugin: any;
	view: any;

	static async start(files: Record<string, string> = {}, settings: Record<string, unknown> = {}): Promise<Session> {
		const session = new Session();
		session.app = new App(files);
		session.plugin = new MediaLogPlugin(session.app, { id: 'medialog' });
		session.plugin.data = { uiLanguage: 'zh-CN', tmdbApiKey: 'test', ...settings };
		await session.plugin.onload();
		const leaf: any = { app: session.app };
		session.view = leaf.view = session.plugin.viewFactory(leaf);
		session.app.leaves.push(leaf);
		await session.view.onOpen();
		return session;
	}

	text(path: string): string { return this.app.vault.text(path); }
	get notices(): string[] { return this.app.notices; }
	get dialog(): any { return this.app.modals.at(-1); }
	private get wall(): El { return this.view.containerEl.children[1]; }

	cards(): { title: string; element: El }[] {
		return this.wall.all()
			.filter((el) => el.cls.startsWith('movielog-poster-card ') )
			.map((element) => ({
				element,
				title: element.all().find((el) => el.cls === 'movielog-poster-card-title')!.textContent
			}));
	}
	titles(): string[] { return this.cards().map((card) => card.title); }

	/** Open the edit dialog of the n-th card with this title. */
	openCard(title: string, nth = 0): void {
		const card = this.cards().filter((entry) => entry.title === title)[nth];
		if (!card) throw new Error(`no card "${title}" on the wall; there are: ${this.titles().join(', ')}`);
		card.element.click();
	}

	private control(key: string): any {
		const name = t(this.plugin.settings, `modal.${key}.name`);
		const setting = this.dialog.contentEl.settings.find((entry: any) => entry.name === name);
		if (!setting) throw new Error(`no field ${name} in the dialog`);
		return setting.controls[0];
	}
	shown(key: string): any { return this.control(key).value; }
	fill(values: Record<string, string>): void {
		for (const [key, value] of Object.entries(values)) this.control(key).enter(value);
	}
	press(): void {
		const buttons = this.dialog.contentEl.settings.flatMap((entry: any) => entry.controls).filter((control: any) => control.label);
		buttons.at(-1).click();
	}
	async submit(values: Record<string, string>): Promise<void> {
		this.fill(values);
		this.press();
		await settle();
	}
	async edit(title: string, values: Record<string, string>, nth = 0): Promise<void> {
		this.openCard(title, nth);
		await this.submit(values);
	}

	private async pickFromSearch(): Promise<void> {
		const elements = this.dialog.contentEl.all();
		// The plugin remembers the answer to a search for a day, so every search uses its own words.
		elements.find((el: El) => el.tag === 'input').value = `search ${++nextId}`;
		elements.find((el: El) => el.tag === 'button').click();
		await settle();
		this.dialog.contentEl.all().find((el: El) => el.cls === 'movielog-search-item').click();
		await settle();
	}
	private async startAdd(id: 'add-movie' | 'add-tv', from: 'command' | 'wall'): Promise<void> {
		if (from === 'command') this.plugin.commands[id].callback();
		else this.view[id === 'add-movie' ? 'openAddMovieSearch' : 'openAddTvSearch']();
		await this.pickFromSearch();
	}
	/** Open the "add" dialog for a movie found at TMDB; `submit` finishes it. */
	async openAddMovie(movie: any, from: 'command' | 'wall' = 'wall'): Promise<void> {
		answerMovie(movie);
		await this.startAdd('add-movie', from);
	}
	async addMovie(movie: any, values: Record<string, string>, from: 'command' | 'wall' = 'wall'): Promise<void> {
		await this.openAddMovie(movie, from);
		await this.submit(values);
	}
	async addSeason(show: any, season: any, values: Record<string, string>, from: 'command' | 'wall' = 'wall'): Promise<void> {
		web.answers['/3/search/multi'] = { results: [{ ...show, media_type: 'tv' }] };
		web.answers[`/3/tv/${show.id}`] = { ...show, seasons: show.seasons ?? [{ ...season, episode_count: season.episodes.length }] };
		web.answers[`/3/tv/${show.id}/season/${season.season_number}`] = season;
		web.answers[`/t/p/original${season.poster_path}`] = {};
		await this.startAdd('add-tv', from);
		const nth = Math.max(0, (show.seasons ?? []).findIndex((entry: any) => entry.season_number === season.season_number));
		this.dialog.contentEl.all().filter((el: El) => el.cls === 'movielog-season-item')[nth]!.click();
		await settle();
		await this.submit(values);
	}

	openAddGame(): void { this.view.openAddGameRecord(); }
	openAddBook(): void { this.view.openAddBookRecord(); }
	async addGame(values: Record<string, string>): Promise<void> {
		this.openAddGame();
		await this.submit(values);
	}
	async chooseTab(index: number): Promise<void> {
		this.wall.all().filter((el) => el.cls.startsWith('movielog-mode-tab '))[index]!.click();
		await settle();
	}
	menu(): Menu { return Menu.last; }
}

export function answerMovie(movie: any): void {
	web.answers['/3/search/multi'] = { results: [{ ...movie, media_type: 'movie' }] };
	web.answers[`/3/movie/${movie.id}`] = movie;
	web.answers[`/t/p/original${movie.poster_path}`] = {};
}

let nextId = 9000;
export function movie(title: string, more: Record<string, unknown> = {}): any {
	return {
		id: ++nextId, title, genres: [{ id: 1, name: '剧情' }], vote_average: 7.5, vote_count: 10, runtime: 100,
		release_date: '2020-02-02', poster_path: `/p${nextId}.jpg`, overview: '虚构的简介。', ...more
	};
}
export function show(name: string, more: Record<string, unknown> = {}): any {
	return {
		id: ++nextId, name, genres: [{ id: 1, name: '科幻' }], vote_average: 8, vote_count: 20,
		number_of_seasons: 2, overview: '虚构的剧集。', poster_path: `/s${nextId}.jpg`, ...more
	};
}
export function season(number: number, more: Record<string, unknown> = {}): any {
	return {
		season_number: number, name: `第 ${number} 季`, overview: '虚构的一季。', poster_path: `/season${number}.jpg`,
		air_date: '2021-03-03', episodes: [1, 2, 3].map((n) => ({ episode_number: n, name: `E${n}`, air_date: null, vote_average: 8 })),
		...more
	};
}

/** One record as the plugin writes it (Chinese, quote style), with the given personal fields. */
export function record(title: string, fields: Record<string, string> = {}): string {
	const f = { id: '1', date: '', rating: '', platform: '', status: '计划观看', review: '（请在此处填写你的观后感）', extra: '', ...fields };
	return `## 🎬 ${title}

> **电影信息**

![宣传海报|350](https://image.tmdb.org/t/p/original/a.jpg)

- **类型**: 剧情
- **TMDB ID**: ${f.id}
- **TMDB链接**: https://www.themoviedb.org/movie/${f.id}
- **评分**: ★ 7.5/10（10人）
- **片长**: 100分钟
- **上映日期**: 2020-02-02
- **剧情简介**: 虚构的简介。

> **我的观看记录**

- **记录日期**: 2025-01-01
- **完成日期**: ${f.date}
- **我的评分**: ${f.rating}
- **观看平台**: ${f.platform}
- **观看状态**: ${f.status}
${f.extra}
> **观后感**

${f.review}

---`;
}

export function yearFile(year: number, records: string[], more: { front?: string; preface?: string } = {}): string {
	return `---
year: ${year}
total_movies: ${records.length}
total_tv_shows: 0
${more.front ?? ''}---

# ${year}年观影记录

${more.preface ?? ''}${records.join('\n\n')}
`;
}

/** The part of a year file that belongs to one record. */
export function block(text: string, title: string): string {
	const start = text.search(new RegExp(`^## (?:🎬 |📺 )?${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\r?$`, 'mu'));
	if (start === -1) throw new Error(`no record "${title}" in the file`);
	const next = text.indexOf('\n## ', start + 3);
	return text.substring(start, next === -1 ? text.length : next);
}
export function field(text: string, label: string): string | null {
	const match = text.match(new RegExp(`^- \\*\\*${label}\\*\\*:[^\\S\\r\\n]*(.*?)\\r?$`, 'm'));
	return match ? match[1]! : null;
}
/** Every line of `before` must still be in `after`, as often as before. */
export function lostLines(before: string, after: string): string[] {
	const count = new Map<string, number>();
	for (const line of after.split(/\r?\n/)) count.set(line.trim(), (count.get(line.trim()) ?? 0) + 1);
	const lost: string[] = [];
	for (const line of before.split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean)) {
		const left = count.get(line) ?? 0;
		if (left === 0) lost.push(line);
		else count.set(line, left - 1);
	}
	return lost;
}
