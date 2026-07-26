/* eslint-disable obsidianmd/ui/sentence-case */
import { App, Modal, Notice, Plugin, Setting, TFile, requestUrl, setIcon } from 'obsidian';
import { PluginSettings, DEFAULT_SETTINGS, normalizeCardWallIcon } from './types';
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
import { reportError } from './utils';
import { t } from './i18n';

class AddRecordModal extends Modal {
    private result: UserRecordInput;
    private onSubmit: (result: UserRecordInput) => void;
    private pluginSettings: PluginSettings;

    constructor(app: App, pluginSettings: PluginSettings, onSubmit: (result: UserRecordInput) => void) {
        super(app);
        this.pluginSettings = pluginSettings;
        this.onSubmit = onSubmit;
        this.result = {
            year: new Date().getFullYear().toString(),
            watchDate: new Date().toISOString().split('T')[0],
            rating: '',
            platform: '',
            status: 'completed'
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
                .onChange(value => this.result.year = value));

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

    async onload() {
        await this.loadSettings();

        this.registerView(VIEW_TYPE_MEDIALOG, (leaf) => new MediaLogView(leaf, this.settings));

		this.ribbonIconEl = this.addRibbonIcon(this.settings.cardWallIcon, 'MediaLog', () => {
			void this.activateCardWall();
		});

        this.addSettingTab(new MediaLogSettingTab(this.app, this));

		setTmdbCachePersistCallback(() => {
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
                            new AddRecordModal(this.app, this.settings, (userInput) => {
                                void (async () => {
                                    try {
                                        const content = generateMovieRecord(details, this.settings, userInput);
                                        let finalContent = content;
                                        if (this.settings.posterCacheEnabled && details.poster_path) {
                                            const localPath = await this.downloadPoster(details.poster_path, details.id);
                                            if (localPath) {
                                                finalContent = content.replace(
                                                    /!\[宣传海报\|\d+\]\(https:\/\/image\.tmdb\.org\/[^)]+\)/,
                                                    `![宣传海报|350](${localPath})`
                                                );
                                            }
                                        }
                                        const fileName = generateMovieFileName(details);
                                        const file = await createRecordFile(this.app, finalContent, this.settings.defaultSaveFolder, fileName, userInput.watchDate || null, 'movie', this.writingPaths);
                                        this.refreshCardWall();
                                        await this.app.workspace.openLinkText(file.path, '', true);
                                        new Notice(t(this.settings, 'notice.created', { name: file.basename }));
                                    } catch (error) {
                                        reportError(t(this.settings, 'error.createRecord'), error);
                                    }
                                })();
                            }).open();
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
                                        new AddRecordModal(this.app, this.settings, (userInput) => {
                                            void (async () => {
                                                try {
                                                    const content = generateTVRecord(showDetails, seasonDetails, this.settings, userInput);
                                                    let finalContent = content;
                                                    if (this.settings.posterCacheEnabled) {
                                                        const posterPath = seasonDetails.poster_path || showDetails.poster_path;
                                                        if (posterPath) {
                                                            const localPath = await this.downloadPoster(posterPath, showDetails.id);
                                                            if (localPath) {
                                                                finalContent = content.replace(
                                                                    /!\[宣传海报\|\d+\]\(https:\/\/image\.tmdb\.org\/[^)]+\)/,
                                                                    `![宣传海报|350](${localPath})`
                                                                );
                                                            }
                                                        }
                                                    }
                                                    const fileName = generateTVFileName(showDetails, seasonNumber);
                                                    const file = await createRecordFile(this.app, finalContent, this.settings.defaultSaveFolder, fileName, userInput.watchDate || null, 'tv', this.writingPaths);
                                                    this.refreshCardWall();
                                                    await this.app.workspace.openLinkText(file.path, '', true);
                                                    new Notice(t(this.settings, 'notice.created', { name: file.basename }));
                                                } catch (error) {
                                                    reportError(t(this.settings, 'error.createRecord'), error);
                                                }
                                            })();
                                        }).open();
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
                const saveFolder = this.settings.defaultSaveFolder.replace(/^\/|\/$/g, '');
                return path.startsWith(saveFolder + '/');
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
        const data = (await this.loadData()) as Record<string, unknown> | null;
        this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
        this.settings.cardWallIcon = normalizeCardWallIcon(this.settings.cardWallIcon);
        initTmdbCache((data?._tmdbCache as Record<string, TmdbCacheEntry>) || {});
    }

    async saveSettings() {
        const data = { ...this.settings, _tmdbCache: getTmdbCacheForPersist() };
        await this.saveData(data);
        if (this.ribbonIconEl) setIcon(this.ribbonIconEl, this.settings.cardWallIcon);
        this.refreshCardWall();
    }

    private async downloadPoster(posterPath: string, tmdbId: number): Promise<string | null> {
        const url = `https://image.tmdb.org/t/p/original${posterPath}`;
        try {
            const response = await requestUrl({ url });
            const folderPath = `${this.settings.defaultSaveFolder.replace(/^\/|\/$/g, '')}/_posters`;
            const fileName = `${tmdbId}.jpg`;
            const filePath = `${folderPath}/${fileName}`;

            await this.app.vault.createFolder(folderPath).catch(() => {});

            const existing = this.app.vault.getAbstractFileByPath(filePath);
            if (existing) return filePath;

            await this.app.vault.createBinary(filePath, response.arrayBuffer);
            return filePath;
        } catch {
            reportError(t(this.settings, 'error.posterDownload'), `tmdb_id=${tmdbId}`);
            return null;
        }
    }
}
