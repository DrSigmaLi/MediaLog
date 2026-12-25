import { withoutOwnSections } from './record-text';

/** Split a year file into its records, and put a new record at its place by date. Text here has "\n" line ends. */

export interface YearFileRecord {
	/** The heading line without its "## ". */
	heading: string;
	/** The whole record as it stands in the file, heading and trailing blank lines included. */
	text: string;
}

export interface YearFile {
	/** Everything above the first record: front matter, title, notes. */
	preface: string;
	records: YearFileRecord[];
}

/** What makes a "## " section a record. A "## " heading inside a review has none of these. */
const RECORD_MARK = /^## (?:🎬|📺)|^(?:### |(?:> )?\*\*)(?:电影信息|本季信息|Movie Info|Season Info)|^- \*\*TMDB ID\*\*:/mu;
/** A date alone makes a record too, unless the record above still lacks its own: then its review stands above its dates. */
const DATE_MARK = /^- \*\*(?:完成日期|Completed Date)\*\*:/m;

/** No text is dropped: `preface` plus the texts of the records is the file again. */
export function splitYearFile(content: string): YearFile {
	const file: YearFile = { preface: '', records: [] };
	for (const section of content.split(/(?=^## )/m)) {
		const last = file.records[file.records.length - 1];
		const isRecord = RECORD_MARK.test(section) || (DATE_MARK.test(section) && (!last || DATE_MARK.test(last.text)));
		if (section.startsWith('## ') && isRecord) {
			file.records.push({ heading: (section.split('\n')[0] || '').substring(3), text: section });
		} else if (last) {
			last.text += section;
		} else {
			file.preface += section;
		}
	}
	return file;
}

function completedDate(record: string): string {
	return record.match(/\*\*(?:完成日期|Completed Date)\*\*:[^\S\n]*(\d{4}-\d{2}-\d{2})/)?.[1] || '';
}

/** What the user wrote under headings of their own below the last record, like a summary of the year: where it starts. */
function ownEndStart(text: string): number {
	const closing = withoutOwnSections(text).length;
	const line = /^\n---[^\S\n]*\n/.exec(text.substring(closing))?.[0];
	return line ? closing + line.length : text.length;
}

/**
 * Add a record and sort all by completion date, newest first; records without a date go last, in their old order.
 * The end of the file, where a summary of the year may stand, stays the end.
 */
export function insertRecord(content: string, newRecord: string): string {
	const { preface, records } = splitYearFile(content);
	const sort = (texts: string[]) => [newRecord, ...texts]
		.map((text, index) => ({ text: text.trim(), date: completedDate(text), index }))
		.sort((a, b) => b.date.localeCompare(a.date) || a.index - b.index)
		.map((record) => record.text);
	const texts = records.map((record) => record.text);
	let sorted = sort(texts);
	const last = texts[texts.length - 1] ?? '';
	const start = ownEndStart(last);
	const ownEnd = last.substring(start).trim();
	if (ownEnd) {
		const without = sort([...texts.slice(0, -1), last.substring(0, start)]);
		// below a record that has no line of dashes at its end, the summary would become part of its review
		const lowest = without[without.length - 1] ?? '';
		if (/\n---$/.test(lowest) && ownEndStart(`${lowest}\n\n${ownEnd}`) <= lowest.length + 1) sorted = [...without, ownEnd];
	}
	return (preface.trim() ? `${preface.trimEnd()}\n\n` : '') + sorted.join('\n\n');
}
