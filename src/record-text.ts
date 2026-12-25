import { splitYearFile } from './sort-records';

/**
 * Changes to the text of a record. Each one touches only what it is meant to change; everything else in the file,
 * known to the plugin or not, stays as it was. Text here has "\n" line ends; `editText` takes care of the rest.
 */

export interface EditableMediaFields {
	watchDate: string;
	rating: string;
	platform: string;
	status: string;
	review: string;
}

const HEADING = '(?:### |(?:> )?\\*\\*)';
const REVIEW_HEADING = new RegExp(`^${HEADING}(?:观后感|本季观感|Review|Season Notes)(?:\\*\\*)?[^\\S\\n]*$`, 'm');
const WATCH_HEADING = new RegExp(`^${HEADING}(?:我的观看记录|My Watch Record)(?:\\*\\*)?[^\\S\\n]*$`, 'm');
/** A heading of any level that is not one of the record's own. */
const OWN_HEADING = /^\s*\n#{1,6} (?!(?:电影信息|本季信息|我的观看记录|观后感|本季观感|Movie Info|Season Info|My Watch Record|Review|Season Notes)[^\S\n]*(?:\n|$))/;
const ENGLISH_RECORD = new RegExp(`^${HEADING}(?:Movie Info|Season Info)`, 'm');
const SEASON_RECORD = new RegExp(`^${HEADING}(?:本季信息|Season Info)`, 'm');

export function toUnixLineEnds(text: string): string {
	return text.replace(/\r\n/g, '\n');
}

/** Change the text of a file, and keep its byte order mark and its line ends. */
export function editText(content: string, change: (text: string) => string): string {
	const mark = content.startsWith('\uFEFF') ? '\uFEFF' : '';
	const before = toUnixLineEnds(content.substring(mark.length));
	const after = change(before);
	if (after === before) return content;
	const windowsEnds = content.split('\r\n').length - 1;
	if (windowsEnds === 0) return mark + after;
	const allEnds = content.split('\n').length - 1;
	const usual = windowsEnds * 2 > allEnds ? '\r\n' : '\n';
	return mark + (windowsEnds === allEnds ? after.replace(/\n/g, usual) : withOldLineEnds(content.substring(mark.length), after, usual));
}

/** Two kinds of line ends in one file: lines that stay keep theirs, new lines get the more frequent kind. */
function withOldLineEnds(before: string, after: string, usual: string): string {
	const old = before.split('\n').map((line, i, all) => {
		const windows = i < all.length - 1 && line.endsWith('\r');
		return { text: windows ? line.slice(0, -1) : line, end: windows ? '\r\n' : '\n' };
	});
	const lines = after.split('\n');
	const ends = lines.map(() => usual);
	let head = 0;
	while (head < old.length - 1 && head < lines.length - 1 && old[head]!.text === lines[head]) {
		ends[head] = old[head]!.end;
		head++;
	}
	let tail = 1;
	while (Math.min(lines.length, old.length) - 1 - tail >= head && old[old.length - 1 - tail]!.text === lines[lines.length - 1 - tail]) {
		ends[lines.length - 1 - tail] = old[old.length - 1 - tail]!.end;
		tail++;
	}
	// In between, lines changed one for one keep their ends; else a line found again further down is the same line.
	const oneForOne = lines.length === old.length;
	let next = head;
	for (let i = head; i < lines.length - tail; i++) {
		const found = oneForOne ? i : old.findIndex((line, at) => at >= next && at < old.length - tail && line.text === lines[i]);
		if (found === -1) continue;
		ends[i] = old[found]!.end;
		next = found + 1;
	}
	return lines.map((line, i) => i < lines.length - 1 ? line + ends[i] : line).join('');
}

/** Add one entry to a JSON list without rewriting the others: a rewrite would round long whole numbers. */
export function appendJsonRecord(text: string, record: unknown): string {
	const entry = JSON.stringify(record, null, 2).split('\n').map((line) => `  ${line}`).join('\n');
	if (!text.trim()) return `[\n${entry}\n]\n`;
	const existing = JSON.parse(text) as unknown;
	if (!Array.isArray(existing)) throw new Error('媒体 JSON 必须是数组');
	const end = text.lastIndexOf(']');
	return `${text.substring(0, end).trimEnd()}${existing.length > 0 ? ',' : ''}\n${entry}\n${text.substring(end)}`;
}

/**
 * Where the record's closing line of dashes starts, or the end of the text. It is the first one with a heading right
 * below it: from there on the text is a section of the user's own. Without such a heading it is the last one, because
 * a review may hold lines of dashes too.
 */
function closingLine(text: string): number {
	let at = text.length;
	const dashes = /\n---[^\S\n]*(?=\n|$)/g;
	let match;
	while ((match = dashes.exec(text)) !== null) {
		at = match.index;
		if (OWN_HEADING.test(text.substring(dashes.lastIndex))) break;
	}
	return at;
}

/** The record without the sections of the user's own that follow it: they may hold lines that look like its fields. */
export function withoutOwnSections(text: string): string {
	const from = WATCH_HEADING.exec(text)?.index ?? 0;
	const own = text.substring(from).search(new RegExp('\\n---[^\\S\\n]*(?=\\n)' + OWN_HEADING.source.substring(1), 'm'));
	return own === -1 ? text : text.substring(0, from + own);
}

function findReview(text: string): { heading: number; start: number; end: number } | null {
	const heading = REVIEW_HEADING.exec(text);
	if (!heading) return null;
	const start = heading.index + heading[0].length;
	const tail = text.substring(start);
	const watch = WATCH_HEADING.exec(tail)?.index ?? tail.length;
	return { heading: heading.index, start, end: start + Math.min(watch, closingLine(tail)) };
}

export function readReview(text: string): string | null {
	const place = findReview(text);
	return place ? text.substring(place.start, place.end).trim() : null;
}

/** A line like "## 🎬 Title" in a review would make a record of its own out of the rest of the review. */
export function reviewHoldsRecord(review: string): boolean {
	return splitYearFile(`\n${review}`).records.length > 0;
}

/** The heading of the watch record, or a heading right below a line of dashes, ends a review: the rest would not be shown again. */
export function reviewEndsEarly(review: string): boolean {
	return Boolean(review) && readReview(`> **观后感**\n\n${review}\n\n---`) !== review.trim();
}

function headingLike(text: string, title: string): string {
	return /^### /m.test(text) ? `### ${title}` : `> **${title}**`;
}

export function writeReview(text: string, review: string): string {
	const english = ENGLISH_RECORD.test(text);
	const season = SEASON_RECORD.test(text);
	const placeholder = english
		? (season ? 'Write your season notes here.' : 'Write your review here.')
		: '（请在此处填写你的观后感）';
	// A record without its closing line gets one when the review holds a line of dashes, or that line would close it.
	const unclosed = closingLine(text) === text.length && closingLine('\n' + review) <= review.length;
	const body = (review || placeholder) + (unclosed ? '\n\n---' : '');
	const place = findReview(text);
	if (place) {
		const blankEnd = text.substring(place.start, place.end).match(/\S(\s+)$/)?.[1] || '\n';
		return `${text.substring(0, place.start)}\n\n${body}${blankEnd}${text.substring(place.end)}`;
	}
	const title = english ? (season ? 'Season Notes' : 'Review') : (season ? '本季观感' : '观后感');
	const end = closingLine(text);
	return `${text.substring(0, end).trimEnd()}\n\n${headingLike(text, title)}\n\n${body}\n${text.substring(end) || '\n'}`;
}

function writeField(text: string, labels: { zh: string; en: string }, value: string): string {
	const review = findReview(text)?.heading ?? text.length;
	const cut = (WATCH_HEADING.exec(text)?.index ?? 0) < review ? Math.min(review, closingLine(text)) : closingLine(text);
	const lines = text.substring(0, cut).split('\n');
	const field = new RegExp(`^(\\s*- \\*\\*(?:${labels.zh}|${labels.en})\\*\\*:)([^\\S\\n]*)`);
	for (let i = lines.length - 1; i >= 0; i--) {
		// The last line with this label is the one the card wall shows.
		const match = field.exec(lines[i] || '');
		if (!match) continue;
		lines[i] = `${match[1]}${match[2] || ' '}${value}`;
		return lines.join('\n') + text.substring(cut);
	}

	const line = `- **${ENGLISH_RECORD.test(text) ? labels.en : labels.zh}**: ${value}`;
	const head = text.substring(0, cut).trimEnd();
	const section = WATCH_HEADING.exec(head);
	const separator = section
		? (/\n- \*\*[^\n]*$/.test(head.substring(section.index)) ? '\n' : '\n\n')
		: `\n\n${headingLike(text, ENGLISH_RECORD.test(text) ? 'My Watch Record' : '我的观看记录')}\n\n`;
	const tail = text.substring(cut);
	return `${head}${separator}${line}${tail.startsWith('\n') ? '\n' : '\n\n'}${tail}`;
}

const STATUS_TEXT: Record<string, { zh: string; en: string }> = {
	completed: { zh: '已看完', en: 'Watched' },
	planned: { zh: '计划观看', en: 'To Watch' },
	watching: { zh: '正在观看', en: 'Watching' },
	dropped: { zh: '已弃剧', en: 'Dropped' }
};

/** Write the fields that differ between `before` (what the dialog opened with) and `after` (what was saved). */
function editRecord(text: string, before: EditableMediaFields, after: EditableMediaFields): string {
	let result = text;
	if (after.watchDate !== before.watchDate) result = writeField(result, { zh: '完成日期', en: 'Completed Date' }, after.watchDate);
	if (after.rating !== before.rating) result = writeField(result, { zh: '我的评分', en: 'My Rating' }, after.rating);
	if (after.platform !== before.platform) result = writeField(result, { zh: '观看平台', en: 'Platform' }, after.platform);
	if (after.status !== before.status) {
		const status = STATUS_TEXT[after.status] || STATUS_TEXT.planned!;
		result = writeField(result, { zh: '观看状态', en: 'Status' }, ENGLISH_RECORD.test(text) ? status.en : status.zh);
	}
	if (after.review !== before.review) {
		const onDisk = readReview(text) || '';
		// Another device wrote a review while the dialog was open: keep both texts.
		const changedElsewhere = onDisk !== before.review && onDisk !== after.review && onDisk !== '';
		result = writeReview(result, changedElsewhere ? `${after.review}\n\n${onDisk}`.trim() : after.review);
	}
	return result;
}

/** Edit one record of a year file. It is found by its heading and, if several have it, by the text it had when read. */
export function editYearFile(
	content: string,
	source: { heading: string; text: string },
	before: EditableMediaFields,
	after: EditableMediaFields
): string {
	const { preface, records } = splitYearFile(content);
	const sameHeading = records.filter((record) => record.heading === source.heading);
	const target = sameHeading.find((record) => record.text.trim() === source.text.trim())
		?? (sameHeading.length === 1 ? sameHeading[0] : undefined);
	if (!target) throw new Error(`Record not found in the changed file: ${source.heading}`);
	target.text = editRecord(target.text, before, after);
	return preface + records.map((record) => record.text).join('');
}
