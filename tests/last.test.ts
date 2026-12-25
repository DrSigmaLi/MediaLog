// @ts-nocheck
/** What the reviews of 25 December 2026 still found untested: mostly series added from the command palette. */
process.env.TZ = 'Australia/Sydney';
import test from 'node:test';
import assert from 'node:assert/strict';
import { insertRecord } from 'medialog-src/sort-records';
import { TFolder } from 'obsidian';
import { Session, GAMES, BOOKS, Y2025, record, yearFile, block, field, movie, show, season, settle } from './helpers';

const filled = { date: '2025-05-05', rating: '8', platform: '影院', status: '已看完', review: '很好看。' };
const done = { status: 'completed', watchDate: '2025-07-07', rating: '9', platform: '流媒体' };
const failed = (s: Session) => s.notices.filter((notice) => notice.includes('失败'));
const cutShort = '上\n\n---\n\n## 下半部\n\n结尾';

/** A disk whose clock moves in large steps, as on some memory cards: the next write gets the same time as the last. */
function stopClock(s: Session, path: string): void {
	const file = s.app.vault.getAbstractFileByPath(path);
	const now = file.stat.mtime;
	Object.defineProperty(file.stat, 'mtime', { get: () => now, set() {} });
}

test('L01 a fault after a season was saved does not ask for it again', async () => {
	const s = await Session.start();
	s.app.workspace.openLinkText = async () => { throw new Error('cannot open'); };
	await s.addSeason(show('剧'), season(1), done, 'command');
	assert.match(s.text(Y2025), /## 📺 剧 - 第 1 季/);
	assert.equal(s.dialog, undefined);
});

test('L02 without a date the year typed for a season chooses the file', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	await s.addSeason(show('剧'), season(1), { status: 'completed', watchDate: '', year: '2025' }, 'command');
	assert.match(s.text(Y2025), /## 📺 剧 - 第 1 季/);
});

test('L03 two seasons of one series with posters kept on disk have one each', async () => {
	const s = await Session.start({}, { posterCacheEnabled: true });
	const series = show('剧', { seasons: [1, 2].map((n) => ({ ...season(n), episode_count: 3 })) });
	for (const n of [1, 2]) await s.addSeason(series, season(n), done, 'command');
	const posters = [...s.text(Y2025).matchAll(/宣传海报\|350\]\((.*?)\)/g)].map((match) => match[1]);
	assert.equal(posters.length, 2);
	assert.equal(new Set(posters).size, 2, posters.join(' '));
	for (const poster of posters) assert.ok(s.app.vault.getAbstractFileByPath(poster), poster);
});

test('L04 the dialogs for a new film and a new season refuse a review that would not come back whole', async () => {
	for (const add of [
		(s: Session) => s.addMovie(movie('新片'), { ...done, review: cutShort }),
		(s: Session) => s.addSeason(show('剧'), season(1), { ...done, review: cutShort })
	]) {
		const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
		const before = s.text(Y2025);
		await add(s);
		assert.equal(s.text(Y2025), before);
		assert.equal(failed(s).length, 1);
		assert.equal(s.shown('review'), cutShort);
	}
});

test('L05 a game is stored as a game and a book as a book, each with its genre', async () => {
	const s = await Session.start();
	await s.addGame({ recordTitle: '游戏', platform: 'PC' });
	s.openAddBook();
	await s.submit({ recordTitle: '书', type: '小说' });
	const [game] = JSON.parse(s.text(GAMES));
	const [book] = JSON.parse(s.text(BOOKS));
	assert.notEqual(game.type, book.type);
	assert.match(game.type, /game/);
	assert.match(book.type, /book/);
	assert.deepEqual([game.genres, book.genres], [['PC'], ['小说']]);
});

test('L06 half a point of the own rating is shown on the card', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { ...filled, rating: '8.5' })]) });
	assert.match(s.cards()[0].element.all().map((el: any) => el.textContent).join(' '), /8\.5/);
});

test('L07 the rating of a season is the mean of its episodes, not the rating of the series', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	const episodes = [5, 6, 7].map((vote, n) => ({ episode_number: n + 1, name: `E${n}`, air_date: null, vote_average: vote }));
	await s.addSeason(show('剧', { vote_average: 9 }), season(1, { episodes }), done);
	const text = block(s.text(Y2025), '剧 - 第 1 季');
	assert.deepEqual([field(text, '剧评分')!.slice(0, 5), field(text, '季评分')], ['★ 9.0', '★ 6.0/10']);
});

test('L08 the wall shows an edit and a new game although the clock of the disk did not move on', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]), [GAMES]: '[{"title": "旧游戏"}]' });
	stopClock(s, Y2025);
	await s.edit('甲', { review: '重写' });
	s.openCard('甲');
	assert.equal(s.shown('review'), '重写');
	s.dialog.close();
	await s.chooseTab(1);
	stopClock(s, GAMES);
	await s.addGame({ recordTitle: '新游戏' });
	assert.deepEqual(s.titles().sort(), ['新游戏', '旧游戏'].sort());
});

test('L09 a review that would turn into a record without the sign of a film is refused as well', async () => {
	const review = '还有\n\n## 某片\n\n- **TMDB ID**: 7\n\n真的。';
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	const before = s.text(Y2025);
	await s.edit('甲', { review });
	assert.equal(s.text(Y2025), before);
	assert.equal(s.shown('review'), review);
});

test('L10 two films added at the same moment make the file of their year once, and both are in it', async () => {
	const s = await Session.start();
	const create = s.app.vault.create.bind(s.app.vault);
	let made = 0;
	s.app.vault.create = (path: string, text: string) => { made++; return create(path, text); };
	for (const title of ['片一', '片二']) {
		await s.openAddMovie(movie(title));
		s.fill(done);
		s.press();
	}
	await settle();
	assert.equal(made, 1);
	assert.deepEqual([...s.text(Y2025).matchAll(/^## 🎬 (.*)$/gm)].map((match) => match[1]).sort(), ['片一', '片二']);
});

test('L11 English records are found by the filter of a Chinese wall', async () => {
	const english = (title: string, status: string) => `## 🎬 ${title}\n\n### Movie Info\n\n- **TMDB ID**: 7\n\n### My Watch Record\n\n- **Status**: ${status}\n\n### Review\n\nGood.\n\n---`;
	const s = await Session.start({ [Y2025]: yearFile(2025, [english('Seen', 'Watched'), english('Later', 'To Watch'), english('Now', 'Watching')]) });
	for (const [status, title] of [['已看完', 'Seen'], ['计划观看', 'Later'], ['正在观看', 'Now']]) {
		s.view.selectedStatus = s.view.getStatusGroup(status);
		s.view.renderFilteredView(s.view.containerEl.children[1]);
		assert.deepEqual(s.titles(), [title]);
	}
});

test('L12 a folder with the name of the year file is reported, and the typed text comes back', async () => {
	const s = await Session.start();
	const folder = new TFolder(Y2025);
	const find = s.app.vault.getAbstractFileByPath.bind(s.app.vault);
	s.app.vault.getAbstractFileByPath = (path: string) => path === Y2025 ? folder : find(path);
	await s.addMovie(movie('新片'), { ...done, review: '写了很久。' });
	assert.match(failed(s)[0], /不是文件/);
	assert.equal(s.shown('review'), '写了很久。');
	assert.ok(!s.app.vault.disk.has(Y2025));
});

test('L13 a section of the user\'s own whose heading only begins like "Review" is not part of the review', async () => {
	for (const own of ['### 观后感补充\n\n又看了一遍。\n\n---', '## Review of the year\n\nGood.\n\n---']) {
		const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled), own]) });
		s.openCard('甲');
		assert.equal(s.shown('review'), '很好看。');
		await s.submit({ review: '重写。' });
		assert.ok(s.text(Y2025).includes(`重写。\n\n---\n\n${own}\n`));
	}
});

test('L14 a line of dashes that the user put above the record\'s own section does not end the record', async () => {
	const small = record('甲', filled).replace(/^> \*\*(.*)\*\*$/gm, '### $1').replace('### 我的观看记录', '---\n\n### 我的观看记录').replace('### 观后感', '---\n\n### 观后感');
	const s = await Session.start({ [Y2025]: yearFile(2025, [small]) });
	s.openCard('甲');
	assert.deepEqual([s.shown('rating'), s.shown('platform'), s.shown('review')], ['8', '影院', '很好看。']);
	await s.submit({ rating: '3' });
	assert.equal(s.text(Y2025), yearFile(2025, [small.replace('**: 8\n', '**: 3\n')]));
});

test('L20 a summary below the last record stays the end of the file when a record is added', () => {
	const record = (title, date) => `## 🎬 ${title}\n\n### 电影信息\n\n- **TMDB ID**: 1\n\n### 我的观看记录\n\n- **完成日期**: ${date}\n\n### 观后感\n\n好看。\n\n---\n`;
	const summary = '# 年度总结\n\n今年看得不多。';
	for (const [first, second] of [['2026-03-01', '2026-01-01'], ['2026-01-01', '2026-03-01']]) {
		for (const added of ['', '2026-02-01']) {
			const after = insertRecord(`# 2026年观影记录\n\n${record('甲', first)}\n${record('乙', second)}\n${summary}\n`, record('新', added));
			assert.ok(after.endsWith(`\n\n${summary}`), after);
			assert.equal(after.split('## 🎬').length, 4);
		}
	}
	// below another record it belongs to that record and goes with it
	const middle = insertRecord(`${record('甲', '2026-03-01')}\n## 待办\n\n补票根。\n\n${record('乙', '2026-01-01')}`, record('新', '2026-02-01'));
	assert.ok(middle.indexOf('补票根') < middle.indexOf('🎬 新'));
	// a record without its line of dashes would take the summary into its review: then nothing is moved
	const open = record('甲', '').replace('\n---\n', '');
	const kept = insertRecord(`${open}\n${record('乙', '2026-01-01')}\n${summary}\n`, record('新', '2026-02-01'));
	assert.ok(kept.trimEnd().endsWith('好看。') && kept.includes(`---\n\n${summary}`), kept);
});
