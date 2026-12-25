// @ts-nocheck
/** What the other tests did not notice when the code was broken on purpose (25 December 2026). */
process.env.TZ = 'Australia/Sydney';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { web } from 'obsidian';
import { getMovieDetails, getSeasonDetails } from 'medialog-src/tmdb-api';
import { SeasonModal } from 'medialog-src/season-modal';
import { Session, FOLDER, GAMES, BOOKS, Y2025, record, yearFile, block, field, movie, show, season, answerMovie, settle } from './helpers';

const filled = { date: '2025-05-05', rating: '8', platform: '影院', status: '已看完', review: '很好看。' };
const done = { status: 'completed', watchDate: '2025-07-07', rating: '9', platform: '流媒体' };
const tab = (s: Session, index: number) =>
	s.view.containerEl.children[1].all().filter((el: any) => el.cls.startsWith('movielog-mode-tab '))[index].click();
const redraw = (s: Session) => s.view.renderFilteredView(s.view.containerEl.children[1]);
const failed = (s: Session) => s.notices.filter((notice) => notice.includes('失败'));

test('G01 the same review typed on two devices is stored once', async () => {
	const before = yearFile(2025, [record('甲', filled)]);
	const s = await Session.start({ [Y2025]: before });
	s.openCard('甲');
	s.app.vault.putExternally(Y2025, before.replace('很好看。', '两边都写了这句。'));
	await s.submit({ review: '两边都写了这句。' });
	assert.equal(s.text(Y2025).split('两边都写了这句。').length - 1, 1);
});

test('G02 of two records with one title the right one is edited after blank lines around them changed', async () => {
	const [one, two] = [record('甲', filled), record('甲', { ...filled, id: '2', date: '2025-04-04' })];
	const s = await Session.start({ [Y2025]: yearFile(2025, [one, two]) });
	s.openCard('甲', 0);
	s.app.vault.putExternally(Y2025, yearFile(2025, [`${one}\n\n`, two]));
	await s.submit({ rating: '3' });
	assert.deepEqual(failed(s), []);
	assert.equal(s.text(Y2025), yearFile(2025, [`${one.replace('**: 8\n', '**: 3\n')}\n\n`, two]));
});

test('G03 every status is stored and opens again as it was chosen', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	for (const [status, text] of [['watching', '正在观看'], ['dropped', '已弃剧'], ['planned', '计划观看'], ['completed', '已看完']]) {
		await s.edit('甲', { status });
		assert.equal(field(s.text(Y2025), '观看状态'), text);
		s.openCard('甲');
		assert.equal(s.shown('status'), status);
		s.dialog.close();
	}
});

test('G04 a review that would not come back whole is refused, and the typed text stays in the dialog', async () => {
	for (const review of ['开头\n\n> **我的观看记录**\n\n- **我的评分**: 三星', '上\n\n---\n\n## 下半部\n\n结尾']) {
		const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
		const before = s.text(Y2025);
		await s.edit('甲', { review });
		assert.equal(s.text(Y2025), before);
		assert.equal(failed(s).length, 1);
		assert.equal(s.shown('review'), review);
	}
});

test('G05 a season is stored with its own number, poster, link and what was typed', async () => {
	const s = await Session.start();
	const [one, two] = [show('剧一'), show('剧二')];
	const typed = { watchDate: '2025-07-07', rating: '7', platform: '电视' };
	await s.addSeason(one, season(1), { ...typed, status: 'completed' });
	await s.addSeason(two, season(2), { ...typed, status: 'watching' });
	const labels = ['完成日期', '观看进度', '我的评分', '观看平台', '观看状态', '季名'];
	const [first, second] = ['剧一 - 第 1 季', '剧二 - 第 2 季'].map((title) => block(s.text(Y2025), title));
	assert.deepEqual(labels.map((label) => field(first, label)), ['2025-07-07', '3/3集', '7', '电视', '已看完', '第 1 季']);
	assert.deepEqual(labels.map((label) => field(second, label)), ['', '0/3集', '7', '电视', '正在观看', '第 2 季']);
	assert.match(second, /\/season2\.jpg\)/);
	assert.equal(field(second, 'TMDB链接'), `https://www.themoviedb.org/tv/${two.id}/season/2`);
});

test('G06 a film that is only planned gets no date of completion, and keeps the other fields', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	await s.addMovie(movie('新片'), { ...done, status: 'planned' });
	const text = block(s.text(Y2025), '新片');
	assert.deepEqual(['完成日期', '我的评分', '观看平台', '观看状态'].map((label) => field(text, label)), ['', '9', '流媒体', '计划观看']);
});

test('G07 everything typed for a game or a book is stored in its own list', async () => {
	const s = await Session.start();
	const typed = { playDate: '2025-03-04', rating: '9', status: 'completed', sourceUrl: 'https://example.org/g', poster: 'https://example.org/g.jpg', review: '写了很久。' };
	await s.addGame({ recordTitle: '游戏', platform: 'PC', ...typed });
	const { playDate, ...rest } = typed;
	s.openAddBook();
	await s.submit({ recordTitle: '书', type: '小说', readDate: playDate, ...rest });
	for (const [path, title, category] of [[GAMES, '游戏', 'PC'], [BOOKS, '书', '小说']]) {
		const list = JSON.parse(s.text(path));
		assert.equal(list.length, 1);
		const { title: t, category: c, watch_date, year, personal_rating, watch_status, tmdb_link, poster, review } = list[0];
		assert.deepEqual([t, c, watch_date, year, personal_rating, watch_status, tmdb_link, poster, review],
			[title, category, '2025-03-04', '2025', 9, 'completed', typed.sourceUrl, typed.poster, typed.review]);
	}
});

test('G08 a game without a title is not stored', async () => {
	const s = await Session.start({ [GAMES]: '[]\n' });
	await s.addGame({ recordTitle: '  ', review: '写了很久。' });
	assert.equal(s.text(GAMES), '[]\n');
	assert.equal(s.shown('review'), '写了很久。');
});

test('G09 when a book cannot be stored the typed text comes back', async () => {
	const s = await Session.start({ [BOOKS]: '{"books": []}' });
	s.openAddBook();
	await s.submit({ recordTitle: '新书', review: '写了很久。' });
	assert.equal(s.text(BOOKS), '{"books": []}');
	assert.deepEqual([s.shown('recordTitle'), s.shown('review')], ['新书', '写了很久。']);
});

test('G10 a game that was just added stands on the wall', async () => {
	const s = await Session.start({ [GAMES]: '[{"title": "旧游戏"}]' });
	await s.chooseTab(1);
	await s.addGame({ recordTitle: '新游戏' });
	assert.deepEqual(s.titles().sort(), ['新游戏', '旧游戏'].sort());
});

test('G11 a fault in drawing the wall is not reported as a failed save', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	const quiet = mock.method(console, 'error', () => {});
	try {
		s.openCard('甲');
		s.view.renderFilteredView = () => { throw new Error('cannot draw'); };
		await s.submit({ rating: '9' });
	} finally {
		quiet.mock.restore();
	}
	assert.equal(field(s.text(Y2025), '我的评分'), '9');
	assert.deepEqual(failed(s), []);
	assert.equal(s.dialog, undefined, 'the dialog does not ask again');
});

test('G12 a file that could not be made once can be made at the next try', async () => {
	const s = await Session.start();
	const create = s.app.vault.create;
	s.app.vault.create = async () => { throw new Error('disk full'); };
	await s.addGame({ recordTitle: '新游戏' });
	assert.equal(failed(s).length, 1);
	s.app.vault.create = create;
	s.press();
	await settle();
	assert.deepEqual(JSON.parse(s.text(GAMES)).map((entry: any) => entry.title), ['新游戏']);
});

test('G13 when a season cannot be stored, the dialog of the command comes back', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	s.app.vault.breakNextWrite = { path: Y2025, keep: 10 };
	await s.addSeason(show('剧'), season(1), { ...done, platform: '电影节' }, 'command');
	assert.equal(failed(s).length, 1);
	assert.equal(s.shown('platform'), '电影节');
});

test('G14 the wall follows changes made outside the plugin, and only those in its own folder', async () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
		const outside = async (path: string, text: string) => {
			const handlers = s.app.vault.handlers[s.app.vault.disk.has(path) ? 'modify' : 'create'];
			s.app.vault.putExternally(path, text);
			for (const handler of handlers) handler(s.app.vault.getAbstractFileByPath(path));
			mock.timers.tick(300);
			await settle();
		};
		await outside(Y2025, yearFile(2025, [record('乙', filled)]));
		assert.deepEqual(s.titles(), ['乙'], 'a changed file');
		await outside(`${FOLDER}/2024.md`, yearFile(2024, [record('丙', { ...filled, date: '2024-05-05' })]));
		assert.deepEqual(s.titles(), ['乙', '丙'], 'a new file');
		s.view.renderFilteredView = () => assert.fail('a note somewhere else must not redraw the wall');
		await outside('Notes/2025.md', 'x');
		// After a record was added, changes to the same file are still seen.
		delete s.view.renderFilteredView;
		await s.addMovie(movie('新片'), done, 'command');
		mock.timers.tick(300);
		await settle();
		await outside(Y2025, yearFile(2025, [record('丁', filled)]));
		assert.deepEqual(s.titles(), ['丁', '丙']);
	} finally {
		mock.timers.reset();
	}
});

test('G15 a year file that cannot be read does not empty the wall', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	const quiet = mock.method(console, 'error', () => {});
	try {
		s.app.vault.putExternally(`${FOLDER}/2024.md`, 'x');
		s.app.vault.disk.delete(`${FOLDER}/2024.md`); // the index still lists it
		await s.chooseTab(0);
	} finally {
		quiet.mock.restore();
	}
	assert.deepEqual(s.titles(), ['甲']);
});

test('G16 only year files in the chosen folder are read', async () => {
	const other = (title: string) => yearFile(2025, [record(title, filled)]);
	const s = await Session.start({
		[Y2025]: other('甲'), [`${FOLDER} old/2025.md`]: other('旧文件夹'), [`${FOLDER}/2025 草稿.md`]: other('草稿'), [`${FOLDER}/20251.md`]: other('五位数')
	});
	assert.deepEqual(s.titles(), ['甲']);
});

test('G17 only the brackets at the end of a title are left out on the card', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲 (上) 乙 (2020)', filled)]) });
	assert.deepEqual(s.titles(), ['甲 (上) 乙']);
});

test('G18 a settings file that can no longer be read leaves the settings in use alone', async () => {
	const s = await Session.start({}, { defaultSaveFolder: 'Neu/Filme' });
	s.plugin.data = undefined;
	await s.plugin.onExternalSettingsChange();
	assert.equal(s.plugin.settings.defaultSaveFolder, 'Neu/Filme');
});

test('G19 an open wall uses the settings that came from another device', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]), 'Neu/2025.md': yearFile(2025, [record('乙', filled)]) });
	s.plugin.data = { ...s.plugin.data, defaultSaveFolder: 'Neu' };
	await s.plugin.onExternalSettingsChange();
	await s.chooseTab(0);
	assert.deepEqual(s.titles(), ['乙']);
});

test('G20 an answer of TMDB is kept for one day, for its own language and its own season', async () => {
	mock.timers.enable({ apis: ['Date'], now: new Date('2026-01-01T00:00:00Z') });
	try {
		const film = movie('旧名');
		answerMovie(film);
		const title = async (language: string) => (await getMovieDetails(film.id, 'key', language)).title;
		assert.equal(await title('zh-CN'), '旧名');
		answerMovie({ ...film, title: '新名' });
		mock.timers.setTime(Date.parse('2026-01-01T23:59:00Z'));
		assert.equal(await title('zh-CN'), '旧名');
		assert.equal(await title('en-US'), '新名');
		mock.timers.setTime(Date.parse('2026-01-02T00:01:00Z'));
		assert.equal(await title('zh-CN'), '新名');
		for (const n of [1, 2]) {
			web.answers[`/3/tv/${film.id}/season/${n}`] = season(n);
			assert.equal((await getSeasonDetails(film.id, n, 'key')).season_number, n);
		}
	} finally {
		mock.timers.reset();
	}
});

test('G21 an error of TMDB is reported and not stored as a film', async () => {
	const film = movie('片');
	web.answers[`/3/movie/${film.id}`] = { success: false };
	web.status[`/3/movie/${film.id}`] = 500;
	await assert.rejects(getMovieDetails(film.id, 'key'), /500/);
	delete web.status[`/3/movie/${film.id}`];
	answerMovie(film);
	assert.equal((await getMovieDetails(film.id, 'key')).title, '片');
});

test('G22 when the poster cannot be downloaded the record keeps the address of the poster', async () => {
	const s = await Session.start({}, { posterCacheEnabled: true });
	const film = movie('新片');
	await s.openAddMovie(film, 'command');
	delete web.answers[`/t/p/original${film.poster_path}`];
	const quiet = mock.method(console, 'error', () => {});
	try { await s.submit(done); } finally { quiet.mock.restore(); }
	assert.ok(s.text(Y2025).includes(`(https://image.tmdb.org/t/p/original${film.poster_path})`));
});

test('G23 choosing two tabs quickly shows the cards of the last one', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]), [GAMES]: '[{"title": "游戏"}]' });
	await s.chooseTab(1);
	s.app.vault.putExternally(Y2025, yearFile(2025, [record('乙', filled)])); // has to be read again, the games do not
	tab(s, 0);
	tab(s, 1);
	await settle();
	assert.deepEqual(s.titles(), ['游戏']);
});

test('G24 filter, search and order of the wall', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [
		record('甲', { ...filled, rating: '3', date: '2025-01-01', review: '管家' }),
		record('乙', { rating: '9', date: '2025-03-03', status: '正在观看' }),
		record('丙', { rating: '', date: '2025-02-02' }).replace('- **记录日期**: 2025-01-01\n', '') // 7.5 at TMDB
	]) });
	const order = (by: string, direction: string) => {
		Object.assign(s.view, { selectedSort: by, selectedSortDirection: direction });
		redraw(s);
		return s.titles().join('');
	};
	assert.equal(order('watch_date', 'desc'), '乙丙甲');
	assert.equal(order('watch_date', 'asc'), '甲丙乙');
	assert.equal(order('rating', 'desc'), '乙丙甲', 'the own rating goes before the one of TMDB');
	for (const turn of [1, 2]) {
		assert.equal(order('added_date', 'desc').at(-1), '丙', 'without the day of the record: last');
		assert.equal(order('added_date', 'asc').at(-1), '丙');
		s.view.allRecords.reverse(); // the order in the file must not matter
	}
	s.view.searchQuery = '管家';
	assert.equal(order('watch_date', 'desc'), '甲');
	s.view.searchQuery = '';
	for (const [status, titles] of [['正在观看', '乙'], ['已看完', '甲'], ['计划观看', '丙']]) {
		s.view.selectedStatus = s.view.getStatusGroup(status);
		assert.equal(order('watch_date', 'desc'), titles, status);
	}
});

test('G25 the stars follow the rating and stop at five', async () => {
	const s = await Session.start();
	assert.deepEqual([0, 6, 7, 10, 85].map((score) => s.view.renderStars(score)), ['☆☆☆☆☆', '★★★☆☆', '★★★☆☆', '★★★★★', '★★★★★']);
});

test('G26 the extras of a series (season 0) are not offered as a season', async () => {
	const s = await Session.start();
	const modal = new SeasonModal(s.app, show('剧', { seasons: [0, 1, 2].map((n) => ({ season_number: n, name: String(n), episode_count: 1 })) }), () => {});
	modal.open();
	assert.equal(modal.contentEl.all().filter((el) => el.cls === 'movielog-season-item').length, 2);
});

test('G27 lines like fields in a section of the user\'s own do not count, whatever its heading', async () => {
	const bare = record('甲', filled).replace('> **观后感**\n\n很好看。\n\n', '');
	for (const own of ['## 笔记\n\n- **我的评分**: 平均 7', '# 笔记\n\n- **我的评分**: 平均 7']) {
		const s = await Session.start({ [Y2025]: yearFile(2025, [bare, own]) });
		s.openCard('甲');
		assert.equal(s.shown('rating'), '8');
	}
});

test('G28 fields below a review that holds dashes and a heading are still found', async () => {
	const [info, rest] = record('甲', filled).split('> **我的观看记录**');
	const [watch] = rest!.split('> **观后感**');
	const turned = `${info}> **观后感**\n\n上\n\n---\n\n## 剧透\n\n下\n\n> **我的观看记录**${watch}---`;
	const s = await Session.start({ [Y2025]: yearFile(2025, [turned]) });
	s.openCard('甲');
	assert.deepEqual([s.shown('rating'), s.shown('platform')], ['8', '影院']);
});

test('G29 a line of dashes in the review of a record without a closing line does not cut the review', async () => {
	const open = record('甲', filled).replace(/\n\n---$/, '');
	const s = await Session.start({ [Y2025]: yearFile(2025, [open]) });
	await s.edit('甲', { review: '上\n\n---\n\n下' });
	s.openCard('甲');
	assert.equal(s.shown('review'), '上\n\n---\n\n下');
});

test('G30 a new review changes nothing around it, extra blank lines included', async () => {
	for (const blank of ['\n\n', '\n\n\n\n']) {
		const before = yearFile(2025, [record('甲', filled).replace('很好看。\n\n', `很好看。${blank}`), record('乙', { ...filled, id: '2' })]);
		const s = await Session.start({ [Y2025]: before });
		await s.edit('甲', { review: '新的。' });
		assert.equal(s.text(Y2025), before.replace('很好看。', '新的。'));
	}
});

test('G31 the missing review section of an English record gets the heading of its kind', async () => {
	for (const [info, heading] of [['Movie Info', 'Review'], ['Season Info', 'Season Notes']]) {
		const text = `## Invented\n\n### ${info}\n\n- **TMDB ID**: 7\n\n### My Watch Record\n\n- **Status**: Watched\n\n---\n`;
		const s = await Session.start({ [Y2025]: text }, { uiLanguage: 'en-US' });
		await s.edit('Invented', { review: 'Good.' });
		assert.ok(s.text(Y2025).includes(`\n\n### ${heading}\n\nGood.\n`), s.text(Y2025));
	}
});

test('G32 a new film stands above one of the same day, and below a later one written by hand', async () => {
	const hand = '## 手写的\n\n- **完成日期**: 2025-08-08\n\n---';
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { ...filled, date: '2025-07-07' }), hand]) });
	await s.addMovie(movie('新片'), done);
	assert.deepEqual([...s.text(Y2025).matchAll(/^## (.*)$/gm)].map((match) => match[1]), ['手写的', '🎬 新片', '🎬 甲']);
	assert.equal(s.text(Y2025).match(/\n\n## /g)?.length, 3, 'a blank line above each');
});

test('G33 two games added at the same moment make their new file once', async () => {
	const s = await Session.start();
	const create = s.app.vault.create.bind(s.app.vault);
	let made = 0;
	s.app.vault.create = (path: string, text: string) => { made++; return create(path, text); };
	for (const title of ['一', '二']) {
		s.openAddGame();
		s.fill({ recordTitle: title });
		s.press();
	}
	await settle();
	assert.equal(made, 1);
	assert.equal(JSON.parse(s.text(GAMES)).length, 2);
});

test('G34 the dialog for a new film refuses a review that would turn into a record, too', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	const before = s.text(Y2025);
	await s.addMovie(movie('新片'), { ...done, review: '还有\n\n## 🎬 另一部\n\n真的。' });
	assert.equal(s.text(Y2025), before);
	assert.match(s.shown('review'), /另一部/);
});

test('G35 two films with posters kept on disk have one each', async () => {
	const s = await Session.start({}, { posterCacheEnabled: true });
	await s.addMovie(movie('片一'), done, 'command');
	await s.addMovie(movie('片二'), done, 'command');
	const posters = [...s.text(Y2025).matchAll(/宣传海报\|350\]\((.*?)\)/g)].map((match) => match[1]);
	assert.equal(new Set(posters).size, 2, posters.join(' '));
});

test('G36 a section of the user\'s own under a small heading is not the review, and survives a new review', async () => {
	for (const own of ['### 五月待看\n\n- [ ] 沙丘\n\n---', '###### 小字\n\n一句。\n\n---']) {
		const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled), own, record('乙', { ...filled, id: '2' })]) });
		s.openCard('甲');
		assert.equal(s.shown('review'), '很好看。');
		await s.submit({ review: '重写。' });
		assert.ok(s.text(Y2025).includes(`重写。\n\n---\n\n${own}\n`));
	}
});
