// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, FOLDER, movie } from './helpers';

test('Y01 a typed year that disagrees with the date is not dropped silently', async () => {
	const s = await Session.start();
	await s.openAddMovie(movie('老片'), 'command');
	await s.submit({ year: '2020', watchDate: '2025-05-05' });
	assert.ok(s.notices.some((notice) => notice.includes('2020') && notice.includes('2025-05-05')));
	assert.equal(s.shown('year'), '2020');
	assert.equal(s.app.vault.disk.size, 0);
	await s.submit({ watchDate: '' });
	assert.match(s.text(`${FOLDER}/2020.md`), /老片/);
});

test('Y02 a date of another year needs no change of the year', async () => {
	const s = await Session.start();
	await s.addMovie(movie('去年看的'), { watchDate: '2024-05-05' }, 'command');
	assert.match(s.text(`${FOLDER}/2024.md`), /去年看的/);
});
