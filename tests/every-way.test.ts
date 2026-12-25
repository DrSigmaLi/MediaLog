// @ts-nocheck
/**
 * Every way in which MediaLog writes to a vault, on libraries put together at random, checked piece by piece.
 *
 * The library is built from pieces: the text above the records, each record, and sections of the user's own between
 * them. The test keeps the pieces, so it does not need the plugin to tell it where a record ends. After every write
 *   - an edit has changed nothing outside its record, line ends included, and inside it only the fields that were typed;
 *   - a new record has left every piece in the file as it was, and the pieces are in the order of their dates;
 *   - a new game or book has left the text of the JSON file in front of it as it was;
 *   - no other file of the vault has changed.
 * MEDIALOG_CASES sets how many libraries are tried, MEDIALOG_FIRST the number of the first one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, FOLDER, GAMES, BOOKS, Y2025, movie, show, season, settle } from './helpers';

const CASES = Number(process.env.MEDIALOG_CASES || 60);
const FIRST = Number(process.env.MEDIALOG_FIRST || 1);
const KEYS = ['status', 'watchDate', 'rating', 'platform', 'review'];

function dice(seed: number) {
	let state = (seed * 2654435761) % 4294967296;
	const next = () => {
		state = (state + 0x6D2B79F5) % 4294967296;
		let x = state;
		x = Math.imul(x ^ (x >>> 15), x | 1);
		x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
		return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
	};
	return {
		next,
		pick: <T>(list: T[]): T => list[Math.floor(next() * list.length)]!,
		chance: (p: number) => next() < p
	};
}

const TITLES = ['甲', '甲', '甲 (2)', '他说: "走"', '[[虚构]]', '$& $1', '🎉 派对', 'Plain Title', "L'Été", 'total_movies: 7'];
const REVIEWS = ['好。', '两行\n文字', '# 一句话\n\n很好', '开头\n\n## 剧透\n\n结尾', '上\n\n---\n\n下', '| a | b |\n|---|---|\n| 1 | 2 |',
	'### 台词\n\n> 「你好」', '- **我的评分**: 不是字段', '```\ncode\n```', '$& $1 \\ "x"', 'total_movies: 3\n记错了'];
const OWN = ['## 年度总结\n\n今年看得不多。', '# 下半年\n\n从七月开始。', '## 待办\n\n- [ ] 重看一遍\n- [x] 买票', '## 笔记\n\n- **我的评分**: 平均 8\n- **观看平台**: 影院居多',
	'## 统计\n\ntotal_movies: 12\ntotal_tv_shows: 3'];

interface Piece { id?: number; text: string; fields?: Record<string, string>; label?: Record<string, string> }

/** A record with its fields known. `text` ends without a line end. */
function makeRecord(roll: any, id: number): Piece {
	const english = roll.chance(0.3), series = roll.chance(0.4), quote = roll.chance(0.5);
	const L = (zh: string, en: string) => (english ? en : zh);
	const heading = (name: string) => (quote ? `> **${name}**` : `### ${name}`);
	const label = { watchDate: L('完成日期', 'Completed Date'), rating: L('我的评分', 'My Rating'), platform: L('观看平台', 'Platform'), status: L('观看状态', 'Status') };
	const fields: Record<string, string> = {
		watchDate: roll.pick(['', '', '2025-05-05', '2025-03-01', '五月']), rating: roll.pick(['', '', '8', '8.5（二刷 9）', '★★★★']),
		platform: roll.pick(['', '', '影院', 'A: "B"']), status: roll.pick(english ? ['Watched', 'To Watch', 'Dropped', 'someday'] : ['已看完', '计划观看', '正在观看', '想二刷'])
	};
	const line = (name: string, value: string) => `- **${name}**:${value || roll.chance(0.5) ? ` ${value}` : ''}`;
	const info = [heading(series ? L('本季信息', 'Season Info') : L('电影信息', 'Movie Info')), '',
		`- **${L('类型', 'Genres')}**: 剧情`, `- **TMDB ID**: ${id}`, `- **TMDB链接**: https://example.org/${id}`, ''].join('\n');
	const watch = [heading(L('我的观看记录', 'My Watch Record')), '', line(L('记录日期', 'Record Date'), '2025-01-01'), line(label.watchDate, fields.watchDate!),
		...(series ? [line(L('观看进度', 'Watch Progress'), '3/10集')] : []), line(label.rating, fields.rating!), line(label.platform, fields.platform!),
		line(label.status, fields.status!), ...(roll.chance(0.3) ? [`- **自己的字段 ${id}**: 值: [x]`] : []), ''].join('\n');
	const review = roll.chance(0.85) ? roll.pick(REVIEWS) : null;
	const notes = review === null ? '' : `${heading(series ? L('本季观感', 'Season Notes') : L('观后感', 'Review'))}\n\n${review}\n`;
	fields.review = review ?? '';
	// Some people put what they thought above the dates.
	const parts = review !== null && roll.chance(0.15) ? [info, notes, watch] : [info, watch, notes];
	const text = `## ${roll.chance(0.8) ? (series ? '📺 ' : '🎬 ') : ''}${roll.pick(TITLES)}\n\n${parts.filter(Boolean).join('\n')}\n---`;
	return { id, text, fields, label };
}

function makeYearFile(roll: any, year: number, firstId: number): Piece[] {
	let preface = '';
	if (roll.chance(0.8)) preface += `---\nyear: ${year}\ntotal_movies: 4\nown_key: [a, "b: c"]\ntotal_tv_shows: 2\n---\n\n`;
	if (roll.chance(0.2)) preface += '> 标题之前的话\n\n';
	if (roll.chance(0.8)) preface += `# ${year}年观影记录\n\n`;
	if (roll.chance(0.3)) preface += '前言一段。\n\n## 目录\n\n- 甲\n\n';
	const pieces: Piece[] = [{ text: preface.trimEnd() }];
	const count = roll.pick([1, 2, 3, 5]);
	for (let i = 0; i < count; i++) {
		pieces.push(makeRecord(roll, firstId + i));
		if (roll.chance(0.3)) pieces.push({ text: `${roll.pick(OWN)}${roll.chance(0.6) ? '\n\n---' : ''}` });
	}
	return pieces;
}

/** Put the pieces into one text, and give each line its end. */
function layOut(roll: any, pieces: Piece[]): string {
	const text = pieces.map((piece) => piece.text).filter(Boolean).join(roll.pick(['\n\n', '\n\n\n'])) + '\n';
	const ends = roll.pick(['unix', 'unix', 'windows', 'mixed']);
	const withEnds = ends === 'unix' ? text : text.replace(/\n/g, () => (ends === 'windows' || roll.chance(0.4) ? '\r\n' : '\n'));
	return (roll.chance(0.1) ? '\uFEFF' : '') + withEnds;
}
const unix = (text: string) => text.replace(/\r\n/g, '\n');

function makeJson(roll: any): string {
	const rows = Array.from({ length: roll.pick([0, 1, 3]) }, (_, i) => roll.pick([
		`{"title": "旧 ${i}", "steam_owner": 7656119801234567${i}, "n": 1e3, "own": {"a": [1, 2.50]}}`,
		`{\n    "title": "b ] }, ${i}",\n    "overview": "\\u65e7\\n第二行", "watch_date": null\n  }`]));
	const text = roll.pick([`[\n  ${rows.join(',\n  ')}\n]\n`, `[${rows.join(', ')}]`]);
	return roll.chance(0.3) ? text.replace(/\n/g, '\r\n') : text;
}

const linkOf = (id: number) => `https://example.org/${id}`;
function openRecord(s: Session, id: number): void {
	const card = s.cards().find((entry) => entry.element.all().some((el) => (el as any).href === linkOf(id)));
	assert.ok(card, `record ${id} is on the wall`);
	card.element.click();
}
function shown(s: Session, id: number): Record<string, string> {
	openRecord(s, id);
	const values = Object.fromEntries(KEYS.map((key) => [key, s.shown(key)]));
	s.dialog.close();
	return values;
}
const STATUS: Record<string, string> = {
	已看完: 'completed', Watched: 'completed', 计划观看: 'planned', 'To Watch': 'planned', 正在观看: 'watching', Watching: 'watching', 已弃剧: 'dropped', Dropped: 'dropped'
};
const inDialog = (fields: Record<string, string>) => ({ ...fields, status: STATUS[fields.status!] ?? 'planned' });

function typedFields(roll: any): Record<string, string> {
	const typed: Record<string, string> = {};
	if (roll.chance(0.4)) typed.status = roll.pick(['planned', 'watching', 'completed', 'dropped']);
	if (roll.chance(0.4)) typed.watchDate = roll.pick(['', '2025-09-09', '2024-12-31']);
	if (roll.chance(0.4)) typed.rating = roll.pick(['', '7', '9.5']);
	if (roll.chance(0.4)) typed.platform = roll.pick(['', '电视', '$1 [x]: "y"']);
	if (roll.chance(0.4)) typed.review = roll.pick([...REVIEWS, '']);
	return typed;
}

/** The record's text as it should read after the edit, written without the plugin's help. */
function editedText(piece: Piece, typed: Record<string, string>): RegExp {
	const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	let text = piece.text;
	const before = inDialog(piece.fields!);
	const holes: string[] = [];
	const hole = (pattern: string) => { holes.push(pattern); return `\u0001${holes.length - 1}\u0002`; };
	for (const key of ['watchDate', 'rating', 'platform', 'status']) {
		if (!(key in typed) || typed[key] === before[key]) continue;
		const english = piece.label![key] === { watchDate: 'Completed Date', rating: 'My Rating', platform: 'Platform', status: 'Status' }[key];
		const value = key === 'status'
			? { planned: ['计划观看', 'To Watch'], watching: ['正在观看', 'Watching'], completed: ['已看完', 'Watched'], dropped: ['已弃剧', 'Dropped'] }[typed.status!]![english ? 1 : 0]
			: typed[key]!;
		// A review may hold a line that looks like the field: the field is the one below the heading of the watch section.
		const start = `\n- **${piece.label![key]}**:`;
		const at = text.indexOf(start, text.search(/\n(?:### |> \*\*)(?:我的观看记录|My Watch Record)/));
		assert.notEqual(at, -1, 'control: the field is where the test put it');
		const end = text.indexOf('\n', at + 1);
		text = text.substring(0, at + start.length) + hole(`[^\\S\\n]*${escape(value)}`) + text.substring(end);
	}
	if ('review' in typed && typed.review !== before.review) {
		const marker = text.match(/\n(?:### |> \*\*)(?:观后感|本季观感|Review|Season Notes)(?:\*\*)?\n/);
		const review = typed.review ? escape(typed.review) : '[^\\n]*(?:填写|Write)[^\\n]*';
		if (marker) {
			const from = marker.index! + marker[0].length;
			assert.ok(text.substring(from).startsWith(`\n${piece.fields!.review}\n`), 'control: the review is where the test put it');
			text = text.substring(0, from) + hole(`\\n+${review}\\n+`) + text.substring(from + 1 + piece.fields!.review!.length).replace(/^\n+/, '');
		} else {
			text = text.substring(0, text.length - 3).trimEnd() + hole(`\\n\\n(?:### |> \\*\\*)(?:观后感|本季观感|Review|Season Notes)(?:\\*\\*)?\\n\\n${review}\\n+`) + '---';
		}
	}
	return new RegExp(`^${escape(text).replace(/\u0001(\d+)\u0002/g, (_m, n) => holes[Number(n)]!)}$`);
}

const files = (s: Session) => new Map([...s.app.vault.disk.entries()]);
function onlyChanged(before: Map<string, any>, s: Session, path: string): void {
	for (const [name, text] of before) if (name !== path) assert.equal(s.app.vault.disk.get(name), text, `${name} is untouched`);
}
const noFault = (s: Session) => assert.deepEqual(s.notices.filter((notice) => notice.includes('失败')), [], 'no fault is reported');

function checkAdded(before: string, after: string, pieces: Piece[], newTitle: string, isFilm: boolean): void {
	const start = pieces[0]!.text;
	const counted = start.replace(isFilm ? /total_movies: 4/ : /total_tv_shows: 2/, isFilm ? 'total_movies: 5' : 'total_tv_shows: 3');
	const text = unix(after).replace(/^\uFEFF/, '');
	assert.ok(text.startsWith(counted), 'the text above the records is the same but for one count');
	let rest = text.substring(counted.length);
	const at: { at: number; date: string; id?: number }[] = [];
	// The longest first: one section may read like the beginning of another.
	for (const piece of pieces.slice(1).sort((a, b) => b.text.length - a.text.length)) {
		const found = rest.indexOf(piece.text);
		assert.notEqual(found, -1, `piece is whole: ${piece.text.substring(0, 60)}`);
		at.push({ at: found, date: piece.fields ? (/^\d{4}-/.test(piece.fields.watchDate!) ? piece.fields.watchDate! : '') : '-', id: piece.id });
		// Blank it out: two pieces may read the same, and both must be there.
		rest = rest.substring(0, found) + '\u0003'.repeat(piece.text.length) + rest.substring(found + piece.text.length);
	}
	const extra = rest.replace(/\u0003/g, '').trim();
	assert.match(extra, /^## (🎬|📺) /u, 'besides the old pieces there is the new record');
	assert.ok(extra.split('\n')[0]!.includes(newTitle));
	assert.equal(extra.split(/^## (?:🎬|📺)/mu).length, 2, 'and nothing else');
	const records = at.filter((entry) => entry.date !== '-').sort((a, b) => a.at - b.at);
	for (let i = 1; i < records.length; i++) assert.ok(records[i - 1]!.date >= records[i]!.date, 'newest first');
	if (before.startsWith('\uFEFF')) assert.ok(after.startsWith('\uFEFF'));
	if (!/[^\r]\n/.test(before)) assert.doesNotMatch(after, /[^\r]\n/);
	if (!before.includes('\r')) assert.doesNotMatch(after, /\r/);
}

const WAYS: Record<string, (s: Session, roll: any, library: any) => Promise<void>> = {
	'edit on the wall': async (s, roll, { path, pieces }) => {
		const records = pieces.filter((piece: Piece) => piece.id);
		const piece = roll.pick(records);
		for (const record of records) assert.deepEqual(shown(s, record.id), inDialog(record.fields), `the dialog shows record ${record.id}`);
		const typed = typedFields(roll);
		const mark = s.text(path).startsWith('\uFEFF') ? '\uFEFF' : '';
		const before = s.text(path).substring(mark.length), vault = files(s);
		openRecord(s, piece.id);
		await s.submit(typed);
		noFault(s);
		assert.ok(s.text(path).startsWith(mark));
		const after = s.text(path).substring(mark.length), old = unix(before);
		const from = old.indexOf(`\n- **TMDB ID**: ${piece.id}\n`);
		const top = old.lastIndexOf('\n## ', from) + 1;
		assert.equal(old.substring(top, top + piece.text.length), piece.text, 'control: the test knows where the record stands');
		const outside = [old.substring(0, top), old.substring(top + piece.text.length)];
		const text = unix(after);
		assert.ok(text.startsWith(outside[0]!) && text.endsWith(outside[1]!), 'nothing outside the record has changed');
		assert.match(text.substring(top, text.length - outside[1]!.length), editedText(piece, typed), 'inside it only the typed fields');
		// The same with the line ends as they are on disk.
		const rawTop = top === 0 || before.length === old.length ? top : [...before.matchAll(/\r?\n/g)][old.substring(0, top).split('\n').length - 2]!.index! + 1;
		assert.equal(after.substring(0, rawTop), before.substring(0, rawTop), 'line ends above the record');
		const linesBelow = outside[1]!.split('\n').length - 1;
		const below = (raw: string) => raw.split('\n').slice(-linesBelow).join('\n');
		if (linesBelow > 1) assert.equal(below(after), below(before), 'line ends below the record');
		onlyChanged(vault, s, path);
		// An emptied review is stored as the line that invites to write one.
		if (typed.review === '' && piece.fields.review) typed.review = /^## .*[\s\S]*(Movie|Season) Info/.test(piece.text)
			? (/Season Info/.test(piece.text) ? 'Write your season notes here.' : 'Write your review here.') : '（请在此处填写你的观后感）';
		for (const record of records) {
			assert.deepEqual(shown(s, record.id), { ...inDialog(record.fields), ...(record === piece ? typed : {}) }, `the dialog shows record ${record.id} afterwards`);
		}
	},
	'edit while another device writes': async (s, roll, { path, pieces }) => {
		const records = pieces.filter((piece: Piece) => piece.id);
		const piece = roll.pick(records);
		openRecord(s, piece.id);
		const line = '\n\n别的设备写下的一行。\n';
		// The other device changes the file while the dialog is open, or right before the write.
		const write = () => s.app.vault.putExternally(path, s.text(path).trimEnd() + line);
		if (roll.chance(0.5)) write(); else s.app.vault.syncAtNextAccess = write;
		await s.submit({ rating: '6.5' });
		const heading = (entry: Piece) => entry.text.split('\n')[0];
		if (s.notices.some((notice) => notice.includes('Record not found'))) {
			// Two records with one heading, and the open one was changed elsewhere: MediaLog must not guess.
			assert.ok(records.filter((entry: Piece) => heading(entry) === heading(piece)).length > 1, 'only then may it refuse');
			assert.equal(s.shown('rating'), '6.5', 'and it keeps what was typed');
			for (const entry of pieces) assert.ok(unix(s.text(path)).includes(entry.text), 'and changes nothing');
			return;
		}
		noFault(s);
		assert.ok(unix(s.text(path)).includes('别的设备写下的一行。'));
		assert.match(unix(s.text(path)), new RegExp(`TMDB ID\\*\\*: ${piece.id}\\n[\\s\\S]*?(?:我的评分|My Rating)\\*\\*:\\s*6\\.5\\n`));
		for (const other of pieces) if (other !== piece) assert.ok(unix(s.text(path)).includes(other.text), 'the other pieces are whole');
	},
	'edit that cannot be written': async (s, roll, { path, pieces }) => {
		const piece = roll.pick(pieces.filter((entry: Piece) => entry.id));
		const before = s.text(path);
		s.app.vault.breakNextWrite = { path, keep: before.length + 100000 };
		openRecord(s, piece.id);
		await s.submit({ platform: '写不进去', review: '写了很久。' });
		assert.ok(s.notices.some((notice) => notice.startsWith('更新记录失败')));
		assert.equal(s.shown('platform'), '写不进去');
		assert.equal(s.shown('review'), '写了很久。');
	},
	'film from the wall': async (s, roll, { path, pieces }) => {
		const before = s.text(path), vault = files(s), typed = typedFields(roll);
		await s.addMovie(movie('新片 $& "x"', { overview: '第一行\n第二行 $1' }), { status: 'completed', ...typed, watchDate: '2025-04-04' });
		noFault(s);
		checkAdded(before, s.text(path), pieces, '新片 $& "x"', true);
		onlyChanged(vault, s, path);
	},
	'film from the command': async (s, roll, { path, pieces }) => {
		const before = s.text(path), vault = files(s);
		await s.addMovie(movie('命令片'), { status: roll.pick(['planned', 'completed']), watchDate: '2025-06-06' }, 'command');
		noFault(s);
		checkAdded(before, s.text(path), pieces, '命令片', true);
		onlyChanged(vault, s, path);
	},
	'season from the wall': async (s, roll, { path, pieces }) => {
		const before = s.text(path), vault = files(s), typed = typedFields(roll);
		await s.addSeason(show('新剧'), season(2), { status: 'watching', ...typed, watchDate: '2025-02-02' });
		noFault(s);
		checkAdded(before, s.text(path), pieces, '新剧', false);
		onlyChanged(vault, s, path);
	},
	'season from the command': async (s, _roll, { path, pieces }) => {
		const before = s.text(path), vault = files(s);
		await s.addSeason(show('命令剧'), season(1), { watchDate: '2025-02-02' }, 'command');
		noFault(s);
		checkAdded(before, s.text(path), pieces, '命令剧', false);
		onlyChanged(vault, s, path);
	},
	'first film of a year': async (s) => {
		const vault = files(s);
		await s.addMovie(movie('头一部'), { watchDate: '2019-01-02' });
		noFault(s);
		assert.match(s.text(`${FOLDER}/2019.md`), /^---\nyear: 2019\ntotal_movies: 1\n[\s\S]*## 🎬 头一部\n/);
		onlyChanged(vault, s, `${FOLDER}/2019.md`);
	},
	'game or book': async (s, roll) => {
		const game = roll.chance(0.5), path = game ? GAMES : BOOKS;
		const before = s.text(path), vault = files(s);
		if (game) s.openAddGame(); else s.openAddBook();
		await s.submit({ recordTitle: '新的 "x" ]', rating: roll.pick(['', '9', '8,5']), review: roll.pick(REVIEWS) });
		noFault(s);
		const after = s.text(path);
		const kept = before.substring(0, before.lastIndexOf(']')).trimEnd();
		assert.ok(after.startsWith(kept), 'the old text stands in front');
		const [old, now] = [JSON.parse(before), JSON.parse(after)];
		assert.deepEqual(now.slice(0, -1), old);
		assert.equal(now.at(-1).title, '新的 "x" ]');
		onlyChanged(vault, s, path);
	},
	'first-run button': async (s) => {
		const vault = files(s);
		await s.view.createDefaultMediaLibrary();
		for (const [name, text] of vault) assert.equal(s.app.vault.disk.get(name), text, `${name} is untouched`);
	},
	'looking around and changing settings': async (s) => {
		const vault = files(s);
		for (const tab of [1, 2, 0]) await s.chooseTab(tab);
		await s.plugin.saveSettings();
		await settle();
		for (const [name, text] of vault) assert.equal(s.app.vault.disk.get(name), text, `${name} is untouched`);
		assert.equal(s.app.vault.disk.size, vault.size);
	}
};

for (const [way, act] of Object.entries(WAYS)) {
	test(`every way to write, ${way}: ${CASES} random libraries`, async () => {
		const failures: string[] = [];
		for (let seed = FIRST; seed < FIRST + CASES; seed++) {
			const roll = dice(seed);
			const pieces = makeYearFile(roll, 2025, 100);
			const text = layOut(roll, pieces);
			const other = layOut(roll, makeYearFile(roll, 2024, 200));
			try {
				const s = await Session.start({ [Y2025]: text, [`${FOLDER}/2024.md`]: other, [GAMES]: makeJson(roll), [BOOKS]: makeJson(roll), 'Notes/自己的笔记.md': '# 笔记\n' });
				await act(s, roll, { path: Y2025, pieces });
			} catch (error) {
				failures.push(`library ${seed}: ${String((error as Error).message).split('\n').slice(0, 30).join('\n    ')}`);
			}
		}
		assert.equal(failures.length, 0, `${failures.length} of ${CASES} libraries:\n${failures.slice(0, 3).join('\n')}`);
	});
}
