import { App, Modal, Notice, Plugin, Setting, TFile, normalizePath, requestUrl, setIcon } from 'obsidian';
import { PluginSettings, DEFAULT_SETTINGS, defaultTmdbLanguage, normalizeCardWallIcon } from './types';
import { MediaLogSettingTab } from './settings';
import { SearchModal } from './search-modal';
import { getMovieDetails, getTVShowDetails, getSeasonDetails, initTmdbCache, getTmdbCacheForPersist, setTmdbCachePersistCallback, TmdbCacheEntry } from './tmdb-api';
import {
    generateMovieRecord,
    generateTVRecord,
    createRecordFile,
    generateMovieFileName,
    generateTVFileName,
    UserRecordInput
} from './record-generator';
import { MediaLogView, VIEW_TYPE_MEDIALOG } from './card-wall-view';
import { localToday, reportError } from './utils';
import { resolveUiLanguage, t } from './i18n';

class AddRecordModal extends Modal {
    private result: UserRecordInput;
    private onSubmit: (result: UserRecordInput) => void;
    private pluginSettings: PluginSettings;
    private yearTyped = false;

    constructor(app: App, pluginSettings: PluginSettings, onSubmit: (result: UserRecordInput) => void, initial?: UserRecordInput) {
        super(app);
        this.pluginSettings = pluginSettings;
        this.onSubmit = onSubmit;
        this.result = {
            year: localToday().substring(0, 4),
            watchDate: localToday(),
            rating: '',
            platform: '',
            status: 'completed',
            ...initial
        };
    }

    onOpen() {
        const { contentEl } = this;
        contentEl.createEl('h2', { text: t(this.pluginSettings, 'modal.addRecord.title') });

        new Setting(contentEl)
            .setName(t(this.pluginSettings, 'modal.year.name'))
            .setDesc(t(this.pluginSettings, 'modal.year.desc'))
            .addText(text => text
                .setValue(this.result.year || '')
                .onChange(value => {
                    this.result.year = value;
                    this.yearTyped = true;
                }));

        new Setting(contentEl)
            .setName(t(this.pluginSettings, 'modal.watchDate.name'))
            .setDesc(t(this.pluginSettings, 'modal.watchDate.desc'))
            .addText(text => text
                .setValue(this.result.watchDate || '')
                .onChange(value => this.result.watchDate = value));

        new Setting(contentEl)
            .setName(t(this.pluginSettings, 'modal.rating.name'))
            .setDesc(t(this.pluginSettings, 'modal.rating.desc'))
            .addText(text => text
                .setValue(this.result.rating || '')
                .onChange(value => this.result.rating = value));

        new Setting(contentEl)
            .setName(t(this.pluginSettings, 'modal.platform.name'))
            .setDesc(t(this.pluginSettings, 'modal.platform.desc'))
            .addText(text => text
                .setValue(this.result.platform || '')
                .onChange(value => this.result.platform = value));

        new Setting(contentEl)
            .setName(t(this.pluginSettings, 'modal.status.name'))
            .setDesc(t(this.pluginSettings, 'modal.status.desc'))
            .addDropdown(dropdown => dropdown
                .addOption('planned', t(this.pluginSettings, 'modal.status.planned'))
                .addOption('watching', t(this.pluginSettings, 'modal.status.watching'))
                .addOption('completed', t(this.pluginSettings, 'modal.status.completed'))
                .addOption('dropped', t(this.pluginSettings, 'modal.status.dropped'))
                .setValue(this.result.status || 'planned')
                .onChange(value => this.result.status = value));

        new Setting(contentEl)
            .addButton(btn => btn
                .setButtonText(t(this.pluginSettings, 'modal.submit'))
                .setCta()
                .onClick(() => {
                    const year = this.result.year?.match(/\d{4}/)?.[0];
                    const dateYear = this.result.watchDate?.match(/\d{4}/)?.[0];
                    if (this.yearTyped && year && dateYear && year !== dateYear) {
                        new Notice(t(this.pluginSettings, 'error.yearConflict', { year, date: this.result.watchDate || '' }));
                        return;
                    }
                    this.close();
                    this.onSubmit(this.result);
                }));
    }

    onClose() {
        const { contentEl } = this;
        contentEl.empty();
    }
}

export default class MovieLogPlugin extends Plugin {
    settings: PluginSettings;
    private writingPaths = new Set<string>();
    private ribbonIconEl: HTMLElement | null = null;
    private settingsReadable = true;

    async onload() {
        await this.loadSettings();

        this.registerView(VIEW_TYPE_MEDIALOG, (leaf) => new MediaLogView(leaf, this.settings));

		this.ribbonIconEl = this.addRibbonIcon(this.settings.cardWallIcon, 'Media log', () => {
			void this.activateCardWall();
		});

        this.addSettingTab(new MediaLogSettingTab(this.app, this));

		setTmdbCachePersistCallback(() => {
			// A settings file that could not be read is left for the user to repair.
			if (!this.settingsReadable) return;
			const data = { ...this.settings, _tmdbCache: getTmdbCacheForPersist() };
			void this.saveData(data);
		});

        this.addCommand({
            id: 'open-wall',
            name: t(this.settings, 'command.openWall'),
            callback: () => {
                void this.activateCardWall();
            }
        });

        this.addCommand({
            id: 'add-movie',
            name: t(this.settings, 'command.addMovie'),
            callback: () => {
                if (!this.settings.tmdbApiKey) {
                    new Notice(t(this.settings, 'notice.configureTmdb'));
                    return;
                }
                new SearchModal(this.app, this.settings.tmdbApiKey, this.settings.tmdbLanguage, 'movie', (result) => {
                    void (async () => {
                        try {
                            new Notice(t(this.settings, 'notice.fetchingMovie'));
                            const details = await getMovieDetails(result.id, this.settings.tmdbApiKey, this.settings.tmdbLanguage);
                            const ask = (initial?: UserRecordInput) => new AddRecordModal(this.app, this.settings, (userInput) => {
                                void (async () => {
                                    let saved = false;
                                    try {
                                        const content = generateMovieRecord(details, this.settings, userInput);
                                        const finalContent = await this.withLocalPoster(content, details.poster_path, `${details.id}`);
                                        const fileName = generateMovieFileName(details);
                                        const file = await createRecordFile(this.app, finalContent, this.settings.defaultSaveFolder, fileName, userInput.watchDate || userInput.year || null, 'movie', this.writingPaths);
                                        saved = true;
                                        this.refreshCardWall();
                                        await this.app.workspace.openLinkText(file.path, '', true);
                                        new Notice(t(this.settings, 'notice.created', { name: file.basename }));
                                    } catch (error) {
                                        reportError(t(this.settings, 'error.createRecord'), error);
                                        if (!saved) ask(userInput);
                                    }
                                })();
                            }, initial).open();
                            ask();
                        } catch (error) {
                            reportError(t(this.settings, 'error.fetchMovie'), error);
                        }
                    })();
                }).open();
            }
        });

        this.addCommand({
            id: 'add-tv',
            name: t(this.settings, 'command.addTv'),
            callback: () => {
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
                                        const seasonDetails = await getSeasonDetails(showDetails.id, seasonNumber, this.settings.tmdbApiKey, this.settings.tmdbLanguage);
                                        const ask = (initial?: UserRecordInput) => new AddRecordModal(this.app, this.settings, (userInput) => {
                                            void (async () => {
                                                let saved = false;
                                                try {
                                                    const content = generateTVRecord(showDetails, seasonDetails, this.settings, userInput);
                                                    const finalContent = await this.withLocalPoster(
                                                        content,
                                                        seasonDetails.poster_path || showDetails.poster_path,
                                                        `tv-${showDetails.id}-s${seasonNumber}`
                                                    );
                                                    const fileName = generateTVFileName(showDetails, seasonNumber);
                                                    const file = await createRecordFile(this.app, finalContent, this.settings.defaultSaveFolder, fileName, userInput.watchDate || userInput.year || null, 'tv', this.writingPaths);
                                                    saved = true;
                                                    this.refreshCardWall();
                                                    await this.app.workspace.openLinkText(file.path, '', true);
                                                    new Notice(t(this.settings, 'notice.created', { name: file.basename }));
                                                } catch (error) {
                                                    reportError(t(this.settings, 'error.createRecord'), error);
                                                    if (!saved) ask(userInput);
                                                }
                                            })();
                                        }, initial).open();
                                        ask();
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
        });
        this.app.workspace.onLayoutReady(() => {
            const isInSaveFolder = (path: string): boolean => {
                return path.startsWith(normalizePath(this.settings.defaultSaveFolder) + '/');
            };

            this.registerEvent(
                this.app.vault.on('modify', (file) => {
                    if (file instanceof TFile && file.extension === 'md') {
                        if (this.writingPaths.has(file.path)) return;
                        if (isInSaveFolder(file.path)) {
                            this.refreshCardWall();
                        }
                    }
                })
            );

            this.registerEvent(
                this.app.vault.on('create', (file) => {
                    if (file instanceof TFile && file.extension === 'md') {
                        if (this.writingPaths.has(file.path)) return;
                        if (isInSaveFolder(file.path)) {
                            this.refreshCardWall();
                        }
                    }
                })
            );
        });
    }

    refreshCardWall(): void {
        const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_MEDIALOG);
        for (const leaf of leaves) {
            const view = leaf.view as MediaLogView;
            if (view) {
                view.refreshCards();
            }
        }
    }

    private async activateCardWall(): Promise<void> {
        const { workspace } = this.app;
        const leaves = workspace.getLeavesOfType(VIEW_TYPE_MEDIALOG);

        if (leaves.length > 0) {
            const leaf = leaves[0]!;
            const activeView = workspace.getActiveViewOfType(MediaLogView);
            if (activeView && activeView.leaf === leaf) {
                leaf.detach();
                return;
            }
            await workspace.revealLeaf(leaf);
            return;
        }

        const leaf = workspace.getRightLeaf(false);
        if (leaf) {
            await leaf.setViewState({ type: VIEW_TYPE_MEDIALOG, active: true });
            await workspace.revealLeaf(leaf);
        }
    }

    onunload() {
    }

    async loadSettings() {
        // `undefined` means that data.json exists but cannot be read; a missing file gives `null`.
        const data = (await this.loadData()) as Record<string, unknown> | null | undefined;
        this.settingsReadable = data !== undefined;
        if (!this.settingsReadable && this.settings) return;
        // The open card walls hold this object, so it is filled again and not replaced.
        this.settings = Object.assign(this.settings ?? {}, DEFAULT_SETTINGS, data ?? {});
        this.settings.cardWallIcon = normalizeCardWallIcon(this.settings.cardWallIcon);
        if (!data?.tmdbLanguage) this.settings.tmdbLanguage = defaultTmdbLanguage(resolveUiLanguage(this.settings.uiLanguage));
        initTmdbCache((data?._tmdbCache as Record<string, TmdbCacheEntry>) || {});
    }

    /** Another device changed data.json: take it over, or the next save here would undo it. */
    async onExternalSettingsChange() {
        await this.loadSettings();
        this.refreshCardWall();
    }

    async saveSettings() {
        this.settingsReadable = true;
        const data = { ...this.settings, _tmdbCache: getTmdbCacheForPersist() };
        await this.saveData(data);
        if (this.ribbonIconEl) setIcon(this.ribbonIconEl, this.settings.cardWallIcon);
        this.refreshCardWall();
    }

    private async withLocalPoster(content: string, posterPath: string | null, name: string): Promise<string> {
        if (!this.settings.posterCacheEnabled || !posterPath) return content;
        const localPath = await this.downloadPoster(posterPath, name);
        if (!localPath) return content;
        return content.replace(
            /!\[(宣传海报|Poster)\|\d+\]\(https:\/\/image\.tmdb\.org\/[^)]+\)/,
            (_match, label: string) => `![${label}|350](${localPath})`
        );
    }

    private async downloadPoster(posterPath: string, name: string): Promise<string | null> {
        const url = `https://image.tmdb.org/t/p/original${posterPath}`;
        try {
            const response = await requestUrl({ url });
            const folderPath = normalizePath(`${this.settings.defaultSaveFolder}/_posters`);
            const fileName = `${name}.jpg`;
            const filePath = `${folderPath}/${fileName}`;

            await this.app.vault.createFolder(folderPath).catch(() => {});

            const existing = this.app.vault.getAbstractFileByPath(filePath);
            if (existing) return filePath;

            await this.app.vault.createBinary(filePath, response.arrayBuffer);
            return filePath;
        } catch {
            reportError(t(this.settings, 'error.posterDownload'), `tmdb_id=${name}`);
            return null;
        }
    }
}
