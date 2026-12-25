// @ts-nocheck
/** What a card says. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, BOOKS, GAMES, Y2025, record, yearFile } from './helpers';

const part = (card: any, cls: string) => card.element.all().filter((el: any) => el.cls === cls).map((el: any) => el.textContent);

test('C01 without a score the card shows a dash, not 0.0', async () => {
	const s = await Session.start({ [GAMES]: JSON.stringify([{ title: '无分', platform: 'PC' }, { title: '有分', personal_rating: 8, tmdb_rating: 7.5 }]) });
	await s.chooseTab(1);
	const [none, some] = ['无分', '有分'].map((title) => s.cards().find((card) => card.title === title));
	assert.deepEqual([part(none, 'movielog-score-main'), part(none, 'movielog-score-unit'), part(none, 'movielog-meta-value')[3]], [['–'], [], '–']);
	assert.deepEqual([part(some, 'movielog-score-main'), part(some, 'movielog-score-unit'), part(some, 'movielog-meta-value')[3]], [['8.0'], ['/10'], '7.5/10']);
});

test('C02 behind the clock of a game stand the hours played', async () => {
	const s = await Session.start({ [GAMES]: JSON.stringify([{ title: '玩过', platform: 'PC', playtime_hours: 23 }, { title: '没记', platform: 'PC' }]) });
	await s.chooseTab(1);
	const clock = (title: string) => part(s.cards().find((card) => card.title === title), 'movielog-meta-value')[2];
	assert.equal(clock('玩过'), '23h');
	assert.equal(clock('没记'), '未记录');
});

test('C03 the day under the year is the day in the file, in the language of the wall, in every time zone', async () => {
	const zone = process.env.TZ;
	try {
		for (const place of ['Australia/Sydney', 'America/Los_Angeles']) {
			process.env.TZ = place;
			for (const [uiLanguage, day] of [['zh-CN', '周一.5.5'], ['en-US', 'Mon.5.5'], ['ja-JP', '月.5.5']]) {
				const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { date: '2025-05-05' })]) }, { uiLanguage });
				assert.deepEqual(part(s.cards()[0], 'movielog-poster-card-date'), [day], `${place} ${uiLanguage}`);
			}
		}
	} finally {
		if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
	}
});

test('C04 a date in words is shown as it is written', async () => {
	const s = await Session.start({ [Y2025]: yearFile(2025, [record('甲', { date: '五月' })]) });
	assert.deepEqual(part(s.cards()[0], 'movielog-poster-card-year'), ['五月']);
	assert.deepEqual(part(s.cards()[0], 'movielog-poster-card-date'), []);
});

test('C05 a book without type and year is named in the language of the wall, and the filter for it finds it', async () => {
	const s = await Session.start({ [BOOKS]: JSON.stringify([{ title: 'No year' }, { title: 'With year', year: '2024' }]) }, { uiLanguage: 'en-US' });
	await s.chooseTab(2);
	assert.equal(part(s.cards().find((card) => card.title === 'No year'), 'movielog-meta-value')[0], 'Book');
	assert.deepEqual(s.view.years().map((year: any) => year.value), ['Unknown', '2024']);
	s.view.selectedYear = 'Unknown';
	s.view.renderFilteredView(s.view.containerEl.children[1]);
	assert.deepEqual(s.titles(), ['No year']);
});
