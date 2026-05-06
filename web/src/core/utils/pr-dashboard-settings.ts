const STORAGE_KEY = 'flow:pr-dashboard:settings';

export interface PrDashboardSettings {
  token: string;
  /** Mixed list. Each entry is either `owner/repo` (a single repo) or `org` (a whole organization). */
  entries: string[];
}

const DEFAULT_ENTRIES = ['acme-org', 'acme-org/mobile'];

const EMPTY_SAVED: PrDashboardSettings = { token: '', entries: [] };

const DEFAULTS: PrDashboardSettings = { token: '', entries: DEFAULT_ENTRIES };

export function loadPrDashboardSettings(): PrDashboardSettings {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<PrDashboardSettings> & { repos?: string[] };
    const token = typeof parsed.token === 'string' ? parsed.token : '';
    const list = Array.isArray(parsed.entries)
      ? parsed.entries
      : Array.isArray(parsed.repos)
        ? parsed.repos
        : [];
    const entries = list.filter(isValidEntry);
    return { token, entries };
  } catch {
    return EMPTY_SAVED;
  }
}

export function savePrDashboardSettings(settings: PrDashboardSettings): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

const REPO_RE = /^[^/\s]+\/[^/\s]+$/;
const ORG_RE = /^[^/\s]+$/;

export function isOrgEntry(value: string): boolean {
  return ORG_RE.test(value) && !value.includes('/');
}

export function isRepoEntry(value: string): boolean {
  return REPO_RE.test(value);
}

export function isValidEntry(value: unknown): value is string {
  return typeof value === 'string' && (isRepoEntry(value) || isOrgEntry(value));
}

export function normalizeEntry(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/github\.com\//, '')
    .replace(/\.git$/, '')
    .replace(/\/$/, '');
}
