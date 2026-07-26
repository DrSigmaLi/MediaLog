/* eslint-disable obsidianmd/ui/sentence-case */
import { App, ItemView, Menu, Modal, Notice, setIcon, Setting, TFile, WorkspaceLeaf } from 'obsidian';
import { PluginSettings, SortBy, normalizeCardWallIcon } from './types';
import { resolveUiLanguage, t } from './i18n';
import { SearchModal } from './search-modal';
import { getMovieDetails } from './tmdb-api';
import { createRecordFile, generateMovieRecord, generateMovieFileName, UserRecordInput } from './record-generator';
import { reportError } from './utils';

export const VIEW_TYPE_MEDIALOG = 'medialog-wall';

type MediaMode = 'media' | 'games' | 'books';
type RecordType = 'movie' | 'tv' | 'anime' | 'game' | 'book';
type SortDirection = 'asc' | 'desc';

interface ParsedRecord {
	type: RecordType;
	title: string;
	poster: string;
	genres: string[];
	tmdb_rating: number;
	release_date: string;
	tmdb_link: string;
	duration: number;
	season_number?: number;
	season_name?: string;
	episode_count?: number;
	watch_date: string | null;
	watch_status: string;
	personal_rating: number | null;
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
	source_index?: number;
}

interface EditableMediaFields {
	watchDate: string;
	rating: string;
	platform: string;
	status: string;
	review: string;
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
	private static readonly REFRESH_DEBOUNCE_MS = 300;
	private static readonly BREAKPOINT = 580;
	private static readonly COMPACT_FILTER_COUNT_BREAKPOINT = 1000;
	private selectedMode: MediaMode = 'media';
	private selectedYear: string | null = null;
	private selectedCategory: string | null = null;
	private selectedStatus: string | null = null;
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
		return 'MediaLog';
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
		this.allRecords = await this.loadAllRecords();
		this.renderFilteredView(container);
	}

	private renderFilteredView(container: HTMLElement): void {
		container.empty();

		let filtered = [...this.allRecords];
		if (this.selectedYear) filtered = filtered.filter((record) => record.year === this.selectedYear);
		if (this.selectedCategory) filtered = filtered.filter((record) => record.category === this.selectedCategory);
		if (this.selectedStatus) filtered = filtered.filter((record) => this.getStatusGroup(record.watch_status) === this.selectedStatus);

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
				void this.doRefresh();
			});
		}

		headerLeft.createDiv({ cls: 'movielog-stats-sub', text: this.statsText(filtered) });

		const filters = header.createDiv({ cls: 'movielog-year-filter' });
		if (this.selectedMode === 'media') {
			this.renderAddMovieButton(filters);
		}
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

	private renderAddMovieButton(container: HTMLElement): void {
		const addButton = container.createEl('button', {
			cls: 'clickable-icon movielog-action-button',
			attr: {
				'aria-label': t(this.settings, 'action.addMovie'),
				title: t(this.settings, 'action.addMovie')
			}
		});
		setIcon(addButton, 'search');
		addButton.addEventListener('click', () => this.openAddMovieSearch());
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
					new MediaLogRecordInputModal(this.app, this.settings, {
						status: 'completed',
						watchDate: new Date().toISOString().split('T')[0] || '',
						rating: '',
						platform: '',
				review: ''
					}, (userInput) => {
						void (async () => {
							try {
								const content = applyReviewToGeneratedContent(generateMovieRecord(details, this.settings, userInput), userInput.review);
								const fileName = generateMovieFileName(details);
								const file = await createRecordFile(
									this.app,
									content,
									this.settings.defaultSaveFolder,
									fileName,
									userInput.watchDate || null,
									'movie'
								);
								this.fileCache.delete(file.path);
								await this.doRefresh();
								new Notice(t(this.settings, 'notice.created', { name: file.basename }));
							} catch (error) {
								reportError(t(this.settings, 'error.createRecord'), error);
							}
						})();
					}, 'modal.addRecord.title').open();
				} catch (error) {
					reportError(t(this.settings, 'error.fetchMovie'), error);
				}
			})();
		}).open();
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
		if (this.selectedMode === 'media') return t(this.settings, 'empty.media');
		if (this.selectedMode === 'games') return t(this.settings, 'empty.games');
		return t(this.settings, 'empty.books');
	}

	private years(): { value: string; label: string; count: number }[] {
		return this.countBy((record) => record.year || '未知年份')
			.sort((a, b) => b.value.localeCompare(a.value));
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
			const content = await this.app.vault.read(file);
			const rawRecords = JSON.parse(content) as Record<string, unknown>[];
			const records = rawRecords.map((raw) => this.normalizeJsonRecord(raw, fallbackType));
			this.jsonCache.set(file.path, { mtime: file.stat.mtime, records });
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
		return {
			type,
			title: safeString(raw.title),
			poster: safeString(raw.poster),
			genres: Array.isArray(raw.genres) ? raw.genres.map(String).filter(Boolean) : [],
			tmdb_rating: numberOrZero(raw.tmdb_rating),
			release_date: type === 'book' ? (publishedDate || releaseDate) : releaseDate,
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
			category: safeString(raw.category) || (type === 'game' ? safeString(raw.platform) || '游戏' : '书籍'),
			source_note: safeString(raw.source_note),
			en_name: safeString(raw.en_name),
			playtime_hours: nullableNumber(raw.playtime_hours) || 0,
			total_pages: numberOrZero(raw.total_pages),
			current_page: numberOrZero(raw.current_page),
			published_date: publishedDate
		};
	}

	private async loadMovieLogRecords(): Promise<ParsedRecord[]> {
		const saveFolder = this.settings.defaultSaveFolder.replace(/^\/|\/$/g, '');
		const files = this.app.vault.getFiles().filter((file) =>
			file.path.endsWith('.md')
			&& file.path.startsWith(saveFolder + '/')
			&& /^\d{4}$/.test(file.basename)
		);

		const livePaths = new Set(files.map((file) => file.path));
		for (const path of [...this.fileCache.keys()]) {
			if (!livePaths.has(path)) this.fileCache.delete(path);
		}

		const results = await Promise.all(files.map(async (file) => {
			try {
				const cached = this.fileCache.get(file.path);
				if (cached && cached.mtime === file.stat.mtime) return cached.records;
				const content = await this.app.vault.read(file);
				const records = this.parseYearFileContent(content, file.basename, file.path);
				this.fileCache.set(file.path, { mtime: file.stat.mtime, records });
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
		const recordRegex = /## (.+?)\n\n([\s\S]*?)(?=\n## |$)/g;
		let match;

		while ((match = recordRegex.exec(content)) !== null) {
			const rawTitle = match[1] || '';
			const title = rawTitle.replace(/^[🎬📺]\s*/u, '');
			const block = normalizeSectionHeaders(match[2] || '');
			const infoSectionMatch = block.match(/### (电影信息|本季信息|Movie Info|Season Info)\n\n([\s\S]*?)(?=\n### |$)/);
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
			const watchSectionMatch = block.match(/### (?:我的观看记录|My Watch Record)\n\n([\s\S]*?)(?=\n### |$)/);
			const watchFields = readBoldFields(watchSectionMatch ? watchSectionMatch[1] || '' : '');
			const reviewMatch = block.match(/### (?:观后感|本季观感|Review|Season Notes)\n\n([\s\S]*?)(?=\n---|$)/);
			const category = type === 'movie'
				? t(this.settings, 'category.movie')
				: detectTvCategory(block, fieldValue(fields, '类别', 'Category'), this.settings);

			const record: ParsedRecord = {
				type: [t(this.settings, 'category.anime'), '动漫', 'Anime'].includes(category) ? 'anime' : type,
				title: title.replace(/\s*\(.*?\)\s*$/, '').replace(/\s*-\s*(?:第\d+季|Season \d+)\s*$/, '').trim(),
				poster,
				genres: genresStr ? genresStr.split(/[、,]/).map((genre) => genre.trim()).filter(Boolean) : [],
				tmdb_rating: tmdbRating,
				release_date: releaseDate,
				tmdb_link: tmdbLink,
				duration,
				watch_date: fieldValue(watchFields, '完成日期', 'Completed Date') || null,
				watch_status: fieldValue(watchFields, '观看状态', 'Status') || 'planned',
				personal_rating: fieldValue(watchFields, '我的评分', 'My Rating') ? parseFloat(fieldValue(watchFields, '我的评分', 'My Rating')) : null,
				year: yearFromDate(releaseDate) || fallbackYear,
				overview: overview.trim(),
				watch_platform: fieldValue(watchFields, '观看平台', 'Platform') || null,
				review: reviewMatch ? (reviewMatch[1] || '').trim() : null,
				category,
				source_path: sourcePath,
				source_heading: rawTitle,
				source_index: match.index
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
		ratingItem.createSpan({ cls: 'movielog-meta-value', text: `${record.tmdb_rating.toFixed(1)}/10` });

		const overview = record.overview || t(this.settings, 'meta.noOverview');
		info.createDiv({
			cls: 'movielog-poster-card-overview',
			text: overview.length > 110 ? overview.substring(0, 110) + '...' : overview
		});

		const right = card.createDiv({ cls: 'movielog-poster-card-right' });
		const yearDate = right.createDiv();
		if (record.type === 'game') {
			const hours = Number(record.playtime_hours || 0);
			yearDate.createDiv({ cls: 'movielog-poster-card-year', text: hours > 0 ? `${hours.toFixed(hours >= 10 ? 0 : 1)}h` : t(this.settings, 'meta.notRecorded') });
			yearDate.createDiv({ cls: 'movielog-poster-card-date', text: t(this.settings, 'meta.gameTime') });
		} else if (record.watch_date) {
			const dateObj = new Date(record.watch_date);
			const days = resolveUiLanguage(this.settings.uiLanguage) === 'en-US'
				? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
				: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
			yearDate.createDiv({ cls: 'movielog-poster-card-year', text: record.watch_date.substring(0, 4) });
			yearDate.createDiv({ cls: 'movielog-poster-card-date', text: `${days[dateObj.getDay()]}.${dateObj.getMonth() + 1}.${dateObj.getDate()}` });
		} else {
			yearDate.createDiv({ cls: 'movielog-poster-card-year', text: t(this.settings, 'meta.notRecorded') });
		}

		const rating = right.createDiv({ cls: 'movielog-poster-card-rating' });
		const score = record.personal_rating || record.tmdb_rating;
		rating.createDiv({ cls: 'movielog-poster-stars', text: this.renderStars(score) });
		const scoreEl = rating.createDiv({ cls: 'movielog-poster-score' });
		scoreEl.createSpan({ cls: 'movielog-score-main', text: score.toFixed(1) });
		scoreEl.createSpan({ cls: 'movielog-score-unit', text: '/10' });
	}

	private openEditMediaRecord(record: ParsedRecord): void {
		if (!record.source_path || !record.source_heading) return;
		new MediaLogRecordInputModal(this.app, this.settings, {
			status: this.statusToModalValue(record.watch_status),
			watchDate: record.watch_date || '',
			rating: record.personal_rating !== null && record.personal_rating !== undefined ? String(record.personal_rating) : '',
			platform: record.watch_platform || '',
			review: record.review || ''
		}, (fields) => {
			void this.updateMediaRecord(record, fields);
		}).open();
	}

	private async updateMediaRecord(record: ParsedRecord, fields: EditableMediaFields): Promise<void> {
		if (!record.source_path || !record.source_heading) return;
		const file = this.app.vault.getAbstractFileByPath(record.source_path);
		if (!(file instanceof TFile)) return;
		try {
			const content = await this.app.vault.read(file);
			const updated = updateMediaBlock(content, record.source_heading, fields, record.source_index);
			await this.app.vault.modify(file, updated);
			this.fileCache.delete(file.path);
			await this.doRefresh();
			new Notice(t(this.settings, 'notice.updated'));
		} catch (error) {
			reportError(t(this.settings, 'error.updateRecord'), error);
		}
	}

	private statusToModalValue(status: string): string {
		const value = status.trim();
		if (['已看完', '已完成', '看完', 'completed', '已观看'].includes(value)) return 'completed';
		if (['正在观看', 'watching'].includes(value)) return 'watching';
		if (['已弃剧', 'dropped'].includes(value)) return 'dropped';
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
		if (record.type === 'game') return record.en_name || record.category || '游戏';
		return t(this.settings, 'meta.episodes', { count: record.episode_count || 0 });
	}

	private renderStars(rating: number): string {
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

function normalizeSectionHeaders(block: string): string {
	return block.replace(
		/^(?:> )?\*\*(电影信息|本季信息|我的观看记录|观后感|本季观感|Movie Info|Season Info|My Watch Record|Review|Season Notes)\*\*$/gm,
		'### $1'
	);
}

function updateMediaBlock(content: string, heading: string, fields: EditableMediaFields, sourceIndex?: number): string {
	const headingText = `## ${heading}`;
	let start = typeof sourceIndex === 'number'
		? content.indexOf(headingText, Math.max(0, sourceIndex - 2))
		: content.indexOf(headingText);
	if (start === -1) start = content.indexOf(headingText);
	if (start === -1) throw new Error(`Record heading not found: ${heading}`);
	const next = content.indexOf('\n## ', start + headingText.length);
	const end = next === -1 ? content.length : next;
	const block = content.substring(start, end);
	const updatedBlock = updateReviewSection(
		updateBoldField(
			updateBoldField(
				updateBoldField(
					updateBoldField(block, '完成日期', fields.status === 'completed' ? fields.watchDate : ''),
					'我的评分',
					fields.rating
				),
				'观看平台',
				fields.platform
			),
			'观看状态',
			statusText(fields.status)
		),
		fields.review
	);
	return content.substring(0, start) + updatedBlock + content.substring(end);
}

function updateBoldField(content: string, label: string, value: string): string {
	const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const regex = new RegExp(`(- \\*\\*${escaped}\\*\\*:\\s*)(.*)`, 'm');
	if (regex.test(content)) return content.replace(regex, (_match, prefix: string) => `${prefix}${value}`);
	return content;
}

function updateReviewSection(content: string, review: string): string {
	return content.replace(
		/((?:### (?:观后感|本季观感)|> \*\*(?:观后感|本季观感)\*\*)\n\n)([\s\S]*?)(?=\n---|$)/,
		(_match, prefix: string) => `${prefix}${review || '（请在此处填写你的观后感）'}\n`
	);
}

function applyReviewToGeneratedContent(content: string, review: string): string {
	if (!review) return content;
	return updateReviewSection(content, review);
}

function statusText(status: string): string {
	const statusMap: Record<string, string> = {
		completed: '已看完',
		planned: '计划观看',
		watching: '正在观看',
		dropped: '已弃剧'
	};
	return statusMap[status] || statusMap.planned!;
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
