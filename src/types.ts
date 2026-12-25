export interface MovieRecord {
    title: string;
    tmdb_id: number;
    type: 'movie';
    poster: string;
    genres: string[];
    tmdb_rating: number;
    release_date: string;
    tmdb_link: string;
    duration: number;
    watch_status: WatchStatus;
    personal_rating: number | null;
    watch_date: string | null;
    watch_platform: string | null;
    review: string | null;
}

export interface TVShowRecord {
    title: string;
    tmdb_id: number;
    type: 'tv';
    season_number: number;
    season_name: string;
    poster: string;
    genres: string[];
    show_rating: number;
    season_rating: number | null;
    episode_count: number;
    episodes: Episode[];
    tmdb_link: string;
    duration: number;
    watch_status: WatchStatus;
    personal_rating: number | null;
    watch_progress: string;
    watch_date: string | null;
    watch_platform: string | null;
    review: string | null;
}

export interface Episode {
    episode_number: number;
    name: string;
    air_date: string | null;
}

export interface PluginSettings {
    tmdbApiKey: string;
    tmdbLanguage: string;
    uiLanguage: UiLanguage;
    cardWallIcon: CardWallIcon;
    defaultSaveFolder: string;
    gameLogPath: string;
    bookLogPath: string;
    sortBy: SortBy;
    subHeadingStyle: SubHeadingStyle;
    posterCacheEnabled: boolean;
}

export enum WatchStatus {
    PLANNED = 'planned',
    WATCHING = 'watching',
    COMPLETED = 'completed',
    DROPPED = 'dropped'
}

export enum SortBy {
    WATCH_DATE = 'watch_date',
    ADDED_DATE = 'added_date',
    TITLE = 'title',
    RATING = 'rating',
    RELEASE_DATE = 'release_date'
}

export enum SubHeadingStyle {
    HEADING = 'heading',
    BOLD = 'bold'
}

export type UiLanguage = 'auto' | 'zh-CN' | 'zh-TW' | 'en-US' | 'ja-JP' | 'ko-KR' | 'es-ES' | 'fr-FR' | 'de-DE' | 'pt-BR';

export const CARD_WALL_ICON_OPTIONS = [
    { value: 'library', label: 'Library' },
    { value: 'gallery-vertical', label: 'Gallery vertical' },
    { value: 'clapperboard', label: 'Clapperboard' },
    { value: 'layout-grid', label: 'Layout grid' },
    { value: 'film', label: 'Film' },
    { value: 'tv', label: 'TV' },
    { value: 'gamepad-2', label: 'Gamepad 2' },
    { value: 'book-open', label: 'Book open' },
    { value: 'archive', label: 'Archive' },
    { value: 'star', label: 'Star' }
] as const;

export type CardWallIcon = typeof CARD_WALL_ICON_OPTIONS[number]['value'];

export function normalizeCardWallIcon(value: unknown): CardWallIcon {
    return CARD_WALL_ICON_OPTIONS.some((option) => option.value === value)
        ? value as CardWallIcon
        : 'library';
}

export interface TMDBSearchResult {
    id: number;
    media_type: 'movie' | 'tv';
    title?: string;
    name?: string;
    original_title?: string;
    original_name?: string;
    release_date?: string;
    first_air_date?: string;
    vote_average: number;
    poster_path: string | null;
    overview: string;
    original_language: string;
}

export interface TMDBMovieDetails {
    id: number;
    title: string;
    genres: { id: number; name: string }[];
    vote_average: number;
    vote_count: number;
    runtime: number | null;
    release_date: string;
    poster_path: string | null;
    overview: string;
    duration?: number;
}

export interface TMDBTVShowDetails {
    id: number;
    name: string;
    genres: { id: number; name: string }[];
    vote_average: number;
    vote_count: number;
    number_of_seasons: number;
    seasons: TMDBSeason[];
    overview: string;
    poster_path: string | null;
}

export interface TMDBSeason {
    season_number: number;
    name: string;
    episode_count: number;
    air_date: string | null;
    poster_path: string | null;
    vote_average: number | null;
}

export interface TMDBSeasonDetails {
    season_number: number;
    name: string;
    episodes: TMDBEpisode[];
    overview: string;
    poster_path: string | null;
    air_date: string | null;
}

export interface TMDBEpisode {
    episode_number: number;
    name: string;
    air_date: string | null;
    vote_average?: number;
}

export const DEFAULT_SETTINGS: PluginSettings = {
    tmdbApiKey: '',
    tmdbLanguage: 'zh-CN',
    uiLanguage: 'auto',
    cardWallIcon: 'library',
    defaultSaveFolder: 'Media/Movie Tracker/MovieLog',
    gameLogPath: 'Media/Game Tracker/GameLog/gamelog.json',
    bookLogPath: 'Media/Book Tracker/BookLog/booklog.json',
    sortBy: SortBy.WATCH_DATE,
    subHeadingStyle: SubHeadingStyle.BOLD,
    posterCacheEnabled: false
};

/** Until the user picks one: titles in the language of the interface, or in English if the settings do not offer it. */
export function defaultTmdbLanguage(uiLanguage: string): string {
    return ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR'].includes(uiLanguage) ? uiLanguage : 'en-US';
}
