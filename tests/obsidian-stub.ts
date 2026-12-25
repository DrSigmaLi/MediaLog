// @ts-nocheck
/**
 * Stand-in for the parts of the `obsidian` module that MediaLog calls. Files live in memory only.
 *
 * The vault follows Obsidian 1.15.1 where it matters for data safety:
 * - `modify` overwrites the file as a whole and does not look whether it changed since the read;
 * - `process` reads, calls back and writes as one queued step, and a throw in the callback writes nothing;
 * - `create` refuses a path that exists, also when the index does not know the file yet;
 * - `read` strips a byte order mark, `process` hands it to the callback;
 * - an interrupted write leaves the first part of the new text on disk.
 */

(globalThis as any).window ??= globalThis;
(globalThis as any).ResizeObserver ??= class { observe() {} disconnect() {} };

const BOM = '\uFEFF';

export function normalizePath(path: string): string {
	let out = path.replace(/([\\/])+/g, '/').replace(/(^\/+|\/+$)/g, '');
	if (out === '') out = '/';
	return out.replace(/\u00A0|\u202F/g, ' ').normalize('NFC');
}

export class TAbstractFile {
	path: string;
	name: string;
	constructor(path: string) {
		this.path = path;
		this.name = path.split('/').pop()!;
	}
}

export class TFolder extends TAbstractFile {}

export class TFile extends TAbstractFile {
	stat = { ctime: 0, mtime: 0, size: 0 };
	get extension() { return this.name.includes('.') ? this.name.split('.').pop() : ''; }
	get basename() { return this.name.replace(/\.[^.]*$/, ''); }
}

export class Vault {
	disk = new Map<string, any>();
	index = new Map<string, TAbstractFile>();
	handlers: Record<string, ((file: any) => void)[]> = {};
	clock = 1000;
	/**
	 * Called once, for a sync program that writes at the worst moment: after a plain `read` has its text, or just
	 * before the closed step of `process`. (Obsidian leaves a gap inside `process` too, between its own read and
	 * write of the disk; no plugin can close that one.)
	 */
	syncAtNextAccess: ((path: string) => void) | null = null;
	/** The next write to this path stops after `keep` characters. */
	breakNextWrite: { path: string; keep: number } | null = null;
	private tail: Promise<unknown> = Promise.resolve();

	constructor(files: Record<string, string> = {}) {
		for (const [path, text] of Object.entries(files)) this.putExternally(path, text);
	}

	private queue<T>(job: () => Promise<T>): Promise<T> {
		const run = this.tail.then(job);
		this.tail = run.catch(() => {});
		return run;
	}

	private addToIndex(path: string) {
		const parts = path.split('/');
		for (let i = 1; i < parts.length; i++) {
			const folder = parts.slice(0, i).join('/');
			if (!this.index.has(folder)) this.index.set(folder, new TFolder(folder));
		}
		if (!this.index.has(path)) this.index.set(path, new TFile(path));
		(this.index.get(path) as TFile).stat.mtime = ++this.clock;
	}

	/** A write by another program or another device. */
	putExternally(path: string, text: string) {
		this.disk.set(path, text);
		this.addToIndex(path);
	}

	removeExternally(path: string) {
		this.disk.delete(path);
		this.index.delete(path);
	}

	text(path: string): string {
		if (!this.disk.has(path)) throw new Error(`test: no such file ${path}`);
		return this.disk.get(path);
	}

	private async writeInPlace(path: string, data: any) {
		await null;
		const stop = this.breakNextWrite;
		if (stop && stop.path === path) {
			this.breakNextWrite = null;
			this.disk.set(path, data.substring(0, stop.keep));
			this.addToIndex(path);
			throw new Error('EIO: write interrupted');
		}
		const isNew = !this.disk.has(path);
		this.disk.set(path, data);
		this.addToIndex(path);
		const file = this.index.get(path);
		for (const handler of this.handlers[isNew ? 'create' : 'modify'] ?? []) handler(file);
	}

	getAbstractFileByPath(path: string) { return this.index.get(path) ?? null; }
	getFiles() { return [...this.index.values()].filter((file) => file instanceof TFile); }
	getResourcePath(file: TFile) { return `app://${file.path}`; }
	on(name: string, handler: (file: any) => void) { (this.handlers[name] ??= []).push(handler); return {}; }

	async read(file: TFile): Promise<string> {
		const text = await this.queue(async () => {
			if (!this.disk.has(file.path)) throw new Error('ENOENT');
			return this.disk.get(file.path);
		});
		this.letSyncWrite(file.path);
		return text.startsWith(BOM) ? text.substring(1) : text;
	}

	private letSyncWrite(path: string) {
		const sync = this.syncAtNextAccess;
		this.syncAtNextAccess = null;
		sync?.(path);
	}

	async modify(file: TFile, data: string) {
		await this.queue(() => this.writeInPlace(file.path, data));
	}

	async process(file: TFile, change: (data: string) => string): Promise<string> {
		return this.queue(async () => {
			this.letSyncWrite(file.path);
			if (!this.disk.has(file.path)) throw new Error('ENOENT');
			const before = this.disk.get(file.path);
			const after = change(before);
			if (after !== before) await this.writeInPlace(file.path, after);
			return after;
		});
	}

	private async createAny(path: string, data: any) {
		const target = normalizePath(path);
		await null;
		if (this.disk.has(target)) throw new Error('File already exists.');
		const folder = target.split('/').slice(0, -1).join('/');
		if (folder && !this.index.has(folder)) throw new Error('ENOENT: no such folder');
		await this.queue(() => this.writeInPlace(target, data));
		return this.index.get(target);
	}

	create(path: string, data: string) { return this.createAny(path, data); }
	createBinary(path: string, data: ArrayBuffer) { return this.createAny(path, data); }

	async createFolder(path: string) {
		const target = normalizePath(path);
		if (this.index.has(target)) throw new Error('Folder already exists.');
		this.addToIndex(`${target}/x`);
		this.index.delete(`${target}/x`);
		return this.index.get(target);
	}
}

/** Just enough of a DOM element for the views and dialogs. */
export class El {
	tag: string;
	cls = '';
	textContent = '';
	value = '';
	children: El[] = [];
	settings: Setting[] = [];
	attrs: Record<string, any> = {};
	clientWidth = 1200;
	listeners: Record<string, ((event: any) => void)[]> = {};
	classList = { toggle() {}, add() {}, remove() {} };

	constructor(tag = 'div', options: any = {}) {
		this.tag = tag;
		this.cls = options.cls ?? '';
		this.textContent = options.text ?? '';
		this.attrs = options.attr ?? {};
		if (this.attrs.value !== undefined) this.value = this.attrs.value;
	}
	createEl(tag: string, options?: any) { const el = new El(tag, options); this.children.push(el); return el; }
	createDiv(options?: any) { return this.createEl('div', options); }
	createSpan(options?: any) { return this.createEl('span', options); }
	empty() { this.children = []; this.settings = []; }
	remove() {}
	focus() {}
	addEventListener(name: string, handler: (event: any) => void) { (this.listeners[name] ??= []).push(handler); }
	click() { for (const handler of this.listeners.click ?? []) handler({ stopPropagation() {} }); }
	all(): El[] { return this.children.flatMap((child) => [child, ...child.all()]); }
}

export class App {
	vault: Vault;
	modals: Modal[] = [];
	notices: string[] = [];
	leaves: any[] = [];
	workspace: any;

	constructor(files: Record<string, string> = {}) {
		this.vault = new Vault(files);
		this.workspace = {
			onLayoutReady: (callback: () => void) => callback(),
			getLeavesOfType: () => this.leaves,
			getActiveViewOfType: () => null,
			getRightLeaf: () => null,
			revealLeaf: async () => {},
			openLinkText: async () => {}
		};
		App.current = this;
	}
	static current: App;
}

export class Notice {
	constructor(message: string) { App.current.notices.push(message); }
}

export class Modal {
	app: App;
	contentEl = new El();
	constructor(app: App) { this.app = app; }
	open() { this.app.modals.push(this); (this as any).onOpen?.(); }
	close() {
		this.app.modals = this.app.modals.filter((modal) => modal !== this);
		(this as any).onClose?.();
	}
}

export class ItemView {
	app: App;
	leaf: any;
	containerEl = new El();
	constructor(leaf: any) {
		this.leaf = leaf;
		this.app = leaf.app;
		this.containerEl.createDiv();
		this.containerEl.createDiv();
	}
}

export class WorkspaceLeaf {}

export class Plugin {
	app: App;
	manifest: any;
	/** What `data.json` holds; `undefined` stands for a file that cannot be read. */
	data: any = null;
	saved: any[] = [];
	commands: Record<string, any> = {};
	viewFactory: ((leaf: any) => any) | null = null;
	settingTab: any = null;
	constructor(app: App, manifest: any) { this.app = app; this.manifest = manifest; }
	registerView(_type: string, factory: (leaf: any) => any) { this.viewFactory = factory; }
	registerEvent() {}
	addRibbonIcon() { return new El(); }
	addSettingTab(tab: any) { this.settingTab = tab; }
	addCommand(command: any) { this.commands[command.id] = command; }
	async loadData() { return this.data === undefined ? undefined : structuredClone(this.data); }
	async saveData(data: any) { this.data = structuredClone(data); this.saved.push(this.data); }
}

export class PluginSettingTab {
	containerEl = new El();
	constructor(public app: App, public plugin: any) {}
}

class Control {
	inputEl: any = { type: 'text', rows: 0, focus() {} };
	extraSettingsEl = new El();
	value: any = '';
	options: string[] = [];
	label = '';
	private change: (value: any) => void = () => {};
	private press: () => void = () => {};
	setValue(value: any) { this.value = value; return this; }
	setPlaceholder() { return this; }
	setIcon() { return this; }
	setTooltip() { return this; }
	addOption(value: string) { this.options.push(value); return this; }
	onChange(callback: (value: any) => void) { this.change = callback; return this; }
	setButtonText(text: string) { this.label = text; return this; }
	setCta() { return this; }
	onClick(callback: () => void) { this.press = callback; return this; }
	/** What a person does. */
	enter(value: any) { this.value = value; return this.change(value); }
	click() { this.press(); }
}

export class Setting {
	name = '';
	controls: Control[] = [];
	constructor(container: El) { container.settings.push(this); }
	setName(name: string) { this.name = name; return this; }
	setDesc() { return this; }
	setHeading() { return this; }
	private add(callback: (control: Control) => void) {
		const control = new Control();
		this.controls.push(control);
		callback(control);
		return this;
	}
	addText(callback: any) { return this.add(callback); }
	addTextArea(callback: any) { return this.add(callback); }
	addDropdown(callback: any) { return this.add(callback); }
	addToggle(callback: any) { return this.add(callback); }
	addButton(callback: any) { return this.add(callback); }
	addExtraButton(callback: any) { return this.add(callback); }
}

export class Menu {
	static last: Menu;
	items: { title: string; run: () => void }[] = [];
	constructor() { Menu.last = this; }
	addItem(callback: (item: any) => void) {
		const entry = { title: '', run: () => {} };
		const item = {
			setTitle(title: string) { entry.title = title; return item; },
			setChecked() { return item; },
			onClick(run: () => void) { entry.run = run; return item; }
		};
		callback(item);
		this.items.push(entry);
		return this;
	}
	showAtMouseEvent() {}
}

export function setIcon(element: El, icon: string) { element.attrs.icon = icon; }

export const moment = { locale: () => 'zh-cn' };

/** Tests put the answers of TMDB here, keyed by the path of the address. */
export const web: { answers: Record<string, any>; status: Record<string, number> } = { answers: {}, status: {} };

export async function requestUrl({ url }: { url: string }) {
	const path = new URL(url).pathname;
	if (!(path in web.answers)) throw new Error(`test: no answer for ${path}`);
	return { status: web.status[path] ?? 200, json: web.answers[path], arrayBuffer: new TextEncoder().encode(path).buffer };
}
