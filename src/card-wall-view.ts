import { App, ItemView, Menu, Modal, normalizePath, Notice, setIcon, Setting, TFile, WorkspaceLeaf } from 'obsidian';
import { PluginSettings, SortBy, normalizeCardWallIcon } from './types';
import { resolveUiLanguage, t } from './i18n';
import { SearchModal } from './search-modal';
import { getMovieDetails, getSeasonDetails, getTVShowDetails } from './tmdb-api';
import {
	createRecordFile,
	generateMovieRecord,
	generateMovieFileName,
	generateTVRecord,
	generateTVFileName,
	UserRecordInput
} from './record-generator';
import { localToday, openOrCreateFile, reportError } from './utils';
import { appendJsonRecord, editText, EditableMediaFields, editYearFile, readReview, reviewEndsEarly, reviewHoldsRecord, toUnixLineEnds, withoutOwnSections, writeReview } from './record-text';
import { splitYearFile } from './sort-records';

export const VIEW_TYPE_MEDIALOG = 'medialog-wall';

type MediaMode = 'media' | 'games' | 'books';
type RecordType = 'movie' | 'tv' | 'anime' | 'game' | 'book';
type CatalogRecordKind = 'game' | 'book';
type SortDirection = 'asc' | 'desc';

interface ParsedRecord {
	type: RecordType;
	title: string;
	poster: string;
	genres: string[];
	tmdb_rating: number;
	release_date: string;
	added_date: string | null;
	tmdb_link: string;
	duration: number;
	season_number?: number;
	season_name?: string;
	episode_count?: number;
	watch_date: string | null;
	watch_status: string;
	personal_rating: number | null;
	/** The rating as it stands in the file. */
	rating_text?: string;
	year: string;
	overview: string;
	watch_platform: string | null;
	review: string | null;
	category: string;
	source_note?: string;
	en_name?: string;
	playtime_hours?: number;
	total_pages?: number;
	current_page?: number;
	published_date?: string;
	source_path?: string;
	source_heading?: string;
	/** The record as it stood in the file when it was read. */
	source_text?: string;
}

interface CatalogRecordInput {
	title: string;
	date: string;
	rating: string;
	category: string;
	status: string;
	link: string;
	poster: string;
	overview: string;
}

interface CacheEntry {
	mtime: number;
	records: ParsedRecord[];
}

const COLOR_THEMES = ['pink', 'blue', 'green', 'peach'];
const MODES: { id: MediaMode; labelKey: 'tabs.media' | 'tabs.games' | 'tabs.books' }[] = [
	{ id: 'media', labelKey: 'tabs.media' },
	{ id: 'games', labelKey: 'tabs.games' },
	{ id: 'books', labelKey: 'tabs.books' }
];

export class MediaLogView extends ItemView {
	private settings: PluginSettings;
	private resizeObserver: ResizeObserver | null = null;
	private allRecords: ParsedRecord[] = [];
	private fileCache = new Map<string, CacheEntry>();
	private jsonCache = new Map<string, CacheEntry>();
	private refreshTimer: number | null = null;
	private refreshTurn = 0;
	private static readonly REFRESH_DEBOUNCE_MS = 300;
	private static readonly BREAKPOINT = 580;
	private static readonly COMPACT_FILTER_COUNT_BREAKPOINT = 1000;
	private selectedMode: MediaMode = 'media';
	private selectedYear: string | null = null;
	private selectedCategory: string | null = null;
	private selectedStatus: string | null = null;
	private searchQuery = '';
	private selectedSort: SortBy = SortBy.WATCH_DATE;
	private selectedSortDirection: SortDirection = 'desc';
	private compactFilterCounts = false;

	constructor(leaf: WorkspaceLeaf, settings: PluginSettings) {
		super(leaf);
		this.settings = settings;
		this.selectedSort = settings.sortBy;
	}

	getViewType(): string {
		return VIEW_TYPE_MEDIALOG;
	}

	getDisplayText(): string {
		return 'Media log';
	}

	getIcon(): string {
		return normalizeCardWallIcon(this.settings.cardWallIcon);
	}

	async onOpen(): Promise<void> {
		const container = this.containerEl.children[1] as HTMLElement | undefined;
		if (!container) return;
		container.empty();
		await this.doRefresh();
		this.setupResizeObserver(container);
	}

	async onClose(): Promise<void> {
		this.cleanupResizeObserver();
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
			this.refreshTimer = null;
		}
		this.fileCache.clear();
		this.jsonCache.clear();
	}

	refreshCards(): void {
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
		}
		this.refreshTimer = window.setTimeout(() => {
			this.refreshTimer = null;
			this.doRefresh().catch((error) => {
				console.error(`[MediaLog] ${t(this.settings, 'error.refreshWall')}:`, error);
			});
		}, MediaLogView.REFRESH_DEBOUNCE_MS);
	}

	private async doRefresh(): Promise<void> {
		const container = this.containerEl.children[1] as HTMLElement | undefined;
		if (!container) return;
		this.compactFilterCounts = container.clientWidth < MediaLogView.COMPACT_FILTER_COUNT_BREAKPOINT;
		const turn = ++this.refreshTurn;
		const records = await this.loadAllRecords();
		// Another tab was chosen, or another refresh began, while these files were read: its answer counts.
		if (turn !== this.refreshTurn) return;
		this.allRecords = records;
		this.renderFilteredView(container);
	}

	private renderFilteredView(container: HTMLElement): void {
		container.empty();

		let filtered = [...this.allRecords];
		if (this.selectedYear) filtered = filtered.filter((record) => this.yearLabel(record) === this.selectedYear);
		if (this.selectedCategory) filtered = filtered.filter((record) => record.category === this.selectedCategory);
		if (this.selectedStatus) filtered = filtered.filter((record) => this.getStatusGroup(record.watch_status) === this.selectedStatus);
		if (this.searchQuery) filtered = filtered.filter((record) => matchesRecordQuery(record, this.searchQuery));

		this.sortRecords(filtered);

		const header = container.createDiv({ cls: 'movielog-poster-header' });
		const headerLeft = header.createDiv({ cls: 'movielog-header-left' });
		const tabs = headerLeft.createDiv({ cls: 'movielog-mode-tabs' });
		for (const mode of MODES) {
			const tab = tabs.createEl('button', {
				cls: `movielog-mode-tab ${this.selectedMode === mode.id ? 'is-active' : ''}`,
				text: t(this.settings, mode.labelKey)
			});
				tab.addEventListener('click', () => {
					this.selectedMode = mode.id;
					this.selectedYear = null;
					this.selectedCategory = null;
					this.selectedStatus = null;
					this.searchQuery = '';
					void this.doRefresh();
				});
		}

		headerLeft.createDiv({ cls: 'movielog-stats-sub', text: this.statsText(filtered) });

		const filters = header.createDiv({ cls: 'movielog-year-filter' });
		this.renderSearchButton(filters, container);
		this.renderAddRecordButton(filters);
		this.renderSelect(filters, this.yearFilterLabel(), this.years(), this.selectedYear, (value) => {
			this.selectedYear = value;
			this.renderFilteredView(container);
		});
		this.renderSelect(filters, this.categoryFilterLabel(), this.categories(), this.selectedCategory, (value) => {
			this.selectedCategory = value;
			this.renderFilteredView(container);
		});
		this.renderSelect(filters, t(this.settings, 'filters.allStatus'), this.statuses(), this.selectedStatus, (value) => {
			this.selectedStatus = value;
			this.renderFilteredView(container);
		});
		this.renderSortSelect(filters, (value, direction) => {
			this.selectedSort = value;
			this.selectedSortDirection = direction;
			this.renderFilteredView(container);
		});

		if (filtered.length === 0) {
			this.renderEmptyState(container);
			return;
		}

		const grid = container.createDiv({ cls: `movielog-poster-wall is-${this.selectedMode}` });
		for (let i = 0; i < filtered.length; i++) {
			this.renderPosterCard(grid, filtered[i]!, COLOR_THEMES[i % COLOR_THEMES.length]!);
		}
	}

	private renderSelect(
		container: HTMLElement,
		defaultLabel: string,
		options: { value: string; label: string; count: number }[],
		selectedValue: string | null,
		onChange: (value: string | null) => void
	): void {
		const select = container.createEl('select');
		const total = this.allRecords.length;
		const unit = this.selectedMode === 'media' ? t(this.settings, 'units.media') : t(this.settings, 'units.item');
		select.createEl('option', { text: `${defaultLabel}（${this.formatCount(total, unit)}）`, attr: { value: '' } });
		for (const option of options) {
			const item = select.createEl('option', {
				text: `${option.label}（${this.formatCount(option.count, unit)}）`,
				attr: { value: option.value }
			});
			if (option.value === selectedValue) item.selected = true;
		}
		select.value = selectedValue || '';
		select.addEventListener('change', () => onChange(select.value || null));
	}

	private formatCount(count: number, unit: string): string {
		if (resolveUiLanguage(this.settings.uiLanguage) !== 'en-US') return `${count}${unit}`;
		return this.compactFilterCounts ? `${count}` : `${count} ${unit}`;
	}

	private renderSortSelect(container: HTMLElement, onChange: (value: SortBy, direction: SortDirection) => void): void {
		const sortButton = container.createEl('button', {
			cls: 'clickable-icon movielog-sort-menu-button',
			attr: {
				'aria-label': t(this.settings, 'sort.aria'),
				title: t(this.settings, 'sort.title', { label: this.currentSortLabel() })
			}
		});
		setIcon(sortButton, 'arrow-up-down');
		const options = this.sortOptions();

		sortButton.addEventListener('click', (event) => {
			const menu = new Menu();
			for (const option of options) {
				menu.addItem((item) => {
					item
						.setTitle(option.label)
						.setChecked(option.value === this.selectedSort && option.direction === this.selectedSortDirection)
						.onClick(() => onChange(option.value, option.direction));
				});
			}
			menu.showAtMouseEvent(event);
		});
	}

	private renderSearchButton(container: HTMLElement, viewContainer: HTMLElement): void {
		const searchButton = container.createEl('button', {
			cls: 'clickable-icon movielog-action-button',
			attr: {
				'aria-label': t(this.settings, 'action.searchRecords'),
				title: t(this.settings, 'action.searchRecords')
			}
		});
		setIcon(searchButton, 'search');
		searchButton.addEventListener('click', () => {
			new ExistingRecordSearchModal(
				this.app,
				this.settings,
				this.allRecords,
				this.searchQuery,
				(query) => {
					this.searchQuery = query;
					this.renderFilteredView(viewContainer);
				}
			).open();
		});
	}

	private renderAddRecordButton(container: HTMLElement): void {
		const addButton = container.createEl('button', {
			cls: 'clickable-icon movielog-action-button',
			attr: {
				'aria-label': t(this.settings, 'action.addRecord'),
				title: t(this.settings, 'action.addRecord')
			}
		});
		setIcon(addButton, 'plus');
		addButton.addEventListener('click', (event) => {
			const menu = new Menu();
			menu.addItem((item) => item
				.setTitle(t(this.settings, 'command.addMovie'))
				.onClick(() => this.openAddMovieSearch()));
			menu.addItem((item) => item
				.setTitle(t(this.settings, 'command.addTv'))
				.onClick(() => this.openAddTvSearch()));
			menu.addItem((item) => item
				.setTitle(t(this.settings, 'action.addGame'))
				.onClick(() => this.openAddGameRecord()));
			menu.addItem((item) => item
				.setTitle(t(this.settings, 'action.addBook'))
				.onClick(() => this.openAddBookRecord()));
			menu.showAtMouseEvent(event);
		});
	}

	private renderEmptyState(container: HTMLElement): void {
		const emptyState = container.createDiv({ cls: 'movielog-empty-state' });
		const hasAnyConfiguredSource = this.hasConfiguredSource();
		if (hasAnyConfiguredSource) {
			emptyState.createEl('p', { text: this.emptyText() });
			return;
		}

		emptyState.createEl('h3', { text: t(this.settings, 'onboarding.title') });
		emptyState.createEl('p', { text: t(this.settings, 'onboarding.desc') });
		emptyState.createEl('p', { text: t(this.settings, 'onboarding.hint') });

		const actions = emptyState.createDiv({ cls: 'movielog-onboarding-actions' });
		const createButton = actions.createEl('button', {
			cls: 'mod-cta',
			text: t(this.settings, 'onboarding.createDefault')
		});
		createButton.addEventListener('click', () => {
			void this.createDefaultMediaLibrary();
		});

		const settingsButton = actions.createEl('button', {
			text: t(this.settings, 'onboarding.openSettings')
		});
		settingsButton.addEventListener('click', () => openPluginSettings(this.app));
	}

	private hasConfiguredSource(): boolean {
		const mediaFolder = cleanPath(this.settings.defaultSaveFolder);
		const gamePath = cleanPath(this.settings.gameLogPath);
		const bookPath = cleanPath(this.settings.bookLogPath);
		return Boolean(
			this.app.vault.getAbstractFileByPath(mediaFolder)
			|| this.app.vault.getAbstractFileByPath(gamePath)
			|| this.app.vault.getAbstractFileByPath(bookPath)
		);
	}

	private async createDefaultMediaLibrary(): Promise<void> {
		try {
			const mediaFolder = cleanPath(this.settings.defaultSaveFolder);
			const gamePath = cleanPath(this.settings.gameLogPath);
			const bookPath = cleanPath(this.settings.bookLogPath);

			await ensureFolder(this.app, mediaFolder);
			await ensureFile(this.app, `${mediaFolder}/${new Date().getFullYear()}.md`, '');
			await ensureJsonArrayFile(this.app, gamePath);
			await ensureJsonArrayFile(this.app, bookPath);

			this.fileCache.clear();
			this.jsonCache.clear();
			await this.doRefresh();
			new Notice(t(this.settings, 'onboarding.status.ready'));
		} catch (error) {
			reportError(t(this.settings, 'error.createRecord'), error);
		}
	}

	private openAddMovieSearch(): void {
		if (!this.settings.tmdbApiKey) {
			new Notice(t(this.settings, 'notice.configureTmdb'));
			return;
		}
		new SearchModal(this.app, this.settings.tmdbApiKey, this.settings.tmdbLanguage, 'movie', (result) => {
			void (async () => {
				try {
					new Notice(t(this.settings, 'notice.fetchingMovie'));
					const details = await getMovieDetails(result.id, this.settings.tmdbApiKey, this.settings.tmdbLanguage);
					this.askAndSave(newRecordFields(), 'modal.addRecord.title', 'error.createRecord', async (userInput) => {
						const content = applyReviewToGeneratedContent(generateMovieRecord(details, this.settings, userInput), userInput.review);
						const file = await createRecordFile(
							this.app,
							content,
							this.settings.defaultSaveFolder,
							generateMovieFileName(details),
							userInput.watchDate || null,
							'movie'
						);
						await this.showSaved(file, t(this.settings, 'notice.created', { name: file.basename }));
					});
				} catch (error) {
					reportError(t(this.settings, 'error.fetchMovie'), error);
				}
			})();
		}).open();
	}

	private openAddTvSearch(): void {
		if (!this.settings.tmdbApiKey) {
			new Notice(t(this.settings, 'notice.configureTmdb'));
			return;
		}
		new SearchModal(this.app, this.settings.tmdbApiKey, this.settings.tmdbLanguage, 'tv', (result) => {
			void (async () => {
				try {
					new Notice(t(this.settings, 'notice.fetchingTv'));
					const showDetails = await getTVShowDetails(result.id, this.settings.tmdbApiKey, this.settings.tmdbLanguage);
					const { SeasonModal } = await import('./season-modal');
					new SeasonModal(this.app, showDetails, (seasonNumber) => {
						void (async () => {
							try {
								new Notice(t(this.settings, 'notice.fetchingSeason'));
								const seasonDetails = await getSeasonDetails(
									showDetails.id,
									seasonNumber,
									this.settings.tmdbApiKey,
									this.settings.tmdbLanguage
								);
								this.askAndSave(newRecordFields(), 'modal.addRecord.title', 'error.createRecord', async (userInput) => {
									const content = applyReviewToGeneratedContent(
										generateTVRecord(showDetails, seasonDetails, this.settings, userInput),
										userInput.review
									);
									const file = await createRecordFile(
										this.app,
										content,
										this.settings.defaultSaveFolder,
										generateTVFileName(showDetails, seasonNumber),
										userInput.watchDate || null,
										'tv'
									);
									await this.showSaved(file, t(this.settings, 'notice.created', { name: file.basename }));
								});
							} catch (error) {
								reportError(t(this.settings, 'error.fetchSeason'), error);
							}
						})();
					}).open();
				} catch (error) {
					reportError(t(this.settings, 'error.fetchTv'), error);
				}
			})();
		}).open();
	}

	/** Ask for the personal fields and save them. When saving fails, the dialog comes back with what was typed. */
	private askAndSave(
		initial: EditableMediaFields,
		titleKey: 'modal.addRecord.title' | 'modal.editRecord.title',
		errorKey: 'error.createRecord' | 'error.updateRecord',
		save: (fields: EditableMediaFields) => Promise<void>
	): void {
		new MediaLogRecordInputModal(this.app, this.settings, initial, (fields) => {
			const refused = reviewHoldsRecord(fields.review) ? 'error.reviewHeading' : reviewEndsEarly(fields.review) ? 'error.reviewEndsEarly' : null;
			const saved = refused ? Promise.reject(new Error(t(this.settings, refused))) : save(fields);
			saved.catch((error) => {
				reportError(t(this.settings, errorKey), error);
				this.askAndSave(fields, titleKey, errorKey, save);
			});
		}, titleKey).open();
	}

	/** After a successful write. A fault in drawing the wall must not look like a failed write. */
	private async showSaved(file: TFile, message: string): Promise<void> {
		this.fileCache.delete(file.path);
		this.jsonCache.delete(file.path);
		new Notice(message);
		await this.doRefresh().catch((error) => {
			console.error(`[MediaLog] ${t(this.settings, 'error.refreshWall')}:`, error);
		});
	}

	private openAddGameRecord(initial?: CatalogRecordInput): void {
		new CatalogRecordModal(this.app, this.settings, 'game', (input) => {
			void this.createCatalogRecord('game', input);
		}, initial).open();
	}

	private openAddBookRecord(initial?: CatalogRecordInput): void {
		new CatalogRecordModal(this.app, this.settings, 'book', (input) => {
			void this.createCatalogRecord('book', input);
		}, initial).open();
	}

	private async createCatalogRecord(kind: CatalogRecordKind, input: CatalogRecordInput): Promise<void> {
		const recordPath = cleanPath(kind === 'game' ? this.settings.gameLogPath : this.settings.bookLogPath);
		try {
			const title = input.title.trim();
			const date = input.date.trim();
			const category = input.category.trim()
				|| t(this.settings, kind === 'game' ? 'category.game' : 'category.book');
			const rating = nullableNumber(input.rating) ?? (input.rating.trim() || null);
			const record = {
				mode: kind === 'game' ? 'games' : 'books',
				type: kind,
				title,
				poster: input.poster.trim(),
				genres: category ? [category] : [],
				tmdb_rating: 0,
				release_date: '',
				published_date: '',
				tmdb_link: input.link.trim(),
				duration: 0,
				watch_date: date || null,
				watch_status: input.status || 'planned',
				personal_rating: rating,
				year: yearFromDate(date),
				overview: input.overview.trim(),
				watch_platform: kind === 'game' ? category : null,
				category,
				en_name: '',
				playtime_hours: 0,
				total_pages: 0,
				current_page: 0,
				review: input.overview.trim(),
				added_date: new Date().toISOString(),
				source_note: ''
			};

			const file = await openOrCreateFile(this.app, recordPath);
			await this.app.vault.process(file, (existing) => editText(existing, (text) => appendJsonRecord(text, record)));
			await this.showSaved(file, t(this.settings, 'notice.created', { name: title }));
		} catch (error) {
			reportError(t(this.settings, 'error.createRecord'), error);
			if (kind === 'game') this.openAddGameRecord(input);
			else this.openAddBookRecord(input);
		}
	}

	private sortOptions(): { value: SortBy; direction: SortDirection; label: string }[] {
		const watchDate = this.selectedMode === 'games'
			? t(this.settings, 'sort.watchDate.games')
			: this.selectedMode === 'books'
				? t(this.settings, 'sort.watchDate.books')
				: t(this.settings, 'sort.watchDate.media');
		const releaseDate = this.selectedMode === 'games'
			? t(this.settings, 'sort.releaseDate.games')
			: this.selectedMode === 'books'
				? t(this.settings, 'sort.releaseDate.books')
				: t(this.settings, 'sort.releaseDate.media');
		const title = this.selectedMode === 'books' ? t(this.settings, 'sort.title.books') : t(this.settings, 'sort.title.media');

		return [
			{ value: SortBy.WATCH_DATE, direction: 'desc', label: `${watchDate}（${t(this.settings, 'sort.newToOld')}）` },
			{ value: SortBy.WATCH_DATE, direction: 'asc', label: `${watchDate}（${t(this.settings, 'sort.oldToNew')}）` },
			{ value: SortBy.ADDED_DATE, direction: 'desc', label: `${t(this.settings, 'sort.addedDate')}（${t(this.settings, 'sort.newToOld')}）` },
			{ value: SortBy.ADDED_DATE, direction: 'asc', label: `${t(this.settings, 'sort.addedDate')}（${t(this.settings, 'sort.oldToNew')}）` },
			{ value: SortBy.RELEASE_DATE, direction: 'desc', label: `${releaseDate}（${t(this.settings, 'sort.newToOld')}）` },
			{ value: SortBy.RELEASE_DATE, direction: 'asc', label: `${releaseDate}（${t(this.settings, 'sort.oldToNew')}）` },
			{ value: SortBy.RATING, direction: 'desc', label: `${t(this.settings, 'sort.rating')}（${t(this.settings, 'sort.highToLow')}）` },
			{ value: SortBy.RATING, direction: 'asc', label: `${t(this.settings, 'sort.rating')}（${t(this.settings, 'sort.lowToHigh')}）` },
			{ value: SortBy.TITLE, direction: 'asc', label: `${title}（A-Z）` },
			{ value: SortBy.TITLE, direction: 'desc', label: `${title}（Z-A）` }
		];
	}

	private currentSortLabel(): string {
		const current = this.sortOptions().find((option) =>
			option.value === this.selectedSort && option.direction === this.selectedSortDirection
		);
		return current?.label || '排序方式';
	}

	private statsText(records: ParsedRecord[]): string {
		if (this.selectedMode === 'media') {
			const movies = records.filter((record) => record.type === 'movie').length;
			const tv = records.filter((record) => record.type === 'tv').length;
			const anime = records.filter((record) => record.type === 'anime').length;
			return t(this.settings, 'stats.media', { total: records.length, movies, tv, anime });
		}
		if (this.selectedMode === 'games') return t(this.settings, 'stats.games', { total: records.length });
		return t(this.settings, 'stats.books', { total: records.length });
	}

	private yearFilterLabel(): string {
		if (this.selectedMode === 'media') return t(this.settings, 'filters.allReleaseYears');
		if (this.selectedMode === 'games') return t(this.settings, 'filters.allPlayYears');
		return t(this.settings, 'filters.allReadYears');
	}

	private categoryFilterLabel(): string {
		if (this.selectedMode === 'media') return t(this.settings, 'filters.allCategories');
		if (this.selectedMode === 'games') return t(this.settings, 'filters.allPlatforms');
		return t(this.settings, 'filters.allTypes');
	}

	private emptyText(): string {
		if (this.searchQuery) return t(this.settings, 'search.noResults');
		if (this.selectedMode === 'media') return t(this.settings, 'empty.media');
		if (this.selectedMode === 'games') return t(this.settings, 'empty.games');
		return t(this.settings, 'empty.books');
	}

	private years(): { value: string; label: string; count: number }[] {
		return this.countBy((record) => this.yearLabel(record))
			.sort((a, b) => b.value.localeCompare(a.value));
	}

	private yearLabel(record: ParsedRecord): string {
		return record.year || t(this.settings, 'meta.unknown');
	}

	private categories(): { value: string; label: string; count: number }[] {
		return this.countBy((record) => record.category || this.defaultCategory(record))
			.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
	}

	private statuses(): { value: string; label: string; count: number }[] {
		return this.countBy((record) => this.getStatusGroup(record.watch_status));
	}

	private countBy(selector: (record: ParsedRecord) => string): { value: string; label: string; count: number }[] {
		const counts = new Map<string, number>();
		for (const record of this.allRecords) {
			const value = selector(record);
			counts.set(value, (counts.get(value) || 0) + 1);
		}
		return [...counts.entries()].map(([value, count]) => ({ value, label: value, count }));
	}

	private async loadAllRecords(): Promise<ParsedRecord[]> {
		if (this.selectedMode === 'games') return this.loadJsonRecords(this.settings.gameLogPath, 'game');
		if (this.selectedMode === 'books') return this.loadJsonRecords(this.settings.bookLogPath, 'book');
		return this.loadMovieLogRecords();
	}

	private async loadJsonRecords(filePath: string, fallbackType: 'game' | 'book'): Promise<ParsedRecord[]> {
		const normalizedPath = filePath.replace(/^\/|\/$/g, '');
		const file = this.app.vault.getAbstractFileByPath(normalizedPath);
		if (!(file instanceof TFile)) return [];
		const cached = this.jsonCache.get(file.path);
		if (cached && cached.mtime === file.stat.mtime) return cached.records;
		try {
			const mtime = file.stat.mtime;
			const content = await this.app.vault.read(file);
			const rawRecords = JSON.parse(content) as Record<string, unknown>[];
			const records = rawRecords.map((raw) => {
				const record = this.normalizeJsonRecord(raw, fallbackType);
				if (!record.added_date) record.added_date = this.sourceAddedDate(record.source_note);
				return record;
			});
			this.jsonCache.set(file.path, { mtime, records });
			return records;
		} catch (error) {
			console.error(`[MediaLog] ${t(this.settings, 'error.readJson')}: ${normalizedPath}`, error);
			return [];
		}
	}

	private normalizeJsonRecord(raw: Record<string, unknown>, fallbackType: 'game' | 'book'): ParsedRecord {
		const type = (safeString(raw.type) || fallbackType) as RecordType;
		const watchDate = stringOrNull(raw.watch_date);
		const releaseDate = safeString(raw.release_date);
		const publishedDate = safeString(raw.published_date);
		const addedDate = stringOrNull(
			raw.added_date
				|| raw.added_at
				|| raw.created_at
				|| raw.createdAt
				|| raw.created
				|| raw.record_date
				|| raw.recordDate
		);
		return {
			type,
			title: safeString(raw.title),
			poster: safeString(raw.poster),
			genres: Array.isArray(raw.genres) ? raw.genres.map(String).filter(Boolean) : [],
			tmdb_rating: numberOrZero(raw.tmdb_rating),
			release_date: type === 'book' ? (publishedDate || releaseDate) : releaseDate,
			added_date: addedDate,
			tmdb_link: safeString(raw.tmdb_link) || safeString(raw.steam_store_url) || safeString(raw.book_google_info_link),
			duration: numberOrZero(raw.duration),
			watch_date: watchDate,
			watch_status: safeString(raw.watch_status) || (type === 'book' ? '待读' : '待玩'),
			personal_rating: nullableNumber(raw.personal_rating),
			year: type === 'book'
				? (safeString(raw.year) || yearFromDate(watchDate))
				: (safeString(raw.year) || yearFromDate(watchDate || releaseDate || publishedDate)),
			overview: safeString(raw.overview) || safeString(raw.description),
			watch_platform: stringOrNull(raw.watch_platform || raw.platform),
			review: stringOrNull(raw.review),
			category: safeString(raw.category) || (type === 'game' ? safeString(raw.platform) || t(this.settings, 'category.game') : t(this.settings, 'category.book')),
			source_note: safeString(raw.source_note),
			en_name: safeString(raw.en_name),
			playtime_hours: nullableNumber(raw.playtime_hours) || 0,
			total_pages: numberOrZero(raw.total_pages),
			current_page: numberOrZero(raw.current_page),
			published_date: publishedDate,
			source_path: safeString(raw.source_path) || safeString(raw.source_note)
		};
	}

	private sourceAddedDate(sourceNote?: string): string | null {
		if (!sourceNote) return null;
		const source = this.app.vault.getAbstractFileByPath(cleanPath(sourceNote));
		return source instanceof TFile ? new Date(source.stat.ctime).toISOString() : null;
	}

	private async loadMovieLogRecords(): Promise<ParsedRecord[]> {
		const saveFolder = normalizePath(this.settings.defaultSaveFolder);
		const files = this.app.vault.getFiles().filter((file) =>
			file.path.endsWith('.md')
			&& file.path.startsWith(saveFolder + '/')
			&& /^\d{4}$/.test(file.basename)
		);

		const livePaths = new Set(files.map((file) => file.path));
		for (const path of [...this.fileCache.keys()]) {
			if (!livePaths.has(path)) this.fileCache.delete(path);
		}

		const results: ParsedRecord[][] = await Promise.all(files.map(async (file) => {
			try {
				const cached = this.fileCache.get(file.path);
				if (cached && cached.mtime === file.stat.mtime) return cached.records;
				const mtime = file.stat.mtime;
				const content = await this.app.vault.read(file);
				const records = this.parseYearFileContent(content, file.basename, file.path);
				this.fileCache.set(file.path, { mtime, records });
				return records;
			} catch (error) {
			console.error(`[MediaLog] ${t(this.settings, 'error.readYearFile')}: ${file.path}`, error);
				return [];
			}
		}));

		return results.flat();
	}

	private parseYearFileContent(content: string, fallbackYear: string, sourcePath: string): ParsedRecord[] {
		const records: ParsedRecord[] = [];
		for (const source of splitYearFile(toUnixLineEnds(content)).records) {
			const rawTitle = source.heading;
			const title = rawTitle.replace(/^[🎬📺]\s*/u, '');
			const block = normalizeSectionHeaders(withoutOwnSections(source.text.substring(source.text.indexOf('\n') + 1)));
			const infoSectionMatch = block.match(/### (电影信息|本季信息|Movie Info|Season Info)\n+([\s\S]*?)(?=\n### |$)/);
			if (!infoSectionMatch) continue;

			const infoTitle = infoSectionMatch[1] || '';
			const infoContent = infoSectionMatch[2] || '';
			const type: RecordType = infoTitle === '电影信息' || infoTitle === 'Movie Info' ? 'movie' : 'tv';
			const posterMatch = infoContent.match(/!\[(?:宣传海报|Poster)\|\d+\]\((.*)\)/);
			const poster = posterMatch ? posterMatch[1] || '' : '';
			const fields = readBoldFields(infoContent);
			const tmdbId = parseInt(fieldValue(fields, 'TMDB ID') || '0', 10);
			if (!title || tmdbId === 0) continue;

			const tmdbLink = fieldValue(fields, 'TMDB链接', 'TMDB Link');
			const genresStr = fieldValue(fields, '类型', 'Genres');
			const tmdbRatingStr = type === 'movie'
				? fieldValue(fields, '评分', 'Rating')
				: fieldValue(fields, '剧评分', 'Show Rating');
			const tmdbRating = tmdbRatingStr ? parseFloat(tmdbRatingStr.replace(/[★☆\s]/g, '').split('/')[0] || '0') : 0;
			const releaseDate = type === 'movie'
				? fieldValue(fields, '上映日期', 'Release Date')
				: fieldValue(fields, '播出年份', 'Air Year');
			const duration = type === 'movie' ? parseInt(fieldValue(fields, '片长', 'Runtime') || '0', 10) : 0;
			const overview = fieldValue(fields, '剧情简介', '本季简介', 'Overview', 'Season Overview');
			const watchSectionMatch = block.match(/### (?:我的观看记录|My Watch Record)\n+([\s\S]*?)(?=\n### |$)/);
			const watchFields = readBoldFields(watchSectionMatch ? watchSectionMatch[1] || '' : '');
			const category = type === 'movie'
				? t(this.settings, 'category.movie')
				: detectTvCategory(block, fieldValue(fields, '类别', 'Category'), this.settings);

			const record: ParsedRecord = {
				type: [t(this.settings, 'category.anime'), '动漫', 'Anime'].includes(category) ? 'anime' : type,
				title: title.replace(/\s*\([^()]*\)\s*$/, '').replace(/\s*-\s*(?:第\d+季|Season \d+)\s*$/, '').trim(),
				poster,
				genres: genresStr ? genresStr.split(/[、,]/).map((genre) => genre.trim()).filter(Boolean) : [],
				tmdb_rating: tmdbRating,
				release_date: releaseDate,
				added_date: fieldValue(watchFields, '记录日期', 'Record Date') || null,
				tmdb_link: tmdbLink,
				duration,
				watch_date: fieldValue(watchFields, '完成日期', 'Completed Date') || null,
				watch_status: fieldValue(watchFields, '观看状态', 'Status') || 'planned',
				personal_rating: fieldValue(watchFields, '我的评分', 'My Rating') ? parseFloat(fieldValue(watchFields, '我的评分', 'My Rating')) : null,
				rating_text: fieldValue(watchFields, '我的评分', 'My Rating'),
				year: yearFromDate(releaseDate) || fallbackYear,
				overview: overview.trim(),
				watch_platform: fieldValue(watchFields, '观看平台', 'Platform') || null,
				review: readReview(source.text),
				category,
				source_path: sourcePath,
				source_heading: rawTitle,
				source_text: source.text
			};

			if (type === 'tv') {
				const seasonName = fieldValue(fields, '季名', 'Season Name');
				const seasonNumMatch = seasonName.match(/(\d+)/);
				record.season_number = seasonNumMatch ? parseInt(seasonNumMatch[1] || '0', 10) : 0;
				record.season_name = seasonName;
				record.episode_count = parseInt(fieldValue(fields, '集数', 'Episodes') || '0', 10);
			}

			records.push(record);
		}

		return records;
	}

	private getStatusGroup(status: string): string {
		const value = (status || '').trim();
		if (this.selectedMode === 'games') {
			if (['已玩', 'Played', 'completed', '已完成', '已观看'].includes(value)) return t(this.settings, 'status.played');
			if (['正在玩', 'Playing Now', 'playing', 'watching', '正在观看'].includes(value)) return t(this.settings, 'status.playing');
			if (['待玩', 'To Play', 'planned', '计划', '待观看', '计划观看'].includes(value)) return t(this.settings, 'status.toPlay');
			return value || t(this.settings, 'status.unfilled');
		}
		if (this.selectedMode === 'books') {
			if (['已读', 'Read', 'completed', '已完成', '已观看'].includes(value)) return t(this.settings, 'status.read');
			if (['阅读中', 'Reading', 'watching', '正在观看'].includes(value)) return t(this.settings, 'status.reading');
			if (['待读', 'To Read', 'planned', '计划', '待观看', '计划观看'].includes(value)) return t(this.settings, 'status.toRead');
			return value || t(this.settings, 'status.unfilled');
		}
		if (['已看完', '已完成', '看完', 'completed', '已观看', 'Watched'].includes(value)) return t(this.settings, 'status.watched');
		if (['正在观看', 'watching', 'Watching'].includes(value)) return t(this.settings, 'status.watching');
		if (['计划观看', '待观看', 'planned', 'To Watch'].includes(value)) return t(this.settings, 'status.toWatch');
		return value || t(this.settings, 'status.unfilled');
	}

	private sortRecords(records: ParsedRecord[]): void {
		const direction = this.selectedSortDirection === 'asc' ? 1 : -1;
		switch (this.selectedSort) {
			case SortBy.TITLE:
				records.sort((a, b) => direction * a.title.localeCompare(b.title, 'zh-CN'));
				break;
			case SortBy.RATING:
			records.sort((a, b) => direction * ((a.personal_rating || a.tmdb_rating) - (b.personal_rating || b.tmdb_rating)));
				break;
			case SortBy.ADDED_DATE:
				records.sort((a, b) => {
					if (a.added_date && !b.added_date) return -1;
					if (!a.added_date && b.added_date) return 1;
					return direction * (a.added_date || '').localeCompare(b.added_date || '');
				});
				break;
			case SortBy.RELEASE_DATE:
				records.sort((a, b) => direction * a.release_date.localeCompare(b.release_date));
				break;
			case SortBy.WATCH_DATE:
			default:
				records.sort((a, b) => direction * (a.watch_date || '').localeCompare(b.watch_date || ''));
				break;
		}
	}

	private renderPosterCard(container: HTMLElement, record: ParsedRecord, colorTheme: string): void {
		const card = container.createDiv({ cls: `movielog-poster-card ${colorTheme} is-${record.type}` });
		if (record.type === 'movie' || record.type === 'tv' || record.type === 'anime') {
			card.addEventListener('click', () => this.openEditMediaRecord(record));
		}

		if (record.poster) {
			const posterUrl = record.poster.startsWith('http') ? record.poster : this.resolveLocalPosterUrl(record.poster);
			if (posterUrl) {
				const imgContainer = card.createDiv({ cls: 'movielog-poster-card-img' });
				const img = imgContainer.createEl('img');
				img.src = posterUrl;
				img.loading = 'lazy';
				img.alt = record.title;
				img.onerror = () => {
					console.warn(`[MediaLog] ${t(this.settings, 'error.posterLoad')}: ${record.title}`);
					img.remove();
					imgContainer.createDiv({ cls: 'movielog-poster-card-fallback', text: t(this.settings, 'meta.cover') });
				};
			} else {
				card.createDiv({ cls: 'movielog-poster-card-img', text: t(this.settings, 'meta.cover') });
			}
		} else {
			card.createDiv({ cls: 'movielog-poster-card-img', text: t(this.settings, 'meta.cover') });
		}

		const info = card.createDiv({ cls: 'movielog-poster-card-info' });
		const titleRow = info.createDiv({ cls: 'movielog-poster-card-title-row' });
		titleRow.createDiv({ cls: 'movielog-poster-card-title', text: record.title });
		if (record.tmdb_link) {
			const sourceBtn = titleRow.createEl('a', { cls: 'movielog-poster-card-tmdb-btn' });
			sourceBtn.createSpan({ text: this.sourceLabel(record) });
			sourceBtn.href = record.tmdb_link;
			sourceBtn.target = '_blank';
			sourceBtn.addEventListener('click', (event) => event.stopPropagation());
		}

		if (record.genres.length > 0) {
			const tags = info.createDiv({ cls: 'movielog-poster-card-tags' });
			for (const genre of record.genres.slice(0, 3)) {
				tags.createSpan({ cls: 'movielog-poster-card-tag', text: genre });
			}
		}

		const metaGrid = info.createDiv({ cls: 'movielog-poster-card-meta-grid' });
		const typeItem = metaGrid.createDiv({ cls: 'movielog-meta-item' });
		typeItem.createSpan({ cls: 'movielog-meta-icon', text: this.typeIcon(record) });
		typeItem.createSpan({ cls: 'movielog-meta-value', text: record.category || this.defaultCategory(record) });

		const dateItem = metaGrid.createDiv({ cls: 'movielog-meta-item' });
		dateItem.createSpan({ cls: 'movielog-meta-icon', text: '📅' });
		dateItem.createSpan({ cls: 'movielog-meta-value', text: record.release_date || t(this.settings, 'meta.unknown') });

		const durationItem = metaGrid.createDiv({ cls: 'movielog-meta-item' });
		durationItem.createSpan({ cls: 'movielog-meta-icon', text: '⏱' });
		durationItem.createSpan({ cls: 'movielog-meta-value', text: this.durationText(record) });

		const ratingItem = metaGrid.createDiv({ cls: 'movielog-meta-item' });
		ratingItem.createSpan({ cls: 'movielog-meta-icon', text: '🌐' });
		ratingItem.createSpan({ cls: 'movielog-meta-value', text: record.tmdb_rating > 0 ? `${record.tmdb_rating.toFixed(1)}/10` : '–' });

		const overview = record.overview || t(this.settings, 'meta.noOverview');
		info.createDiv({
			cls: 'movielog-poster-card-overview',
			text: overview.length > 110 ? overview.substring(0, 110) + '...' : overview
		});

		const right = card.createDiv({ cls: 'movielog-poster-card-right' });
		const yearDate = right.createDiv();
		if (record.type === 'game') {
			yearDate.createDiv({ cls: 'movielog-poster-card-year', text: this.durationText(record) });
			yearDate.createDiv({ cls: 'movielog-poster-card-date', text: t(this.settings, 'meta.gameTime') });
		} else if (record.watch_date) {
			// Read as a day of this place: `new Date('2025-05-05')` is midnight in London, west of it still the day before.
			const [, year, month, day] = record.watch_date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/) || [];
			yearDate.createDiv({ cls: 'movielog-poster-card-year', text: year || record.watch_date });
			if (year) {
				const weekday = new Date(Number(year), Number(month) - 1, Number(day))
					.toLocaleDateString(resolveUiLanguage(this.settings.uiLanguage), { weekday: 'short' });
				yearDate.createDiv({ cls: 'movielog-poster-card-date', text: `${weekday}.${Number(month)}.${Number(day)}` });
			}
		} else {
			yearDate.createDiv({ cls: 'movielog-poster-card-year', text: t(this.settings, 'meta.notRecorded') });
		}

		const rating = right.createDiv({ cls: 'movielog-poster-card-rating' });
		const score = record.personal_rating || record.tmdb_rating;
		rating.createDiv({ cls: 'movielog-poster-stars', text: this.renderStars(score) });
		const scoreEl = rating.createDiv({ cls: 'movielog-poster-score' });
		scoreEl.createSpan({ cls: 'movielog-score-main', text: score > 0 ? score.toFixed(1) : '–' });
		if (score > 0) scoreEl.createSpan({ cls: 'movielog-score-unit', text: '/10' });
	}

	private openEditMediaRecord(record: ParsedRecord): void {
		if (!record.source_path || !record.source_heading) return;
		const before: EditableMediaFields = {
			status: this.statusToModalValue(record.watch_status),
			watchDate: record.watch_date || '',
			rating: record.rating_text || '',
			platform: record.watch_platform || '',
			review: record.review || ''
		};
		this.askAndSave(before, 'modal.editRecord.title', 'error.updateRecord', (fields) => this.updateMediaRecord(record, before, fields));
	}

	private async updateMediaRecord(record: ParsedRecord, before: EditableMediaFields, after: EditableMediaFields): Promise<void> {
		const path = record.source_path || '';
		const file = this.app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) throw new Error(`File not found: ${path}`);
		const source = { heading: record.source_heading || '', text: record.source_text || '' };
		await this.app.vault.process(file, (content) => editText(content, (text) => editYearFile(text, source, before, after)));
		await this.showSaved(file, t(this.settings, 'notice.updated'));
	}

	private statusToModalValue(status: string): string {
		const value = status.trim();
		if (['已看完', '已完成', '看完', 'completed', '已观看', 'Watched'].includes(value)) return 'completed';
		if (['正在观看', 'watching', 'Watching'].includes(value)) return 'watching';
		if (['已弃剧', 'dropped', 'Dropped'].includes(value)) return 'dropped';
		return 'planned';
	}

	private typeIcon(record: ParsedRecord): string {
		if (record.type === 'movie') return '🎬';
		if (record.type === 'book') return '📚';
		if (record.type === 'game') return '🎮';
		return '📺';
	}

	private defaultCategory(record: ParsedRecord): string {
		if (record.type === 'movie') return t(this.settings, 'category.movie');
		if (record.type === 'book') return t(this.settings, 'category.book');
		if (record.type === 'game') return t(this.settings, 'category.game');
		if (record.type === 'anime') return t(this.settings, 'category.anime');
		return t(this.settings, 'category.tv');
	}

	private sourceLabel(record: ParsedRecord): string {
		if (record.type === 'game') return 'Steam';
		if (record.type === 'book') return 'BOOK';
		return 'TMDB';
	}

	private durationText(record: ParsedRecord): string {
		if (record.type === 'movie') return t(this.settings, 'meta.minutes', { count: record.duration });
		if (record.type === 'book') return t(this.settings, 'meta.pages', { count: record.total_pages || record.duration || 0 });
		if (record.type === 'game') {
			const hours = Number(record.playtime_hours || 0);
			return hours > 0 ? `${hours.toFixed(hours >= 10 ? 0 : 1)}h` : t(this.settings, 'meta.notRecorded');
		}
		return t(this.settings, 'meta.episodes', { count: record.episode_count || 0 });
	}

	private renderStars(score: number): string {
		const rating = Math.min(10, Math.max(0, score));
		const fullStars = Math.floor(rating / 2);
		const halfStar = (rating / 2) - fullStars >= 0.5;
		const emptyStars = 5 - fullStars - (halfStar ? 1 : 0);
		return '★'.repeat(fullStars) + (halfStar ? '☆' : '') + '☆'.repeat(emptyStars);
	}

	private resolveLocalPosterUrl(posterPath: string): string {
		const file = this.app.vault.getAbstractFileByPath(posterPath);
		if (file instanceof TFile) return this.app.vault.getResourcePath(file);
		console.warn(`[MediaLog] ${t(this.settings, 'error.localCoverMissing')}: ${posterPath}`);
		return '';
	}

	private setupResizeObserver(container: HTMLElement): void {
		this.cleanupResizeObserver();
		this.resizeObserver = new ResizeObserver((entries) => {
			for (const entry of entries) {
				const width = entry.contentRect.width;
				container.classList.toggle('movielog-vertical-layout', width < MediaLogView.BREAKPOINT);
				const shouldCompactCounts = width < MediaLogView.COMPACT_FILTER_COUNT_BREAKPOINT;
				if (shouldCompactCounts !== this.compactFilterCounts) {
					this.compactFilterCounts = shouldCompactCounts;
					this.refreshCards();
				}
			}
		});
		this.resizeObserver.observe(container);
	}

	private cleanupResizeObserver(): void {
		if (this.resizeObserver) {
			this.resizeObserver.disconnect();
			this.resizeObserver = null;
		}
	}
}

class ExistingRecordSearchModal extends Modal {
	private settings: PluginSettings;
	private records: ParsedRecord[];
	private query: string;
	private onSearch: (query: string) => void;
	private resultContainer?: HTMLElement;

	constructor(
		app: App,
		settings: PluginSettings,
		records: ParsedRecord[],
		initialQuery: string,
		onSearch: (query: string) => void
	) {
		super(app);
		this.settings = settings;
		this.records = records;
		this.query = initialQuery;
		this.onSearch = onSearch;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: t(this.settings, 'modal.searchRecords.title') });

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.searchRecords.name'))
			.setDesc(t(this.settings, 'modal.searchRecords.desc'))
			.addText((text) => {
				text
					.setPlaceholder(t(this.settings, 'modal.searchRecords.placeholder'))
					.setValue(this.query)
					.onChange((value) => {
						this.query = value.trim();
						this.onSearch(this.query);
						this.renderResults();
					});
				window.setTimeout(() => text.inputEl.focus(), 0);
			});

		this.resultContainer = contentEl.createDiv({ cls: 'movielog-search-results' });
		this.renderResults();
	}

	private renderResults(): void {
		if (!this.resultContainer) return;
		this.resultContainer.empty();
		const matches = this.records.filter((record) => matchesRecordQuery(record, this.query));
		this.resultContainer.createEl('p', {
			cls: 'movielog-search-status',
			text: t(this.settings, 'search.results', { count: matches.length })
		});

		if (matches.length === 0) {
			this.resultContainer.createEl('p', {
				cls: 'movielog-search-status',
				text: t(this.settings, 'search.noResults')
			});
			return;
		}

		for (const record of matches) {
			const item = this.resultContainer.createDiv({ cls: 'movielog-search-item' });
			const info = item.createDiv({ cls: 'movielog-search-info' });
			info.createEl('strong', { text: `${recordTypeIcon(record)} ${record.title}` });
			const metadata = [record.category, record.watch_date || record.release_date]
				.filter(Boolean)
				.join(' · ');
			if (metadata) info.createEl('span', { text: metadata });
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class CatalogRecordModal extends Modal {
	private settings: PluginSettings;
	private kind: CatalogRecordKind;
	private fields: CatalogRecordInput;
	private onSubmit: (input: CatalogRecordInput) => void;

	constructor(
		app: App,
		settings: PluginSettings,
		kind: CatalogRecordKind,
		onSubmit: (input: CatalogRecordInput) => void,
		initial?: CatalogRecordInput
	) {
		super(app);
		this.settings = settings;
		this.kind = kind;
		this.fields = {
			title: '',
			date: localToday(),
			rating: '',
			category: '',
			status: 'planned',
			link: '',
			poster: '',
			overview: '',
			...initial
		};
		this.onSubmit = onSubmit;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', {
			text: t(this.settings, this.kind === 'game' ? 'modal.addGame.title' : 'modal.addBook.title')
		});

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.recordTitle.name'))
			.setDesc(t(this.settings, 'modal.recordTitle.desc'))
			.addText((text) => text
				.setValue(this.fields.title)
				.onChange((value) => this.fields.title = value));

		new Setting(contentEl)
			.setName(t(this.settings, this.kind === 'game' ? 'modal.playDate.name' : 'modal.readDate.name'))
			.setDesc(t(this.settings, this.kind === 'game' ? 'modal.playDate.desc' : 'modal.readDate.desc'))
			.addText((text) => {
				text
					.setValue(this.fields.date)
					.onChange((value) => this.fields.date = value.trim());
				text.inputEl.type = 'date';
			});

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.rating.name'))
			.setDesc(t(this.settings, 'modal.rating.desc'))
			.addText((text) => text
				.setPlaceholder('0-10')
				.setValue(this.fields.rating)
				.onChange((value) => this.fields.rating = value.trim()));

		new Setting(contentEl)
			.setName(t(this.settings, this.kind === 'game' ? 'modal.platform.name' : 'modal.type.name'))
			.setDesc(t(this.settings, this.kind === 'game' ? 'modal.platform.desc' : 'modal.type.desc'))
			.addText((text) => text
				.setValue(this.fields.category)
				.onChange((value) => this.fields.category = value));

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.status.name'))
			.setDesc(t(this.settings, 'modal.status.desc'))
			.addDropdown((dropdown) => {
				const options = this.kind === 'game'
					? [
						{ value: 'planned', label: t(this.settings, 'status.toPlay') },
						{ value: 'watching', label: t(this.settings, 'status.playing') },
						{ value: 'completed', label: t(this.settings, 'status.played') },
						{ value: 'dropped', label: t(this.settings, 'status.dropped') }
					]
					: [
						{ value: 'planned', label: t(this.settings, 'status.toRead') },
						{ value: 'watching', label: t(this.settings, 'status.reading') },
						{ value: 'completed', label: t(this.settings, 'status.read') },
						{ value: 'dropped', label: t(this.settings, 'status.dropped') }
					];
				for (const option of options) dropdown.addOption(option.value, option.label);
				dropdown.setValue(this.fields.status).onChange((value) => this.fields.status = value);
			});

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.sourceUrl.name'))
			.setDesc(t(this.settings, 'modal.sourceUrl.desc'))
			.addText((text) => text
				.setValue(this.fields.link)
				.onChange((value) => this.fields.link = value.trim()));

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.poster.name'))
			.setDesc(t(this.settings, 'modal.poster.desc'))
			.addText((text) => text
				.setValue(this.fields.poster)
				.onChange((value) => this.fields.poster = value.trim()));

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.review.name'))
			.setDesc(t(this.settings, 'modal.review.desc'))
			.addTextArea((text) => {
				text
					.setValue(this.fields.overview)
					.onChange((value) => this.fields.overview = value.trim());
				text.inputEl.rows = 5;
			});

		new Setting(contentEl)
			.addButton((button) => button
				.setButtonText(t(this.settings, 'modal.submit'))
				.setCta()
				.onClick(() => {
					if (!this.fields.title.trim()) {
						new Notice(t(this.settings, 'error.titleRequired'));
						return;
					}
					this.close();
					this.onSubmit({ ...this.fields, title: this.fields.title.trim() });
				}));
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class MediaLogRecordInputModal extends Modal {
	private fields: EditableMediaFields;
	private settings: PluginSettings;
	private onSubmit: (fields: EditableMediaFields & UserRecordInput) => void;
	private titleKey: 'modal.addRecord.title' | 'modal.editRecord.title';

	constructor(
		app: App,
		settings: PluginSettings,
		initial: EditableMediaFields,
		onSubmit: (fields: EditableMediaFields & UserRecordInput) => void,
		titleKey: 'modal.addRecord.title' | 'modal.editRecord.title' = 'modal.editRecord.title'
	) {
		super(app);
		this.settings = settings;
		this.fields = { ...initial };
		this.onSubmit = onSubmit;
		this.titleKey = titleKey;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: t(this.settings, this.titleKey) });

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.status.name'))
			.setDesc(t(this.settings, 'modal.status.desc'))
			.addDropdown((dropdown) => dropdown
				.addOption('planned', t(this.settings, 'modal.status.planned'))
				.addOption('watching', t(this.settings, 'modal.status.watching'))
				.addOption('completed', t(this.settings, 'modal.status.completed'))
				.addOption('dropped', t(this.settings, 'modal.status.dropped'))
				.setValue(this.fields.status || 'planned')
				.onChange((value) => this.fields.status = value));

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.watchDate.name'))
			.setDesc(t(this.settings, 'modal.watchDate.desc'))
			.addText((text) => text
				.setValue(this.fields.watchDate)
				.onChange((value) => this.fields.watchDate = value.trim()));

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.rating.name'))
			.setDesc(t(this.settings, 'modal.rating.desc'))
			.addText((text) => text
				.setPlaceholder('0-10')
				.setValue(this.fields.rating)
				.onChange((value) => this.fields.rating = value.trim()));

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.platform.name'))
			.setDesc(t(this.settings, 'modal.platform.desc'))
			.addText((text) => text
				.setValue(this.fields.platform)
				.onChange((value) => this.fields.platform = value.trim()));

		new Setting(contentEl)
			.setName(t(this.settings, 'modal.review.name'))
			.setDesc(t(this.settings, 'modal.review.desc'))
			.addTextArea((text) => {
				text
					.setValue(this.fields.review)
					.onChange((value) => this.fields.review = value.trim());
				text.inputEl.rows = 6;
			});

		new Setting(contentEl)
			.addButton((button) => button
				.setButtonText(t(this.settings, 'modal.save'))
				.setCta()
				.onClick(() => {
					this.close();
					this.onSubmit(this.fields);
				}));
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

function matchesRecordQuery(record: ParsedRecord, query: string): boolean {
	const normalizedQuery = query.trim().toLocaleLowerCase();
	if (!normalizedQuery) return true;
	const searchableText = [
		record.title,
		record.category,
		record.genres.join(' '),
		record.overview,
		record.review || '',
		record.watch_platform || '',
		record.watch_date || '',
		record.release_date,
		record.added_date || '',
		record.source_note || ''
	].join(' ').toLocaleLowerCase();
	return searchableText.includes(normalizedQuery);
}

function recordTypeIcon(record: ParsedRecord): string {
	if (record.type === 'movie') return '🎬';
	if (record.type === 'book') return '📚';
	if (record.type === 'game') return '🎮';
	return '📺';
}

function normalizeSectionHeaders(block: string): string {
	return block.replace(
		/^(?:> )?\*\*(电影信息|本季信息|我的观看记录|观后感|本季观感|Movie Info|Season Info|My Watch Record|Review|Season Notes)\*\*$/gm,
		'### $1'
	);
}

function newRecordFields(): EditableMediaFields {
	return { status: 'completed', watchDate: localToday(), rating: '', platform: '', review: '' };
}

function applyReviewToGeneratedContent(content: string, review: string): string {
	if (!review) return content;
	return writeReview(content, review);
}

function readBoldFields(content: string): Record<string, string> {
	const fields: Record<string, string> = {};
	const fieldRegex = /- \*\*(.+?)\*\*:[^\S\r\n]*(.*)$/gm;
	let match;
	while ((match = fieldRegex.exec(content)) !== null) {
		fields[match[1] || ''] = match[2] || '';
	}
	return fields;
}

function fieldValue(fields: Record<string, string>, ...keys: string[]): string {
	for (const key of keys) {
		const value = fields[key];
		if (value !== undefined) return value;
	}
	return '';
}

function detectTvCategory(block: string, explicitCategory: string, settings: PluginSettings): string {
	if (['动漫', 'Anime'].includes(explicitCategory)) return t(settings, 'category.anime');
	if (['电视剧', 'TV Shows', 'TV Show'].includes(explicitCategory)) return t(settings, 'category.tv');
	if (block.includes('Movie Tracker/Anime/')) return t(settings, 'category.anime');
	if (block.includes('动漫')) return t(settings, 'category.anime');
	return t(settings, 'category.tv');
}

function yearFromDate(value: string | null): string {
	return String(value || '').match(/\d{4}/)?.[0] || '';
}

function nullableNumber(value: unknown): number | null {
	if (value === null || value === undefined || value === '') return null;
	const number = Number(value);
	return Number.isFinite(number) ? number : null;
}

function numberOrZero(value: unknown): number {
	return nullableNumber(value) || 0;
}

function stringOrNull(value: unknown): string | null {
	const text = safeString(value);
	return text ? text : null;
}

function safeString(value: unknown): string {
	if (typeof value === 'string') return value.trim();
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	return '';
}

function cleanPath(path: string): string {
	return path.replace(/\\/g, '/').replace(/^\/|\/$/g, '').replace(/\/+/g, '/');
}

async function ensureFolder(app: App, folderPath: string): Promise<void> {
	const parts = cleanPath(folderPath).split('/').filter(Boolean);
	let current = '';
	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

async function ensureFile(app: App, filePath: string, content: string): Promise<void> {
	const normalized = cleanPath(filePath);
	const folder = normalized.split('/').slice(0, -1).join('/');
	if (folder) await ensureFolder(app, folder);
	if (!app.vault.getAbstractFileByPath(normalized)) {
		await app.vault.create(normalized, content);
	}
}

async function ensureJsonArrayFile(app: App, filePath: string): Promise<void> {
	await ensureFile(app, filePath, '[]\n');
}

interface ObsidianSettingsApi {
	open(): void;
	openTabById(id: string): void;
}

function openPluginSettings(app: App): void {
	const setting = (app as App & { setting?: ObsidianSettingsApi }).setting;
	if (!setting) return;
	setting.open();
	setting.openTabById('medialog');
}
