// @ts-nocheck
/** Adding a film or series record to a year file. */
process.env.TZ = 'Australia/Sydney';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { Session, FOLDER, Y2025, Y2026, record, yearFile, block, field, lostLines, movie, show, season, settle } from './helpers';

const filled = { date: '2025-05-05', rating: '8', platform: '影院', status: '已看完', review: '很好看。' };
const done = { status: 'completed', watchDate: '2025-07-07', rating: '9', platform: '流媒体' };
const crlf = (text: string) => text.replace(/\n/g, '\r\n');

test('control: adding to a plain file keeps every line and counts one more', async () => {
	const before = yearFile(2025, [record('甲', filled)]);
	const s = await Session.start({ [Y2025]: before });
	await s.addMovie(movie('新片'), { ...done, review: '好。' });
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['total_movies: 1']);
	assert.match(s.text(Y2025), /total_movies: 2/);
	assert.deepEqual(s.titles().sort(), ['新片', '甲'].sort());
});

test('control: the first record of a year makes the file', async () => {
	const s = await Session.start();
	await s.addMovie(movie('新片'), done, 'command');
	assert.match(s.text(Y2025), /^---\nyear: 2025\ntotal_movies: 1\ntotal_tv_shows: 0\n---\n\n# 2025年观影记录\n\n## 🎬 新片\n/);
});

test('A01 text above the title of the file survives', async () => {
	const before = yearFile(2025, [record('甲', filled)]).replace('# 2025年', '> 我的年度目标：五十部。\n\n[[索引]]\n\n# 2025年');
	const s = await Session.start({ [Y2025]: before });
	await s.addMovie(movie('新片'), done);
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['total_movies: 1']);
});

test('A02 front matter survives in a file with Windows line ends, and so do the line ends', async () => {
	const before = crlf(yearFile(2025, [record('甲', filled)], { front: 'tags: [电影]\nowner: 我\n' }));
	const s = await Session.start({ [Y2025]: before });
	await s.addMovie(movie('新片'), done);
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['total_movies: 1']);
	assert.ok(s.text(Y2025).startsWith('---\r\n'));
	assert.doesNotMatch(s.text(Y2025), /[^\r]\n/);
});

test('A03 records above a "# " line inside a review survive', async () => {
	const before = [record('甲', filled), record('乙', { ...filled, id: '2', review: '# 一句话\n\n很好。' })].join('\n\n') + '\n';
	const s = await Session.start({ [Y2025]: before });
	await s.addMovie(movie('新片'), done);
	assert.deepEqual(lostLines(before, s.text(Y2025)), []);
	assert.deepEqual(s.titles().sort(), ['新片', '甲', '乙'].sort());
});

test('A04 a second front matter block survives', async () => {
	const before = yearFile(2025, [record('甲', filled)]).replace('# 2025年', '---\nsynced_from: phone\n---\n\n# 2025年');
	const s = await Session.start({ [Y2025]: before });
	await s.addMovie(movie('新片'), done);
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['total_movies: 1']);
});

test('A05 front matter with a space after its dashes survives', async () => {
	const before = yearFile(2025, [record('甲', filled)]).replace('---\n\n#', '--- \n\n#');
	const s = await Session.start({ [Y2025]: before });
	await s.addMovie(movie('新片'), done);
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['total_movies: 1']);
});

test('A06 the preface stays above the records', async () => {
	const before = yearFile(2025, [record('甲', filled)], { preface: '今年的说明。\n\n' });
	const s = await Session.start({ [Y2025]: before });
	await s.addMovie(movie('新片'), done);
	const text = s.text(Y2025);
	assert.ok(text.indexOf('今年的说明。') < text.indexOf('## 🎬'), 'the preface moved below a record');
});

test('A07 a "## " heading inside a review stays with its record', async () => {
	const own = record('甲', { ...filled, review: '开头。\n\n## 剧透\n\n凶手是管家。' });
	const s = await Session.start({ [Y2025]: yearFile(2025, [own, record('乙', { ...filled, id: '2', date: '2025-04-04' })]) });
	await s.addMovie(movie('新片'), done);
	const text = s.text(Y2025);
	const at = text.indexOf('凶手是管家。');
	assert.ok(text.indexOf('## 🎬 甲') < at && at < text.indexOf('## 🎬 乙'), 'the text left its record');
});

test('A08 English records are sorted by date like Chinese ones', async () => {
	const settings = { uiLanguage: 'en-US' };
	const s = await Session.start({}, settings);
	await s.addMovie(movie('Older'), { ...done, watchDate: '2025-03-03' });
	await s.addMovie(movie('Newest'), { ...done, watchDate: '2025-09-09' });
	await s.addMovie(movie('Middle'), { ...done, watchDate: '2025-06-06' });
	assert.deepEqual([...s.text(Y2025).matchAll(/^## 🎬 (.*)$/gm)].map((match) => match[1]), ['Newest', 'Middle', 'Older']);
});

test('A09 the empty year file made by the first-run button gets its title and counts', async () => {
	const s = await Session.start({ [Y2025]: '' });
	await s.addMovie(movie('新片'), done);
	assert.match(s.text(Y2025), /^---\nyear: 2025\ntotal_movies: 1\n/);
});

test('A10 a change made by a sync program between reading and writing survives', async () => {
	const before = yearFile(2025, [record('甲', filled)]);
	const s = await Session.start({ [Y2025]: before });
	await s.openAddMovie(movie('新片'));
	s.app.vault.syncAtNextAccess = (path) => s.app.vault.putExternally(path, before.replace('很好看。', '手机上写的长评。'));
	await s.submit(done);
	assert.match(s.text(Y2025), /手机上写的长评。/);
	assert.match(s.text(Y2025), /## 🎬 新片/);
});

test('A11 two records added at the same moment both survive, also in a new year', async () => {
	for (const files of [{ [Y2025]: yearFile(2025, [record('甲', filled)]) }, {}]) {
		const s = await Session.start(files);
		await s.openAddMovie(movie('新片一'));
		const first = s.dialog;
		await s.openAddMovie(movie('新片二'));
		s.fill(done);
		s.press();
		s.app.modals = [first];
		s.fill(done);
		s.press();
		await settle();
		assert.match(s.text(Y2025), /## 🎬 新片一/);
		assert.match(s.text(Y2025), /## 🎬 新片二/);
	}
});

test('A12 a date typed another way still lands in a year file that the wall reads', async () => {
	for (const typed of ['5/6/2025', ' 2025-06-05', '2025年6月5日', '2025/6/5']) {
		const s = await Session.start({ [Y2025]: yearFile(2025, []) });
		await s.addMovie(movie('新片'), { ...done, watchDate: typed }, 'command');
		assert.match(s.text(Y2025), /## 🎬 新片/, typed);
		assert.deepEqual(s.app.vault.getFiles().map((file) => file.path), [Y2025], typed);
	}
});

test('A13 a cleared date stays empty instead of becoming today', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	await s.addMovie(movie('新片'), { status: 'completed', watchDate: '' });
	const file = s.app.vault.getFiles().find((entry) => s.text(entry.path).includes('新片'))!;
	assert.equal(field(block(s.text(file.path), '新片'), '完成日期'), '');
});

test('A14 without a date the year typed in the dialog chooses the file', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	await s.addMovie(movie('新片'), { status: 'completed', watchDate: '', year: '2025' }, 'command');
	assert.match(s.text(Y2025), /## 🎬 新片/);
});

test('A15 "today" is the day of this place, also on New Year morning', async () => {
	mock.timers.enable({ apis: ['Date'], now: new Date('2025-12-31T21:30:00Z') }); // 1 January 2026, 08:30 in Sydney
	try {
		const s = await Session.start();
		await s.addMovie(movie('元旦片'), { status: 'completed' }, 'command');
		assert.deepEqual(s.app.vault.getFiles().map((file) => file.path), [Y2026]);
		assert.equal(field(s.text(Y2026), '完成日期'), '2026-01-01');
		assert.equal(field(s.text(Y2026), '记录日期'), '2026-01-01');
	} finally {
		mock.timers.reset();
	}
});

test('A16 titles and overviews with special characters are stored as they are', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) }, { posterCacheEnabled: true });
	const title = '他说: "走" [$&] $1 (2) 🎉';
	await s.addMovie(movie(title, { overview: '第一段 $& $1\r\n\r\n第二段' }), { ...done, review: '$& $1' });
	assert.ok(s.text(Y2025).includes(`## 🎬 ${title}\n`));
	assert.ok(s.text(Y2025).includes('第一段 $& $1'));
	assert.ok(!s.text(Y2025).includes('\r'), 'line ends of the file stay as they were');
	assert.deepEqual(s.titles().length, 2);
});

test('A17 when the write fails the typed text comes back', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	await s.openAddMovie(movie('新片'));
	s.app.vault.breakNextWrite = { path: Y2025, keep: 100 };
	await s.submit({ ...done, review: '写了很久的观后感。' });
	assert.ok(s.notices.some((notice) => notice.startsWith('创建记录失败')));
	assert.equal(s.shown('review'), '写了很久的观后感。');
});

test('A18 seasons of one series and a film with the same number keep their own posters', async () => {
	const s = await Session.start({}, { posterCacheEnabled: true });
	const series = show('剧');
	await s.addSeason(series, season(1), done, 'command');
	const second = show('剧二', { id: series.id + 500 });
	await s.addSeason(second, season(2), done, 'command');
	await s.addMovie(movie('同号电影', { id: series.id }), done, 'command');
	const posters = [...s.text(Y2025).matchAll(/宣传海报\|350\]\((.*?)\)/g)].map((match) => match[1]);
	assert.equal(new Set(posters).size, 3, posters.join(' '));
});

test('A19 a folder typed with backslashes works for the second record too', async () => {
	const s = await Session.start({}, { defaultSaveFolder: 'Media\\Movie Tracker\\MovieLog\\' });
	await s.addMovie(movie('新片一'), done);
	await s.addMovie(movie('新片二'), done);
	assert.match(s.text(Y2025), /新片一/);
	assert.match(s.text(Y2025), /新片二/);
	assert.equal(s.titles().length, 2);
});

test('A20 adding the same film twice makes two records and touches neither', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	const film = movie('重看');
	await s.addMovie(film, { ...done, review: '第一遍。' });
	await s.addMovie(film, { ...done, watchDate: '2025-08-08', review: '第二遍。' });
	assert.match(s.text(Y2025), /第一遍。/);
	assert.match(s.text(Y2025), /第二遍。/);
	assert.equal(s.titles().length, 2);
});

test('A21 a year file cut off in the middle keeps what it has when a record is added', async () => {
	const whole = yearFile(2025, [record('甲', filled), record('乙', { ...filled, id: '2' })]);
	const cut = whole.substring(0, whole.length - 80);
	const s = await Session.start({ [Y2025]: cut });
	await s.addMovie(movie('新片'), done);
	assert.deepEqual(lostLines(cut, s.text(Y2025)), ['total_movies: 2']);
});

test('A22 the first-run button overwrites nothing', async () => {
	const s = await Session.start();
	const year = `${FOLDER}/${new Date().getFullYear()}.md`;
	s.app.vault.disk.set(year, '磁盘上已有、索引还不知道的文件');
	await s.view.createDefaultMediaLibrary();
	assert.equal(s.text(year), '磁盘上已有、索引还不知道的文件');
});

test('A23 the review box takes the review of a new English record', async () => {
	const s = await Session.start({}, { uiLanguage: 'en-US' });
	await s.addMovie(movie('Invented'), { ...done, review: 'A long review.' });
	assert.match(s.text(Y2025), /A long review\./);
});

test('A24 a fault after the record was saved does not ask for it again', async () => {
	const s = await Session.start();
	s.app.workspace.openLinkText = async () => { throw new Error('cannot open'); };
	await s.addMovie(movie('新片'), done, 'command');
	assert.match(s.text(Y2025), /## 🎬 新片/);
	assert.equal(s.dialog, undefined);
});

test('A25 when the write fails, the dialog of the command comes back too', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	await s.openAddMovie(movie('新片'), 'command');
	s.app.vault.breakNextWrite = { path: Y2025, keep: 100 };
	await s.submit({ ...done, platform: '电影节' });
	assert.equal(s.shown('platform'), '电影节');
});

test('A26 only the counter in the front matter counts, not the same words in a review', async () => {
	const before = yearFile(2025, [record('甲', { review: '当时记着 total_movies: 3，不对。' })]);
	for (const [text, count] of [[before, 2], [before.replace(/^---[\s\S]*?\n---\n\n/, ''), null]] as const) {
		const s = await Session.start({ [Y2025]: text });
		await s.addMovie(movie('乙'), { watchDate: '2025-04-04' });
		assert.ok(s.text(Y2025).includes('当时记着 total_movies: 3，不对。'));
		assert.equal(s.text(Y2025).match(/^total_movies: (\d+)/m)?.[1] ?? null, count === null ? null : String(count));
	}
});
