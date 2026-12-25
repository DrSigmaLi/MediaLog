// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session } from './helpers';

test('T01 before the user picks a TMDB language it is that of the interface', async () => {
	for (const [uiLanguage, expected] of [['zh-CN', 'zh-CN'], ['en-US', 'en-US'], ['ja-JP', 'ja-JP'], ['de-DE', 'en-US']]) {
		const s = await Session.start({}, { uiLanguage });
		assert.equal(s.plugin.settings.tmdbLanguage, expected);
	}
});

test('T02 a TMDB language that was picked stays', async () => {
	const s = await Session.start({}, { uiLanguage: 'en-US', tmdbLanguage: 'zh-CN' });
	assert.equal(s.plugin.settings.tmdbLanguage, 'zh-CN');
});
