// @ts-nocheck
/** The settings file: it holds the paths of the records and the TMDB key. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MediaLogSettingTab } from 'medialog-src/settings';
import { Session, FOLDER, GAMES, movie } from './helpers';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pathField(s: Session, value: string): any {
	const tab = new MediaLogSettingTab(s.app, s.plugin);
	tab.display();
	return tab.containerEl.settings.flatMap((entry: any) => entry.controls).find((control: any) => control.value === value);
}

test('control: settings the plugin does not know survive a save', async () => {
	const s = await Session.start({}, { from_a_newer_version: { a: 1 } });
	await s.plugin.saveSettings();
	assert.deepEqual(s.plugin.data.from_a_newer_version, { a: 1 });
});

test('S01 clearing a path goes back to the default path, not to another folder', async () => {
	const s = await Session.start();
	await pathField(s, FOLDER).enter('');
	await pathField(s, GAMES).enter('');
	assert.equal(s.plugin.settings.defaultSaveFolder, FOLDER);
	assert.equal(s.plugin.settings.gameLogPath, GAMES);
});

test('S02 a settings file that cannot be read is not overwritten by a search', async () => {
	const s = await Session.start();
	const plugin = s.plugin;
	plugin.data = undefined;
	plugin.saved = [];
	await plugin.loadSettings();
	plugin.settings.tmdbApiKey = 'typed for this session';
	await s.openAddMovie(movie('新片'));
	await pause(700);
	assert.equal(plugin.saved.length, 0);
});

test('S03 settings changed on another device are taken over, not overwritten by a search', async () => {
	const s = await Session.start();
	s.plugin.data = { ...s.plugin.data, defaultSaveFolder: 'Neu/Filme' };
	await s.plugin.onExternalSettingsChange?.();
	await s.openAddMovie(movie('新片'));
	await pause(700);
	assert.equal(s.plugin.data.defaultSaveFolder, 'Neu/Filme');
	await s.submit({ status: 'completed', watchDate: '2025-07-07' });
	assert.match(s.text('Neu/Filme/2025.md'), /新片/);
});
