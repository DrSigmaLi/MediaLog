// @ts-nocheck
/**
 * The promise of the README: files written by MovieLog still work.
 * The fixtures were written by the record writers of MovieLog 0.2.0 to 0.8.3 themselves, from invented titles.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, Y2025, block, field, lostLines, movie } from './helpers';
import v020 from './fixtures/movielog-0.2.0.md';
import v050 from './fixtures/movielog-0.5.0.md';
import v060 from './fixtures/movielog-0.6.0.md';
import v070 from './fixtures/movielog-0.7.0.md';
import v083 from './fixtures/movielog-0.8.3.md';

const files = { '0.2.0': v020, '0.5.0': v050, '0.6.0': v060, '0.7.0': v070, '0.8.3': v083 };

for (const [version, text] of Object.entries(files)) {
	test(`M1 MovieLog ${version}: all three records are shown with their values`, async () => {
		const s = await Session.start({ [Y2025]: text });
		assert.deepEqual(s.titles().sort(), ['虚构剧集 - 第 1 季', '计划的电影', '看完的电影'].sort());
		s.openCard('看完的电影');
		assert.deepEqual(
			['status', 'watchDate', 'rating', 'platform'].map((key) => s.shown(key)),
			['completed', '2025-05-05', '8.5', '影院']
		);
	});

	test(`M2 MovieLog ${version}: finishing a planned film loses nothing`, async () => {
		const s = await Session.start({ [Y2025]: text });
		await s.edit('计划的电影', { status: 'completed', watchDate: '2025-07-07', rating: '9', platform: '电视', review: '好。' });
		const after = block(s.text(Y2025), '计划的电影');
		assert.deepEqual(
			['记录日期', '完成日期', '我的评分', '观看平台', '观看状态'].map((label) => field(after, label)),
			['2025-04-04', '2025-07-07', '9', '电视', '已看完']
		);
		assert.equal(block(s.text(Y2025), '看完的电影').trim(), block(text, '看完的电影').trim());
	});

	test(`M3 MovieLog ${version}: adding a film loses nothing`, async () => {
		const s = await Session.start({ [Y2025]: text });
		await s.addMovie(movie('新片'), { status: 'completed', watchDate: '2025-07-07' });
		assert.deepEqual(lostLines(text, s.text(Y2025)), ['total_movies: 2']);
		assert.equal(s.titles().length, 4);
	});
}
