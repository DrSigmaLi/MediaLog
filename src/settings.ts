import { App, PluginSettingTab, Setting } from 'obsidian';
import MovieLogPlugin from './main';
import { CARD_WALL_ICON_OPTIONS, DEFAULT_SETTINGS, SortBy, SubHeadingStyle, normalizeCardWallIcon } from './types';
import { normalizeUiLanguage, SUPPORTED_UI_LANGUAGES, t } from './i18n';

export class MediaLogSettingTab extends PluginSettingTab {
    plugin: MovieLogPlugin;

    constructor(app: App, plugin: MovieLogPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();

        new Setting(containerEl).setName(t(this.plugin.settings, 'settings.title')).setHeading();

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.uiLanguage.name'))
            .setDesc(t(this.plugin.settings, 'settings.uiLanguage.desc'))
            .addDropdown(dropdown => {
                for (const language of SUPPORTED_UI_LANGUAGES) {
                    dropdown.addOption(language.value, language.label(this.plugin.settings));
                }
                dropdown
                    .setValue(this.plugin.settings.uiLanguage)
                    .onChange(async (value) => {
                    this.plugin.settings.uiLanguage = normalizeUiLanguage(value);
                    await this.plugin.saveSettings();
                    this.display();
                    });
            });

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.cardWallIcon.name'))
            .setDesc(t(this.plugin.settings, 'settings.cardWallIcon.desc'))
            .addDropdown(dropdown => {
                for (const icon of CARD_WALL_ICON_OPTIONS) {
                    dropdown.addOption(icon.value, icon.label);
                }
                dropdown
                    .setValue(normalizeCardWallIcon(this.plugin.settings.cardWallIcon))
                    .onChange(async (value) => {
                        this.plugin.settings.cardWallIcon = normalizeCardWallIcon(value);
                        await this.plugin.saveSettings();
                    });
            });

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.tmdbApiKey.name'))
            .setDesc(t(this.plugin.settings, 'settings.tmdbApiKey.desc'))
            .addText(text => {
                text
                    .setPlaceholder(t(this.plugin.settings, 'settings.tmdbApiKey.placeholder'))
                    .setValue(this.plugin.settings.tmdbApiKey)
                    .onChange(async (value) => {
                        this.plugin.settings.tmdbApiKey = value.trim();
                        await this.plugin.saveSettings();
                    });
                text.inputEl.type = 'password';
            })
            .addExtraButton(btn => {
                btn
                    .setIcon('eye')
                    .setTooltip(t(this.plugin.settings, 'settings.toggleApiKey'))
                    .onClick(() => {
                        const inputEl = btn.extraSettingsEl
                            .closest('.setting-item')
                            ?.querySelector('input') as HTMLInputElement;
                        if (inputEl) {
                            const isHidden = inputEl.type === 'password';
                            inputEl.type = isHidden ? 'text' : 'password';
                            btn.setIcon(isHidden ? 'eye-off' : 'eye');
                        }
                    });
            });

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.mediaFolder.name'))
            .setDesc(t(this.plugin.settings, 'settings.mediaFolder.desc'))
            .addText(text => text
                .setPlaceholder('Media/movie tracker/movie log')
                .setValue(this.plugin.settings.defaultSaveFolder)
                .onChange(async (value) => {
                    this.plugin.settings.defaultSaveFolder = value.trim() || DEFAULT_SETTINGS.defaultSaveFolder;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.gameJson.name'))
            .setDesc(t(this.plugin.settings, 'settings.gameJson.desc'))
            .addText(text => text
                .setPlaceholder('Media/game tracker/game log/gamelog.json')
                .setValue(this.plugin.settings.gameLogPath)
                .onChange(async (value) => {
                    this.plugin.settings.gameLogPath = value.trim() || DEFAULT_SETTINGS.gameLogPath;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.bookJson.name'))
            .setDesc(t(this.plugin.settings, 'settings.bookJson.desc'))
            .addText(text => text
                .setPlaceholder('Media/book tracker/book log/booklog.json')
                .setValue(this.plugin.settings.bookLogPath)
                .onChange(async (value) => {
                    this.plugin.settings.bookLogPath = value.trim() || DEFAULT_SETTINGS.bookLogPath;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.tmdbLanguage.name'))
            .setDesc(t(this.plugin.settings, 'settings.tmdbLanguage.desc'))
            .addDropdown(dropdown => dropdown
                .addOption('zh-CN', '简体中文')
                .addOption('zh-TW', '繁體中文')
                .addOption('en-US', 'English')
                .addOption('ja-JP', '日本語')
                .addOption('ko-KR', '한국어')
                .setValue(this.plugin.settings.tmdbLanguage)
                .onChange(async (value) => {
                    this.plugin.settings.tmdbLanguage = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.sort.name'))
            .setDesc(t(this.plugin.settings, 'settings.sort.desc'))
            .addDropdown(dropdown => dropdown
                .addOption(SortBy.WATCH_DATE, t(this.plugin.settings, 'settings.sort.watchDate'))
                .addOption(SortBy.ADDED_DATE, t(this.plugin.settings, 'settings.sort.addedDate'))
                .addOption(SortBy.TITLE, t(this.plugin.settings, 'settings.sort.title'))
                .addOption(SortBy.RATING, t(this.plugin.settings, 'settings.sort.rating'))
                .addOption(SortBy.RELEASE_DATE, t(this.plugin.settings, 'settings.sort.releaseDate'))
                .setValue(this.plugin.settings.sortBy)
                .onChange(async (value) => {
                    this.plugin.settings.sortBy = value as SortBy;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.subHeading.name'))
            .setDesc(t(this.plugin.settings, 'settings.subHeading.desc'))
            .addDropdown(dropdown => dropdown
                .addOption(SubHeadingStyle.BOLD, t(this.plugin.settings, 'settings.subHeading.bold'))
                .addOption(SubHeadingStyle.HEADING, t(this.plugin.settings, 'settings.subHeading.heading'))
                .setValue(this.plugin.settings.subHeadingStyle)
                .onChange(async (value) => {
                    this.plugin.settings.subHeadingStyle = value as SubHeadingStyle;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName(t(this.plugin.settings, 'settings.posterCache.name'))
            .setDesc(t(this.plugin.settings, 'settings.posterCache.desc'))
            .addToggle(toggle => toggle
                .setValue(this.plugin.settings.posterCacheEnabled)
                .onChange(async (value) => {
                    this.plugin.settings.posterCacheEnabled = value;
                    await this.plugin.saveSettings();
                }));
    }
}
