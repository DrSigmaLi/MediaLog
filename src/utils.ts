import { App, Notice, TFile } from 'obsidian';

export function reportError(context: string, error: unknown): void {
    const message = error instanceof Error ? error.message : '未知错误';
    new Notice(`${context}: ${message}`);
    console.error(`[MovieLog] ${context}:`, error);
}

/** Today at this place as YYYY-MM-DD. (`toISOString` gives the day in London: in Sydney that is yesterday until 10 or 11.) */
export function localToday(): string {
    const now = new Date();
    const twoDigits = (value: number) => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`;
}

const filesBeingMade = new Map<string, Promise<TFile>>();

/** The file at this path, made empty if it is missing. Two callers at the same moment get the same file. */
export async function openOrCreateFile(app: App, path: string): Promise<TFile> {
    const existing = app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) return existing;
    if (existing) throw new Error(`路径不是文件: ${path}`);

    const running = filesBeingMade.get(path);
    if (running) return running;
    const make = (async () => {
        const folder = path.split('/').slice(0, -1).join('/');
        if (folder) await app.vault.createFolder(folder).catch(() => {});
        return app.vault.create(path, '');
    })();
    filesBeingMade.set(path, make);
    try {
        return await make;
    } finally {
        filesBeingMade.delete(path);
    }
}
