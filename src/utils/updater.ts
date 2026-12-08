import { getVersion } from '@tauri-apps/api/app';
import pkg from '../../package.json';
import { isTauriRuntime } from './tauriBridge';

export const GITHUB_REPO = 'kubukubukuku-max/Sholat_guard_dekstop';
export const GITHUB_LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const FALLBACK_APP_VERSION = pkg.version || '1.0.0';

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
}

export interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseTitle: string;
  releaseNotes: string;
  downloadUrl: string;
  assetName: string | null;
  checksumUrl: string | null;
  releasePageUrl: string;
  isInstallerAsset: boolean;
  publishedAt: string | null;
}

export type UpdateInstallState =
  | { status: 'idle' }
  | {
      status: 'downloading' | 'verifying' | 'installing';
      downloadedBytes: number;
      totalBytes: number | null;
      percent: number | null;
      message: string;
    }
  | { status: 'error'; message: string };

export function formatBytesToMb(bytes: number): string {
  return `${(Math.max(0, bytes) / (1024 * 1024)).toFixed(1)} MB`;
}

export type UpdateCheckState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'up-to-date'; checkedAt: Date; latestTag: string | null }
  | { status: 'available'; checkedAt: Date; update: UpdateInfo }
  | { status: 'error'; checkedAt: Date; message: string };

/**
 * Normalizes tags such as "v1.2.3", "V1.2.3-beta.1", or "1.2" into [major, minor, patch].
 */
export function parseSemverCore(version: string): [number, number, number] | null {
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0].split('+')[0];
  if (!cleaned) return null;
  const parts = cleaned.split('.');
  if (parts.length === 0 || parts.length > 4) return null;

  const nums = [0, 0, 0];
  for (let i = 0; i < Math.min(3, parts.length); i++) {
    if (!/^\d+$/.test(parts[i])) return null;
    nums[i] = Number(parts[i]);
  }
  return [nums[0], nums[1], nums[2]];
}

/**
 * Returns true if `candidateTag` represents a strictly newer version than `currentVersion`.
 */
export function isNewerVersion(
  candidateTag: string,
  currentVersion: string
): boolean {
  const candidate = parseSemverCore(candidateTag);
  const current = parseSemverCore(currentVersion);
  if (!candidate || !current) return false;

  for (let i = 0; i < 3; i++) {
    if (candidate[i] > current[i]) return true;
    if (candidate[i] < current[i]) return false;
  }
  return false;
}

export function normalizeVersionLabel(version: string): string {
  const trimmed = version.trim().replace(/^v/i, '');
  return trimmed || FALLBACK_APP_VERSION;
}

/**
 * Picks the Windows NSIS `.exe` installer download URL from GitHub Release assets,
 * falling back to `.msi` or the release page URL.
 */
export function pickWindowsInstallerUrl(release: GitHubReleaseResponse): {
  url: string;
  assetName: string | null;
  isInstallerAsset: boolean;
} {
  const assets = Array.isArray(release.assets) ? release.assets : [];

  const exeAsset = assets.find(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.exe') &&
      typeof asset.browser_download_url === 'string' &&
      asset.browser_download_url.startsWith('https://')
  );
  if (exeAsset) {
    return {
      url: exeAsset.browser_download_url,
      assetName: exeAsset.name,
      isInstallerAsset: true,
    };
  }

  const msiAsset = assets.find(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.msi') &&
      typeof asset.browser_download_url === 'string' &&
      asset.browser_download_url.startsWith('https://')
  );
  if (msiAsset) {
    return {
      url: msiAsset.browser_download_url,
      assetName: msiAsset.name,
      isInstallerAsset: true,
    };
  }

  const safeReleaseUrl =
    typeof release.html_url === 'string' &&
    release.html_url.startsWith('https://')
      ? release.html_url
      : GITHUB_RELEASES_PAGE_URL;

  return { url: safeReleaseUrl, assetName: null, isInstallerAsset: false };
}

export function pickChecksumAssetUrl(
  release: GitHubReleaseResponse
): string | null {
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const checksumAsset = assets.find(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.trim().toLowerCase() === 'sha256sums.txt' &&
      typeof asset.browser_download_url === 'string' &&
      asset.browser_download_url.startsWith('https://')
  );
  return checksumAsset ? checksumAsset.browser_download_url : null;
}

/**
 * Formats GitHub release markdown body into a concise plain-text summary.
 */
export function summarizeReleaseNotes(body?: string, maxLength = 220): string {
  if (!body || !body.trim()) {
    return 'Pembaruan performa dan perbaikan bug tersedia untuk ShalatGuard Desktop.';
  }

  const lines = body
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^#+\s*/, '')
        .replace(/^[-*•]\s*/, '• ')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`]/g, '')
        .trim()
    )
    .filter((line) => line.length > 0 && !/^full changelog:/i.test(line));

  const joined = lines.join(' · ');
  if (!joined) {
    return 'Pembaruan performa dan perbaikan bug tersedia untuk ShalatGuard Desktop.';
  }
  if (joined.length <= maxLength) {
    return joined;
  }
  return `${joined.slice(0, maxLength - 1).trimEnd()}…`;
}

export function evaluateLatestRelease(
  release: GitHubReleaseResponse,
  currentVersion: string
): UpdateInfo | null {
  const tagName = (release.tag_name ?? '').trim();
  if (!tagName || !isNewerVersion(tagName, currentVersion)) {
    return null;
  }

  const { url, assetName, isInstallerAsset } = pickWindowsInstallerUrl(release);
  const checksumUrl = pickChecksumAssetUrl(release);
  const releasePageUrl =
    typeof release.html_url === 'string' &&
    release.html_url.startsWith('https://')
      ? release.html_url
      : GITHUB_RELEASES_PAGE_URL;

  return {
    currentVersion: normalizeVersionLabel(currentVersion),
    latestVersion: normalizeVersionLabel(tagName),
    tagName,
    releaseTitle: release.name?.trim() || `ShalatGuard Desktop ${tagName}`,
    releaseNotes: summarizeReleaseNotes(release.body),
    downloadUrl: url,
    assetName,
    checksumUrl,
    releasePageUrl,
    isInstallerAsset,
    publishedAt: release.published_at ?? null,
  };
}

export async function resolveCurrentAppVersion(): Promise<string> {
  if (isTauriRuntime()) {
    try {
      const version = await getVersion();
      if (version && version.trim()) {
        return normalizeVersionLabel(version);
      }
    } catch {
      // Fallback to package.json version
    }
  }
  return normalizeVersionLabel(FALLBACK_APP_VERSION);
}

export async function fetchLatestReleaseUpdate(
  currentVersion: string
): Promise<UpdateCheckState> {
  const checkedAt = new Date();
  try {
    const response = await fetch(GITHUB_LATEST_RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
    });

    if (response.status === 404) {
      return {
        status: 'up-to-date',
        checkedAt,
        latestTag: null,
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        checkedAt,
        message: `Gagal memeriksa pembaruan dari GitHub (HTTP ${response.status}).`,
      };
    }

    const data = (await response.json()) as GitHubReleaseResponse;
    const update = evaluateLatestRelease(data, currentVersion);

    if (update) {
      return {
        status: 'available',
        checkedAt,
        update,
      };
    }

    return {
      status: 'up-to-date',
      checkedAt,
      latestTag: data.tag_name ?? null,
    };
  } catch {
    return {
      status: 'error',
      checkedAt,
      message:
        'Tidak dapat terhubung ke GitHub Releases. Periksa koneksi internet Anda lalu coba lagi.',
    };
  }
}
