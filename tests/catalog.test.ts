// @ts-nocheck
/** Games and books: one JSON file each. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, GAMES, BOOKS, settle } from './helpers';

const old = [{ title: '旧游戏', type: 'game', steam_appid: 440, my_own_field: { a: [1, 2.50] } }];
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

test('control: a new game goes to the end and the old one keeps its own fields', async () => {
	const s = await Session.start({ [GAMES]: json(old) });
	await s.addGame({ recordTitle: '他说: "走" [x] 🎮', rating: '9', platform: 'Steam' });
	const after = JSON.parse(s.text(GAMES));
	assert.deepEqual(after[0], old[0]);
	assert.equal(after[1].title, '他说: "走" [x] 🎮');
	assert.equal(after[1].personal_rating, 9);
	assert.equal(after.length, 2);
});

test('control: a missing file is made', async () => {
	const s = await Session.start();
	await s.addGame({ recordTitle: '新游戏' });
	assert.equal(JSON.parse(s.text(GAMES)).length, 1);
	s.openAddBook();
	await s.submit({ recordTitle: '新书' });
	assert.equal(JSON.parse(s.text(BOOKS))[0].type, 'book');
});

test('J01 long whole numbers of other records keep every digit', async () => {
	const before = '[\n  {"title": "旧游戏", "steam_owner": 76561198012345679, "price": 1.0}\n]\n';
	const s = await Session.start({ [GAMES]: before });
	await s.addGame({ recordTitle: '新游戏' });
	assert.match(s.text(GAMES), /76561198012345679/);
	assert.equal(JSON.parse(s.text(GAMES)).length, 2);
});

test('J02 the text of the old records stays as it was written', async () => {
	const rows = '[\r\n\t{"title": "\\u65e7", "n": 1e3},\r\n\t{"title": "b ] }", "title": "c"}\r\n]\r\n';
	const s = await Session.start({ [GAMES]: rows });
	await s.addGame({ recordTitle: '新游戏' });
	assert.ok(s.text(GAMES).startsWith(rows.substring(0, rows.lastIndexOf(']')).trimEnd()));
	assert.equal(JSON.parse(s.text(GAMES)).length, 3);
	assert.doesNotMatch(s.text(GAMES), /[^\r]\n/);
});

test('J03 broken JSON is left alone and the typed text comes back', async () => {
	for (const broken of ['[{"title": "旧游戏"},', '{"games": []}', 'null']) {
		const s = await Session.start({ [GAMES]: broken });
		await s.addGame({ recordTitle: '新游戏', review: '写了很久。' });
		assert.equal(s.text(GAMES), broken);
		assert.ok(s.notices.some((notice) => notice.startsWith('创建记录失败')));
		assert.equal(s.shown('recordTitle'), '新游戏');
		assert.equal(s.shown('review'), '写了很久。');
	}
});

test('J04 an empty file counts as an empty list', async () => {
	for (const empty of ['', ' \n', '\uFEFF']) {
		const s = await Session.start({ [GAMES]: empty });
		await s.addGame({ recordTitle: '新游戏' });
		assert.equal(JSON.parse(s.text(GAMES).replace(/^\uFEFF/, '')).length, 1);
	}
});

test('J05 a file with a byte order mark works', async () => {
	const s = await Session.start({ [GAMES]: `\uFEFF${json(old)}` });
	await s.addGame({ recordTitle: '新游戏' });
	assert.equal(JSON.parse(s.text(GAMES).replace(/^\uFEFF/, '')).length, 2);
});

test('J06 a change made by a sync program between reading and writing survives', async () => {
	const s = await Session.start({ [GAMES]: json(old) });
	s.openAddGame();
	s.app.vault.syncAtNextAccess = () => s.app.vault.putExternally(GAMES, json([...old, { title: '手机上加的' }]));
	await s.submit({ recordTitle: '新游戏' });
	assert.deepEqual(JSON.parse(s.text(GAMES)).map((entry: any) => entry.title), ['旧游戏', '手机上加的', '新游戏']);
});

test('J07 two games added at the same moment both survive, also into a new file', async () => {
	for (const files of [{ [GAMES]: json(old) }, {}]) {
		const s = await Session.start(files);
		for (const title of ['一', '二']) {
			s.openAddGame();
			s.fill({ recordTitle: title });
			s.press();
		}
		await settle();
		const titles = JSON.parse(s.text(GAMES)).map((entry: any) => entry.title);
		assert.ok(titles.includes('一') && titles.includes('二'), titles.join(' '));
	}
});

test('J08 a rating that is not a plain number is kept as typed', async () => {
	const s = await Session.start({ [GAMES]: '[]' });
	await s.addGame({ recordTitle: '甲', rating: '8,5' });
	await s.addGame({ recordTitle: '乙', rating: '9.5' });
	assert.deepEqual(JSON.parse(s.text(GAMES)).map((entry: any) => entry.personal_rating), ['8,5', 9.5]);
});

test('J09 looking at the wall never writes', async () => {
	const s = await Session.start({ [GAMES]: json(old), [BOOKS]: '[{"title": "书", "extra": 1}]' });
	const before = [s.text(GAMES), s.text(BOOKS)];
	await s.chooseTab(1);
	assert.deepEqual(s.titles(), ['旧游戏']);
	await s.chooseTab(2);
	assert.deepEqual(s.titles(), ['书']);
	assert.deepEqual([s.text(GAMES), s.text(BOOKS)], before);
});

test('J10 the wall does not keep an old state when the list changes while it is read', async () => {
	const s = await Session.start({ [GAMES]: json(old) });
	s.app.vault.putExternally(GAMES, json([{ title: '第二版' }]));
	s.app.vault.syncAtNextAccess = () => s.app.vault.putExternally(GAMES, json([{ title: '第三版' }]));
	await s.chooseTab(1);
	await s.chooseTab(0);
	await s.chooseTab(1);
	assert.deepEqual(s.titles(), ['第三版']);
});
