// @ts-nocheck
/**
 * Year files put together at random from awkward parts, then one edit and one new record through the dialogs.
 * Rule: a line may go only if it belongs to a field that was edited, and every other card shows what it showed before.
 * The numbers are seeded, so a failure comes back. MEDIALOG_CASES sets how many
 * files are tried, MEDIALOG_FIRST the number of the first one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, Y2025, movie, lostLines } from './helpers';

const CASES = Number(process.env.MEDIALOG_CASES || 300);
const FIRST = Number(process.env.MEDIALOG_FIRST || 1);
const KEYS = ['status', 'watchDate', 'rating', 'platform', 'review'];

function dice(seed: number) {
	let state = seed * 7919 + 17;
	const next = () => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state / 2147483648;
	};
	return {
		pick: <T>(list: T[]): T => list[Math.floor(next() * list.length)]!,
		chance: (p: number) => next() < p
	};
}

const TITLES = ['甲', '甲', '甲 2', '他说: "走"', '[虚构]', '$& $1', '🎉 派对', 'Plain Title', '# 号', "L'Été"];
const REVIEWS = ['好。', '两行\n文字', '# 一句话\n\n很好', '开头\n\n## 剧透\n\n结尾', '上\n\n---\n\n下', '| a | b |\n|---|---|\n| 1 | 2 |',
	'### 台词\n\n> 「你好」', '- 点一\n- 点二', '```\n## code\n```', '$& $1 \\ "x"'];

function makeRecord(roll: any, id: number): string {
	const english = roll.chance(0.3);
	const heading = (zh: string, en: string) => {
		const name = english ? en : zh;
		return style === 'plain' ? `### ${name}` : `> **${name}**`;
	};
	const style = roll.pick(['plain', 'quote']);
	const gap = roll.chance(0.8) ? '\n\n' : '\n';
	const line = (zh: string, en: string, values: string[], keep = 0.9) => {
		if (!roll.chance(keep)) return '';
		const value = roll.pick(values);
		return `- **${english ? en : zh}**:${value || roll.chance(0.5) ? ` ${value}` : ''}\n`;
	};
	const season = roll.chance(0.3);
	let text = `## ${roll.chance(0.7) ? (season ? '📺 ' : '🎬 ') : ''}${roll.pick(TITLES)}\n\n`;
	text += (season ? heading('本季信息', 'Season Info') : heading('电影信息', 'Movie Info')) + gap;
	text += `- **${english ? 'Genres' : '类型'}**: 剧情\n- **TMDB ID**: ${id}\n- **TMDB链接**: https://example.org/${id}\n\n`;
	if (roll.chance(0.95)) {
		text += heading('我的观看记录', 'My Watch Record') + gap;
		text += line('记录日期', 'Record Date', ['2025-01-01']);
		text += line('完成日期', 'Completed Date', ['', '2025-05-05', '2025-03-01', '五月']);
		if (season) text += line('观看进度', 'Watch Progress', ['0/10集', '3/10集']);
		text += line('我的评分', 'My Rating', ['', '8', '8.5（二刷 9）', '★★★★', '85']);
		text += line('观看平台', 'Platform', ['', '影院', 'A: "B"']);
		text += line('观看状态', 'Status', english ? ['Watched', 'To Watch', 'Dropped', 'someday'] : ['已看完', '计划观看', '已弃剧', '想二刷', '']);
		if (roll.chance(0.3)) text += `- **自己的字段 ${id}**: 值: [x]\n`;
		text += '\n';
	}
	if (roll.chance(0.9)) {
		const name = season ? heading('本季观感', 'Season Notes') : heading('观后感', 'Review');
		text += `${name}${gap}${roll.pick(REVIEWS)}\n\n`;
		return `${text}---\n`;
	}
	return roll.chance(0.7) ? `${text}---\n` : text;
}

function makeFile(roll: any): { text: string; ids: number[] } {
	let text = '';
	if (roll.chance(0.8)) text += '---\nyear: 2025\ntotal_movies: 4\nown_key: [a, "b: c"]\n---\n\n';
	if (roll.chance(0.2)) text += '---\nsecond: block\n---\n\n';
	if (roll.chance(0.3)) text += '> 标题之前的话\n\n';
	if (roll.chance(0.8)) text += '# 2025年观影记录\n\n';
	if (roll.chance(0.3)) text += '前言一段。\n\n## 目录\n\n- 甲\n\n';
	const ids = Array.from({ length: roll.pick([1, 2, 3, 5]) }, (_, i) => 100 + i);
	text += ids.map((id) => makeRecord(roll, id)).join(roll.pick(['\n', '\n\n\n']));
	if (roll.chance(0.3)) text = text.replace(/\n/g, '\r\n');
	if (roll.chance(0.1)) text = `\uFEFF${text}`;
	return { text, ids };
}

function open(s: Session, id: number): void {
	const card = s.cards().find((entry) => entry.element.all().some((el) => (el as any).href === `https://example.org/${id}`));
	assert.ok(card, `record ${id} is not on the wall`);
	card.element.click();
}
function values(s: Session, id: number): Record<string, string> {
	open(s, id);
	const shown = Object.fromEntries(KEYS.map((key) => [key, s.shown(key)]));
	s.dialog.close();
	return shown;
}
/** The label lines and review lines that an edit of these fields may replace. */
function mayGo(lost: string[], shown: Record<string, string>, changed: Record<string, string>): string[] {
	const labels: Record<string, RegExp> = {
		status: /^- \*\*(观看状态|Status)\*\*:/, watchDate: /^- \*\*(完成日期|Completed Date)\*\*:/,
		rating: /^- \*\*(我的评分|My Rating)\*\*:/, platform: /^- \*\*(观看平台|Platform)\*\*:/
	};
	const oldReview = new Set((shown.review || '').split('\n').map((line) => line.trim()));
	return lost.filter((line) => !Object.keys(changed).some((key) =>
		key === 'review' ? oldReview.has(line) : labels[key]!.test(line)));
}

test(`random year files: ${CASES} edits and new records lose nothing`, async () => {
	const failures: string[] = [];
	for (let seed = FIRST; seed < FIRST + CASES; seed++) {
		const roll = dice(seed);
		const { text, ids } = makeFile(roll);
		try {
			const s = await Session.start({ [Y2025]: text });
			const before = new Map(ids.map((id) => [id, values(s, id)]));

			const id = roll.pick(ids);
			const typed: Record<string, string> = {};
			if (roll.chance(0.5)) typed.status = roll.pick(['planned', 'watching', 'completed', 'dropped']);
			if (roll.chance(0.5)) typed.watchDate = roll.pick(['', '2025-09-09']);
			if (roll.chance(0.5)) typed.rating = roll.pick(['', '7', '9.5']);
			if (roll.chance(0.5)) typed.platform = roll.pick(['', '电视', '$1 [x]: "y"']);
			if (roll.chance(0.5)) typed.review = roll.pick(REVIEWS);
			open(s, id);
			await s.submit(typed);
			assert.deepEqual(s.notices.filter((notice) => notice.includes('失败')), [], 'no fault is reported');
			const edited = s.text(Y2025);
			assert.deepEqual(mayGo(lostLines(text, edited), before.get(id)!, typed), [], 'lines lost by the edit');
			for (const other of ids) {
				const expected = other === id ? { ...before.get(other), ...typed } : before.get(other);
				assert.deepEqual(values(s, other), expected, `values of record ${other} after the edit`);
			}

			await s.addMovie(movie('新片'), { status: 'completed', watchDate: '2025-04-04' });
			const added = s.text(Y2025);
			assert.deepEqual(lostLines(edited, added).filter((line) => line !== 'total_movies: 4'), [], 'lines lost by adding');
			assert.equal(s.cards().length, ids.length + 1);
			for (const other of ids) {
				const expected = other === id ? { ...before.get(other), ...typed } : before.get(other);
				assert.deepEqual(values(s, other), expected, `values of record ${other} after adding`);
			}
			const start = (part: string) => part.replace(/^\uFEFF/, '').split(/\r?\n/)[0];
			if (!text.replace(/^\uFEFF/, '').startsWith('## ')) assert.equal(start(added), start(text), 'the file still starts the same way');
			if (text.includes('\r\n')) assert.doesNotMatch(added, /[^\r]\n/);
			else assert.doesNotMatch(added, /\r/);
		} catch (error) {
			failures.push(`file ${seed}: ${String((error as Error).message).split('\n').slice(0, 14).join('\n    ')}`);
		}
	}
	assert.equal(failures.length, 0, `${failures.length} of ${CASES} files:\n${failures.slice(0, 4).join('\n')}`);
});
