// @ts-nocheck
/** Editing a film or series record through its card. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, Y2025, Y2026, record, yearFile, block, field, lostLines } from './helpers';

const filled = { date: '2025-05-05', rating: '8', platform: '影院', status: '已看完', review: '很好看。' };
const crlf = (text: string) => text.replace(/\n/g, '\r\n');

test('control: editing a fully filled record changes that record only', async () => {
	const before = yearFile(2025, [record('甲', filled), record('乙', { ...filled, id: '2' })]);
	const s = await Session.start({ [Y2025]: before });
	await s.edit('甲', { rating: '9' });
	assert.equal(s.text(Y2025), before.replace('- **我的评分**: 8\n', '- **我的评分**: 9\n'));
});

test('E01 filling an empty field keeps the line below it', async () => {
	const before = yearFile(2025, [record('甲')]);
	const s = await Session.start({ [Y2025]: before });
	await s.edit('甲', { status: 'completed', watchDate: '2025-05-05', rating: '8', platform: '影院', review: '好。' });
	const after = block(s.text(Y2025), '甲');
	assert.deepEqual(
		['完成日期', '我的评分', '观看平台', '观看状态'].map((label) => field(after, label)),
		['2025-05-05', '8', '影院', '已看完']
	);
});

test('E02 writing only a review into a planned record loses no line', async () => {
	const before = yearFile(2025, [record('甲')]);
	const s = await Session.start({ [Y2025]: before });
	await s.edit('甲', { review: '先记一句。' });
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['（请在此处填写你的观后感）']);
	assert.match(s.text(Y2025), /先记一句。/);
});

test('E03 the watch progress of a series survives an edit', async () => {
	const series = record('剧').replace('电影信息', '本季信息').replace('- **我的评分**', '- **观看进度**: 2/10集\n- **我的评分**');
	const s = await Session.start({ [Y2025]: yearFile(2025, [series]) });
	await s.edit('剧', { review: '第二集不错。' });
	assert.equal(field(s.text(Y2025), '观看进度'), '2/10集');
});

test('E04 editing an English record stores what was typed', async () => {
	const s = await Session.start({ [Y2025]: `---
year: 2025
---

# 2025 Media Log

## 🎬 Invented Film

> **Movie Info**

![Poster|350](https://image.tmdb.org/t/p/original/a.jpg)

- **Genres**: Drama
- **TMDB ID**: 7
- **Rating**: ★ 7.0/10（10人）
- **Runtime**: 100 min
- **Release Date**: 2020-02-02
- **Overview**: None.

> **My Watch Record**

- **Record Date**: 2025-01-01
- **Completed Date**: 
- **My Rating**: 
- **Platform**: 
- **Status**: Watching

> **Review**

Write your review here.

---
` }, { uiLanguage: 'en-US' });
	s.openCard('Invented Film');
	assert.equal(s.shown('status'), 'watching');
	await s.submit({ status: 'completed', watchDate: '2025-05-05', rating: '9', platform: 'Cinema', review: 'Good.' });
	const after = s.text(Y2025);
	assert.deepEqual(
		['Completed Date', 'My Rating', 'Platform', 'Status'].map((label) => field(after, label)),
		['2025-05-05', '9', 'Cinema', 'Watched']
	);
	assert.match(after, /> \*\*Review\*\*\n\nGood\.\n\n---/);
});

test('E05 a status the plugin does not know survives an edit of another field', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { ...filled, status: '想二刷' })]) });
	await s.edit('甲', { rating: '9' });
	assert.equal(field(s.text(Y2025), '观看状态'), '想二刷');
});

test('E06 a date on a record that is not completed survives an edit of another field', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { ...filled, status: '已弃剧' })]) });
	await s.edit('甲', { rating: '3' });
	assert.equal(field(s.text(Y2025), '完成日期'), '2025-05-05');
});

test('E07 a rating written as text survives an edit of another field, and is shown as written', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [
		record('甲', { ...filled, rating: '★★★★' }), record('乙', { ...filled, id: '2', rating: '8.5（二刷 9）' })
	]) });
	s.openCard('甲');
	assert.equal(s.shown('rating'), '★★★★');
	await s.submit({ platform: '流媒体' });
	await s.edit('乙', { platform: '流媒体' });
	assert.equal(field(block(s.text(Y2025), '甲'), '我的评分'), '★★★★');
	assert.equal(field(block(s.text(Y2025), '乙'), '我的评分'), '8.5（二刷 9）');
});

test('E08 fields and sections the plugin does not know survive an edit', async () => {
	const own = record('甲', { ...filled, extra: '- **同看的人**: 小明\n- **票价**: A$20\n', review: '很好看。\n\n### 台词\n\n> 「你好」' });
	const before = yearFile(2025, [own], { front: 'tags: [电影, "a: b"]\ncssclass: wide\n' });
	const s = await Session.start({ [Y2025]: before });
	await s.edit('甲', { rating: '9' });
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['- **我的评分**: 8']);
});

test('E09 a typed value is stored when the record lacks that line', async () => {
	const bare = record('甲', filled).replace('- **我的评分**: 8\n', '').replace('- **观看平台**: 影院\n', '');
	const s = await Session.start({ [Y2025]: yearFile(2025, [bare]) });
	await s.edit('甲', { rating: '9' });
	assert.equal(field(s.text(Y2025), '我的评分'), '9');
	assert.equal(field(s.text(Y2025), '完成日期'), '2025-05-05');
});

test('E10 a typed review is stored when the record has no review section', async () => {
	const bare = record('甲', filled).replace('> **观后感**\n\n很好看。\n\n', '');
	const s = await Session.start({ [Y2025]: yearFile(2025, [bare, record('乙', { ...filled, id: '2' })]) });
	await s.edit('甲', { review: '补写的观后感。' });
	assert.match(block(s.text(Y2025), '甲'), /补写的观后感。/);
	s.openCard('甲');
	assert.equal(s.shown('review'), '补写的观后感。');
});

test('E11 a review that starts right under its heading is shown and can be replaced', async () => {
	const tight = record('甲', filled).replace('> **观后感**\n\n很好看。', '### 观后感\n很好看。');
	const s = await Session.start({ [Y2025]: yearFile(2025, [tight]) });
	s.openCard('甲');
	assert.equal(s.shown('review'), '很好看。');
	await s.submit({ review: '很好看。还想再看。' });
	assert.match(s.text(Y2025), /很好看。还想再看。/);
});

test('E12 a file with Windows line ends is shown, and an edit keeps the line ends', async () => {
	const before = crlf(yearFile(2025, [record('甲', filled), record('乙', { ...filled, id: '2' })]));
	const s = await Session.start({ [Y2025]: before });
	assert.deepEqual(s.titles().sort(), ['乙', '甲'].sort());
	await s.edit('乙', { rating: '9', review: '两行\n观后感' });
	assert.doesNotMatch(s.text(Y2025), /[^\r]\n/);
	assert.deepEqual(lostLines(before, s.text(Y2025)), ['- **我的评分**: 8', '很好看。']);
});

test('E13 a file that starts with a byte order mark keeps it', async () => {
	const before = '\uFEFF' + yearFile(2025, [record('甲', filled)]);
	const s = await Session.start({ [Y2025]: before });
	await s.edit('甲', { rating: '9' });
	assert.equal(s.text(Y2025), before.replace('**: 8\n', '**: 9\n'));
});

test('E14 a change made by a sync program between reading and writing survives', async () => {
	const before = yearFile(2025, [record('甲', filled), record('乙', { ...filled, id: '2' })]);
	const s = await Session.start({ [Y2025]: before });
	s.openCard('甲');
	s.app.vault.syncAtNextAccess = (path) =>
		s.app.vault.putExternally(path, before.replace(/(乙[\s\S]*观看平台\*\*: )影院/, '$1手机上改的'));
	await s.submit({ rating: '9' });
	assert.equal(field(block(s.text(Y2025), '乙'), '观看平台'), '手机上改的');
	assert.equal(field(block(s.text(Y2025), '甲'), '我的评分'), '9');
});

test('E15 two edits at the same moment both survive', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled), record('乙', { ...filled, id: '2' })]) });
	s.openCard('甲');
	s.fill({ rating: '1' });
	s.press();
	s.openCard('乙');
	await s.submit({ rating: '2' });
	assert.equal(field(block(s.text(Y2025), '甲'), '我的评分'), '1');
	assert.equal(field(block(s.text(Y2025), '乙'), '我的评分'), '2');
});

test('E16 the right one of two records with the same title is edited after lines above were removed', async () => {
	const first = record('重看', { ...filled, id: '5', date: '2025-08-08', rating: '7' });
	const second = record('重看', { ...filled, id: '5', date: '2025-02-02', rating: '6' });
	const preface = '前言。'.repeat(20) + '\n\n';
	const s = await Session.start({ [Y2025]: yearFile(2025, [first, second], { preface }) });
	s.openCard('重看', 0);
	assert.equal(s.shown('rating'), '7');
	s.app.vault.putExternally(Y2025, yearFile(2025, [first, second]));
	await s.submit({ rating: '10' });
	const ratings = [...s.text(Y2025).matchAll(/我的评分\*\*: (.*)/g)].map((match) => match[1]);
	assert.deepEqual(ratings, ['10', '6']);
});

test('E17 a title that begins another title is not mixed up after the file changed', async () => {
	const long = record('沙海 2', { ...filled, id: '2', rating: '6' });
	const short = record('沙海', { ...filled, rating: '7' });
	const extra = record('新片', { ...filled, id: '3', rating: '5' });
	const s = await Session.start({ [Y2025]: yearFile(2025, [extra, short, long]) });
	s.openCard('沙海');
	s.app.vault.putExternally(Y2025, yearFile(2025, [short, long]));
	await s.submit({ rating: '10' });
	assert.equal(field(block(s.text(Y2025), '沙海 2'), '我的评分'), '6');
	assert.equal(field(block(s.text(Y2025), '沙海'), '我的评分'), '10');
});

test('E18 a field changed on another device while the dialog was open survives', async () => {
	const before = yearFile(2025, [record('甲', filled)]);
	const s = await Session.start({ [Y2025]: before });
	s.openCard('甲');
	s.app.vault.putExternally(Y2025, before.replace('影院', '手机上改的').replace('很好看。', '手机上写的长评。'));
	await s.submit({ rating: '9' });
	assert.equal(field(s.text(Y2025), '观看平台'), '手机上改的');
	assert.match(s.text(Y2025), /手机上写的长评。/);
	assert.equal(field(s.text(Y2025), '我的评分'), '9');
});

test('E19 a review changed on both sides keeps both texts', async () => {
	const before = yearFile(2025, [record('甲', filled)]);
	const s = await Session.start({ [Y2025]: before });
	s.openCard('甲');
	s.app.vault.putExternally(Y2025, before.replace('很好看。', '手机上写的长评。'));
	await s.submit({ review: '电脑上写的长评。' });
	assert.match(s.text(Y2025), /电脑上写的长评。/);
	assert.match(s.text(Y2025), /手机上写的长评。/);
});

test('E20 when the file is gone the typed text comes back with a message', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	s.openCard('甲');
	s.app.vault.removeExternally(Y2025);
	await s.submit({ review: '写了很久的观后感。' });
	assert.ok(s.notices.some((notice) => notice.startsWith('更新记录失败')), 'a message is shown');
	assert.equal(s.shown('review'), '写了很久的观后感。');
});

test('E21 when the write fails the typed text comes back', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled)]) });
	s.openCard('甲');
	s.app.vault.breakNextWrite = { path: Y2025, keep: 300 };
	await s.submit({ review: '写了很久的观后感。' });
	assert.ok(s.notices.some((notice) => notice.startsWith('更新记录失败')));
	assert.equal(s.shown('review'), '写了很久的观后感。');
});

test('E22 a review with its own "## " heading is shown whole and stays whole', async () => {
	const text = '开头。\n\n## 剧透\n\n结尾。';
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', filled), record('乙', { ...filled, id: '2' })]) });
	await s.edit('甲', { review: text });
	s.openCard('甲');
	assert.equal(s.shown('review'), text);
	await s.submit({ review: `${text}\n\n补充。` });
	assert.equal(s.text(Y2025).match(/结尾。/g)!.length, 1);
	assert.match(s.text(Y2025), /结尾。\n\n补充。\n\n---\n\n## 🎬 乙/);
});

test('E29 a review with a line of dashes is shown whole and stays whole', async () => {
	const text = '开头。\n\n---\n\n结尾。';
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { ...filled, review: text }), record('乙', { ...filled, id: '2' })]) });
	s.openCard('甲');
	assert.equal(s.shown('review'), text);
	await s.submit({ review: '只剩一句。' });
	assert.match(s.text(Y2025), /> \*\*观后感\*\*\n\n只剩一句。\n\n---\n\n## 🎬 乙/);
});

test('E30 filling two fields that both lack their line stores both', async () => {
	const bare = record('甲', filled).replace(/> \*\*我的观看记录[\s\S]*?(?=> \*\*观后感)/, '');
	const s = await Session.start({ [Y2025]: yearFile(2025, [bare, record('乙', { ...filled, id: '2' })]) });
	await s.edit('甲', { status: 'completed', watchDate: '2025-05-05', rating: '9', platform: '电视' });
	s.openCard('甲');
	assert.deepEqual(
		['status', 'watchDate', 'rating', 'platform', 'review'].map((key) => s.shown(key)),
		['completed', '2025-05-05', '9', '电视', '很好看。']
	);
	assert.deepEqual(lostLines(yearFile(2025, [bare]), s.text(Y2025)), ['total_movies: 1']);
});

test('E23 titles with quotes, colons, brackets, dollar signs and emoji can be edited', async () => {
	const titles = ['他说: "走"', '[虚构] 片名', '(500) 天', '$& 与 $1', '🎉 派对 🎬', "L'Été", '标题 # 1', '**粗体**'];
	const s = await Session.start({ [Y2025]: yearFile(2025, titles.map((title, i) => record(title, { ...filled, id: String(i + 1) }))) });
	for (const [i, shown] of [...s.titles()].entries()) await s.edit(shown, { rating: `${i + 1}`, review: '$& $1 "引号": [x] 🎬' });
	const text = s.text(Y2025);
	assert.equal([...text.matchAll(/我的评分\*\*: [1-8]$/gm)].length, titles.length);
	assert.equal([...text.matchAll(/^\$& \$1 "引号": \[x\] 🎬$/gm)].length, titles.length);
	for (const title of titles) assert.ok(text.includes(`## 🎬 ${title}\n`), title);
});

test('E24 a completion date in another year leaves the record in its file, once', async () => {
	const s = await Session.start({
		[Y2025]: yearFile(2025, [record('甲', filled)]), [Y2026]: yearFile(2026, [record('乙', { ...filled, id: '2' })])
	});
	await s.edit('甲', { watchDate: '2026-01-02' });
	assert.equal(field(block(s.text(Y2025), '甲'), '完成日期'), '2026-01-02');
	assert.doesNotMatch(s.text(Y2026), /## 🎬 甲/);
	assert.deepEqual(s.titles().sort(), ['乙', '甲'].sort());
});

test('E25 of two lines with the same field the one the wall shows is changed', async () => {
	const twice = record('甲', { ...filled, extra: '- **我的评分**: 6\n' });
	const s = await Session.start({ [Y2025]: yearFile(2025, [twice]) });
	s.openCard('甲');
	const shown = s.shown('rating');
	await s.submit({ rating: '9' });
	s.openCard('甲');
	assert.equal(shown, '6');
	assert.equal(s.shown('rating'), '9');
	assert.match(s.text(Y2025), /我的评分\*\*: 8\n/);
});

test('E26 pressing save without a change writes nothing', async () => {
	const before = yearFile(2025, [record('甲'), record('乙', { ...filled, id: '2', status: '看完' })]);
	const s = await Session.start({ [Y2025]: before });
	await s.edit('甲', {});
	await s.edit('乙', {});
	assert.equal(s.text(Y2025), before);
});

test('E27 the wall does not keep an old state when the file changes while it is read', async () => {
	const before = yearFile(2025, [record('甲', filled)]);
	const s = await Session.start({ [Y2025]: before });
	s.app.vault.putExternally(Y2025, before.replace('影院', '第一次'));
	s.app.vault.syncAtNextAccess = () => s.app.vault.putExternally(Y2025, before.replace('影院', '第二次'));
	await s.chooseTab(0);
	await s.chooseTab(0);
	s.openCard('甲');
	assert.equal(s.shown('platform'), '第二次');
});

test('E28 a rating above ten does not take the other cards off the wall', async () => {
	const before = yearFile(2025, [record('甲', { ...filled, rating: '85' }), record('乙', { ...filled, id: '2', date: '2025-01-01' })]);
	const s = await Session.start({ [Y2025]: yearFile(2025, []) });
	s.app.vault.putExternally(Y2025, before);
	s.view.refreshCards();
	await new Promise((resolve) => setTimeout(resolve, 400));
	assert.deepEqual(s.titles().sort(), ['乙', '甲'].sort());
});

test('E31 a section of the user\'s own behind a record is not its review, and survives a new review', async () => {
	for (const own of ['## 年度总结\n\n今年看得不多。\n\n---', '# 下半年\n\n从七月开始。\n\n---', '## 年度总结\n\n今年看得不多。']) {
		for (const records of [[record('甲', { review: '好。' }), own, record('乙')], [record('乙'), record('甲', { review: '好。' }), own]]) {
			const s = await Session.start({ [Y2025]: yearFile(2025, records) });
			s.openCard('甲');
			assert.equal(s.shown('review'), '好。');
			await s.submit({ review: '重新写了一遍。' });
			assert.ok(s.text(Y2025).includes(own));
			assert.ok(s.text(Y2025).includes('重新写了一遍。'));
			assert.ok(!s.text(Y2025).includes('好。'));
		}
	}
});

test('E32 fields are found and written when the review stands above them', async () => {
	const usual = record('甲', { date: '2025-05-05', platform: '影院', status: '已看完', review: '好。' });
	const [info, rest] = usual.split('> **我的观看记录**');
	const [watch, notes] = rest!.split('> **观后感**');
	const turned = `${info}> **观后感**${notes!.replace(/---$/, '')}> **我的观看记录**${watch}---`;
	const s = await Session.start({ [Y2025]: yearFile(2025, [turned]) });
	await s.edit('甲', { rating: '9' });
	assert.equal(s.text(Y2025), yearFile(2025, [turned.replace('- **我的评分**: ', '- **我的评分**: 9')]));
	s.openCard('甲');
	assert.deepEqual([s.shown('watchDate'), s.shown('platform'), s.shown('status'), s.shown('review')], ['2025-05-05', '影院', 'completed', '好。']);
});

test('E33 of two records with one heading, the open one changed elsewhere: nothing is written, the typed text comes back', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { id: '1' }), record('甲', { id: '2' })]) });
	s.openCard('甲', 1);
	const changed = s.text(Y2025).replace('**TMDB ID**: 2\n', '**TMDB ID**: 2\n- **类别**: 别处加的\n');
	s.app.vault.putExternally(Y2025, changed);
	await s.submit({ rating: '6' });
	assert.equal(s.text(Y2025), changed);
	assert.ok(s.notices.some((notice) => notice.startsWith('更新记录失败')));
	assert.equal(s.shown('rating'), '6');
});

test('E34 in a file with two kinds of line ends, every untouched line keeps its own', async () => {
	const plain = yearFile(2025, [record('甲', { platform: '影院' }), record('乙')]);
	const before = plain.split('\n').map((line, i) => (i % 3 === 0 ? `${line}\r\n` : `${line}\n`)).join('').slice(0, -1);
	const s = await Session.start({ [Y2025]: before });
	await s.edit('甲', { rating: '8', platform: '家里' });
	const ends = (text: string) => text.split('\n').map((line) => line.endsWith('\r'));
	assert.deepEqual(ends(s.text(Y2025)), ends(before));
	assert.equal(s.text(Y2025).replace(/\r/g, ''), plain.replace('评分**: \n', '评分**: 8\n').replace('影院', '家里'));
});

test('E35 a review that would turn into a record of its own is refused, and the typed text comes back', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲')]) });
	const before = s.text(Y2025);
	await s.edit('甲', { review: '和它一样好的还有\n\n## 🎬 另一部\n\n真的。' });
	assert.equal(s.text(Y2025), before);
	assert.ok(s.notices.some((notice) => notice.includes('另一条记录的标题')));
	assert.match(s.shown('review'), /另一部/);
	await s.submit({ review: '和它一样好的还有\n\n## 另一部\n\n真的。' });
	assert.equal(s.titles().length, 1);
	assert.match(s.text(Y2025), /## 另一部/);
});

test('E36 lines like fields in a section of the user\'s own are not taken for the fields of the record', async () => {
	const bare = record('甲', { rating: '7' }).replace(/> \*\*观后感[\s\S]*$/, '---');
	const s = await Session.start({ [Y2025]: yearFile(2025, [bare, '## 笔记\n\n- **我的评分**: 平均 8\n\n动漫看得最多。']) });
	s.openCard('甲');
	assert.equal(s.shown('rating'), '7');
});
