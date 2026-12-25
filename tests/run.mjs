/**
 * Bundle the tests against a stand-in for Obsidian and run them with node's own test runner.
 *
 *   npm test                                  test the sources in ./src
 *   MEDIALOG_SRC=<folder> npm test            test other sources, for example an older release
 *   MEDIALOG_OUT=<name> npm test              a folder of its own for the bundles, for runs side by side
 *
 * The bundles go to node_modules/.cache, which git ignores. No vault is opened: all files are in memory.
 */
import esbuild from 'esbuild';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const source = resolve(process.env.MEDIALOG_SRC || join(root, 'src'));
const outdir = join(root, 'node_modules', '.cache', process.env.MEDIALOG_OUT || (process.env.MEDIALOG_SRC ? 'medialog-tests-other' : 'medialog-tests'));
const names = readdirSync(here).filter((name) => name.endsWith('.test.ts'));

await esbuild.build({
	entryPoints: names.map((name) => join(here, name)),
	outdir,
	outExtension: { '.js': '.cjs' },
	bundle: true,
	platform: 'node',
	format: 'cjs',
	target: 'node20',
	alias: { obsidian: join(here, 'obsidian-stub.ts'), 'medialog-src': source },
	loader: { '.md': 'text' },
	logLevel: 'warning'
});

const result = spawnSync(
	process.execPath,
	['--test', '--test-concurrency=3', ...process.argv.slice(2), ...names.map((name) => join(outdir, name.replace(/\.ts$/, '.cjs')))],
	{ stdio: 'inherit' }
);
process.exit(result.status ?? 1);
