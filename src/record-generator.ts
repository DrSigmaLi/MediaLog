import { App, TFile, normalizePath } from 'obsidian';
import { TMDBMovieDetails, TMDBTVShowDetails, TMDBSeasonDetails, PluginSettings, SubHeadingStyle } from './types';
import { buildPosterUrl } from './tmdb-api';
import { insertRecord } from './sort-records';
import { editText, toUnixLineEnds } from './record-text';
import { resolveUiLanguage } from './i18n';
import { localToday, openOrCreateFile } from './utils';

export interface UserRecordInput {
    year?: string;
    watchDate?: string;
    rating?: string;
    platform?: string;
    status?: string;
}

export function generateMovieRecord(
    movie: TMDBMovieDetails,
    settings: PluginSettings,
    userInput?: UserRecordInput
): string {
    const isEnglish = resolveUiLanguage(settings.uiLanguage) === 'en-US';
    const posterUrl = buildPosterUrl(movie.poster_path, 'original') || '';
    const tmdbLink = `https://www.themoviedb.org/movie/${movie.id}`;
    const genres = movie.genres.map(g => g.name);
    const duration = movie.runtime || 0;
    const today = localToday();
    const watchDate = userInput ? userInput.watchDate || '' : today;
    const status = userInput?.status || 'planned';
    const statusText: Record<string, string> = isEnglish
        ? {
            'completed': 'Watched',
            'planned': 'To Watch',
            'watching': 'Watching',
            'dropped': 'Dropped'
        }
        : {
            'completed': '已看完',
            'planned': '计划观看',
            'watching': '正在观看',
            'dropped': '已弃剧'
        };
    const labels = isEnglish
        ? {
            info: 'Movie Info',
            record: 'My Watch Record',
            review: 'Review',
            type: 'Genres',
            rating: 'Rating',
            runtime: 'Runtime',
            release: 'Release Date',
            overview: 'Overview',
            recordDate: 'Record Date',
            completedDate: 'Completed Date',
            myRating: 'My Rating',
            platform: 'Platform',
            watchStatus: 'Status',
            noOverview: 'No overview available.',
            noReview: 'Write your review here.'
        }
        : {
            info: '电影信息',
            record: '我的观看记录',
            review: '观后感',
            type: '类型',
            rating: '评分',
            runtime: '片长',
            release: '上映日期',
            overview: '剧情简介',
            recordDate: '记录日期',
            completedDate: '完成日期',
            myRating: '我的评分',
            platform: '观看平台',
            watchStatus: '观看状态',
            noOverview: '暂无简介',
            noReview: '请在此处填写你的观后感'
        };

    const h = (title: string) => settings.subHeadingStyle === SubHeadingStyle.BOLD ? `> **${title}**` : `### ${title}`;

    return `## 🎬 ${movie.title}

${h(labels.info)}

![${isEnglish ? 'Poster' : '宣传海报'}|350](${posterUrl})

- **${labels.type}**: ${genres.join('、') || (isEnglish ? 'Unknown' : '未知')}
- **TMDB ID**: ${movie.id}
- **TMDB链接**: ${tmdbLink}
- **${labels.rating}**: ★ ${movie.vote_average?.toFixed(1) || '?'}/10（${movie.vote_count || 0}人）
- **${labels.runtime}**: ${duration}${isEnglish ? ' min' : '分钟'}
- **${labels.release}**: ${movie.release_date || (isEnglish ? 'Unknown' : '未知')}
- **${labels.overview}**: ${movie.overview || labels.noOverview}

${h(labels.record)}

- **${labels.recordDate}**: ${today}
- **${labels.completedDate}**: ${status === 'completed' ? watchDate : ''}
- **${labels.myRating}**: ${userInput?.rating || ''}
- **${labels.platform}**: ${userInput?.platform || ''}
- **${labels.watchStatus}**: ${statusText[status] || (isEnglish ? 'Watched' : '已看完')}

${h(labels.review)}

${isEnglish ? labels.noReview : '（请在此处填写你的观后感）'}

---

`;
}

export function generateTVRecord(
    show: TMDBTVShowDetails,
    season: TMDBSeasonDetails,
    settings: PluginSettings,
    userInput?: UserRecordInput
): string {
    const isEnglish = resolveUiLanguage(settings.uiLanguage) === 'en-US';
    const posterPath = season.poster_path || show.poster_path;
    const posterUrl = buildPosterUrl(posterPath, 'original') || '';
    const tmdbLink = `https://www.themoviedb.org/tv/${show.id}/season/${season.season_number}`;
    const genres = show.genres.map(g => g.name);
    const year = season.air_date ? season.air_date.substring(0, 4) : '';
    const episodeCount = season.episodes.length;
    const seasonRating = season.episodes.length > 0
        ? (season.episodes.reduce((sum, ep) => sum + (ep.vote_average || 0), 0) / season.episodes.length).toFixed(1)
        : '0.0';
    const today = localToday();
    const watchDate = userInput ? userInput.watchDate || '' : today;
    const status = userInput?.status || 'planned';
    const statusText: Record<string, string> = isEnglish
        ? {
            'completed': 'Watched',
            'planned': 'To Watch',
            'watching': 'Watching',
            'dropped': 'Dropped'
        }
        : {
            'completed': '已看完',
            'planned': '计划观看',
            'watching': '正在观看',
            'dropped': '已弃剧'
        };
    const labels = isEnglish
        ? {
            info: 'Season Info',
            record: 'My Watch Record',
            review: 'Season Notes',
            type: 'Genres',
            showRating: 'Show Rating',
            seasonRating: 'Season Rating',
            seasonName: 'Season Name',
            episodes: 'Episodes',
            airYear: 'Air Year',
            overview: 'Season Overview',
            recordDate: 'Record Date',
            completedDate: 'Completed Date',
            watchProgress: 'Watch Progress',
            myRating: 'My Rating',
            platform: 'Platform',
            watchStatus: 'Status',
            noOverview: 'No overview available.',
            noReview: 'Write your season notes here.'
        }
        : {
            info: '本季信息',
            record: '我的观看记录',
            review: '本季观感',
            type: '类型',
            showRating: '剧评分',
            seasonRating: '季评分',
            seasonName: '季名',
            episodes: '集数',
            airYear: '播出年份',
            overview: '本季简介',
            recordDate: '记录日期',
            completedDate: '完成日期',
            watchProgress: '观看进度',
            myRating: '我的评分',
            platform: '观看平台',
            watchStatus: '观看状态',
            noOverview: '暂无简介',
            noReview: '请在此处填写你的观后感'
        };

    const h = (title: string) => settings.subHeadingStyle === SubHeadingStyle.BOLD ? `> **${title}**` : `### ${title}`;

    return `## 📺 ${show.name} - ${season.name}

${h(labels.info)}

![${isEnglish ? 'Poster' : '宣传海报'}|350](${posterUrl})

- **${labels.type}**: ${genres.join('、') || (isEnglish ? 'Unknown' : '未知')}
- **TMDB ID**: ${show.id}
- **TMDB链接**: ${tmdbLink}
- **${labels.showRating}**: ★ ${show.vote_average?.toFixed(1) || '?'}/10（${show.vote_count || 0}人）
- **${labels.seasonRating}**: ★ ${seasonRating}/10
- **${labels.seasonName}**: ${season.name}
- **${labels.episodes}**: ${episodeCount}${isEnglish ? '' : '集'}
- **${labels.airYear}**: ${year || (isEnglish ? 'Unknown' : '未知')}
- **${labels.overview}**: ${season.overview || show.overview || labels.noOverview}

${h(labels.record)}

- **${labels.recordDate}**: ${today}
- **${labels.completedDate}**: ${status === 'completed' ? watchDate : ''}
- **${labels.watchProgress}**: ${status === 'completed' ? episodeCount : 0}/${episodeCount}${isEnglish ? ' episodes' : '集'}
- **${labels.myRating}**: ${userInput?.rating || ''}
- **${labels.platform}**: ${userInput?.platform || ''}
- **${labels.watchStatus}**: ${statusText[status] || (isEnglish ? 'Watched' : '已看完')}

${h(labels.review)}

${isEnglish ? labels.noReview : '（请在此处填写你的观后感）'}

---

`;
}

export async function appendToYearFile(
    app: App,
    content: string,
    folder: string,
    watchDate: string | null,
    contentType: 'movie' | 'tv',
    writingPaths: Set<string>,
    isEnglish: boolean = false
): Promise<TFile> {
    const year = watchDate?.match(/\d{4}/)?.[0] ?? localToday().substring(0, 4);
    const filePath = normalizePath(`${folder}/${year}.md`);
    const record = toUnixLineEnds(content);
    const initialContent = `---
year: ${year}
total_movies: ${contentType === 'movie' ? 1 : 0}
total_tv_shows: ${contentType === 'tv' ? 1 : 0}
---

# ${year}${isEnglish ? ' Media Log' : '年观影记录'}

${record}
`;

    writingPaths.add(filePath);
    try {
        const file = await openOrCreateFile(app, filePath);
        // One closed step: what another edit or a sync program wrote before it is read here and kept.
        await app.vault.process(file, (existing) => editText(existing, (text) => text.trim()
            ? insertRecord(updateYearFileStats(text, contentType === 'movie'), record)
            : initialContent));
        return file;
    } finally {
        writingPaths.delete(filePath);
    }
}

/** Count one more in the front matter. The same words in a note or a review are not a counter. */
function updateYearFileStats(content: string, isMovie: boolean): string {
    const frontMatter = content.match(/^\s*---[^\S\n]*\n[\s\S]*?\n---[^\S\n]*(?:\n|$)/)?.[0];
    if (!frontMatter) return content;
    const field = new RegExp(`^(${isMovie ? 'total_movies' : 'total_tv_shows'}:[^\\S\\n]*)(\\d+)`, 'm');
    return frontMatter.replace(field, (_line, name: string, count: string) => `${name}${parseInt(count, 10) + 1}`)
        + content.substring(frontMatter.length);
}

export async function createRecordFile(
    app: App,
    content: string,
    folder: string,
    fileName: string,
    watchDate?: string | null,
    contentType?: 'movie' | 'tv',
    writingPaths?: Set<string>
): Promise<TFile> {
    if (watchDate !== undefined && contentType) {
        const isEnglish = content.includes('Movie Info') || content.includes('Season Info');
        return appendToYearFile(app, content, folder, watchDate, contentType, writingPaths ?? new Set(), isEnglish);
    }

    const folderPath = folder.replace(/^\/|\/$/g, '');

    const existingFile = app.vault.getAbstractFileByPath(`${folderPath}/${fileName}.md`);
    let finalName = fileName;
    if (existingFile) {
        let suffix = 2;
        while (app.vault.getAbstractFileByPath(`${folderPath}/${finalName}-${suffix}.md`)) {
            suffix++;
        }
        finalName = `${fileName}-${suffix}`;
    }

    const filePath = `${folderPath}/${finalName}.md`;

    try {
        await app.vault.createFolder(folderPath).catch(() => {});
        return await app.vault.create(filePath, content);
    } catch (error) {
        throw new Error(`创建文件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
}

export function generateMovieFileName(movie: TMDBMovieDetails): string {
    const year = movie.release_date ? movie.release_date.substring(0, 4) : '';
    return year ? `${movie.title} (${year})` : movie.title;
}

export function generateTVFileName(show: TMDBTVShowDetails, seasonNumber: number): string {
    const season = show.seasons.find(s => s.season_number === seasonNumber);
    const year = season?.air_date ? season.air_date.substring(0, 4) : '';
    return year ? `${show.name} - S${seasonNumber} (${year})` : `${show.name} - S${seasonNumber}`;
}
