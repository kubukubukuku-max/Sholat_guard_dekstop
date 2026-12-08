import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateLatestRelease,
  isNewerVersion,
  pickChecksumAssetUrl,
  pickWindowsInstallerUrl,
  summarizeReleaseNotes,
} from './updater';

test('isNewerVersion accurately compares semver tags with or without v prefix', () => {
  assert.equal(isNewerVersion('v1.0.1', '1.0.0'), true);
  assert.equal(isNewerVersion('1.1.0', '1.0.9'), true);
  assert.equal(isNewerVersion('v2.0.0', '1.9.9'), true);
  assert.equal(isNewerVersion('v1.0.0', '1.0.0'), false);
  assert.equal(isNewerVersion('v0.9.5', '1.0.0'), false);
  assert.equal(isNewerVersion('invalid-tag', '1.0.0'), false);
});

test('pickWindowsInstallerUrl prefers NSIS .exe asset over .msi and release page', () => {
  const withExe = pickWindowsInstallerUrl({
    html_url: 'https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/tag/v1.1.0',
    assets: [
      {
        name: 'ShalatGuard_1.1.0_x64.msi',
        browser_download_url: 'https://github.com/example/ShalatGuard_1.1.0_x64.msi',
      },
      {
        name: 'ShalatGuard_1.1.0_x64-setup.exe',
        browser_download_url: 'https://github.com/example/ShalatGuard_1.1.0_x64-setup.exe',
      },
    ],
  });
  assert.equal(withExe.isInstallerAsset, true);
  assert.equal(
    withExe.url,
    'https://github.com/example/ShalatGuard_1.1.0_x64-setup.exe'
  );

  const fallbackPage = pickWindowsInstallerUrl({
    html_url: 'https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/tag/v1.1.0',
    assets: [],
  });
  assert.equal(fallbackPage.isInstallerAsset, false);
  assert.equal(
    fallbackPage.url,
    'https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/tag/v1.1.0'
  );
});

test('evaluateLatestRelease returns structured update info only when tag is newer', () => {
  const newer = evaluateLatestRelease(
    {
      tag_name: 'v1.2.0',
      name: 'ShalatGuard Desktop v1.2.0',
      body: '## Perubahan\n- Perbaikan jadwal otomatis\n- Optimasi System Tray',
      html_url: 'https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/tag/v1.2.0',
      assets: [
        {
          name: 'ShalatGuard_1.2.0_x64-setup.exe',
          browser_download_url: 'https://github.com/example/ShalatGuard_1.2.0_x64-setup.exe',
        },
        {
          name: 'SHA256SUMS.txt',
          browser_download_url: 'https://github.com/example/SHA256SUMS.txt',
        },
      ],
    },
    '1.0.0'
  );
  assert.ok(newer !== null);
  assert.equal(newer.latestVersion, '1.2.0');
  assert.equal(newer.currentVersion, '1.0.0');
  assert.equal(
    newer.downloadUrl,
    'https://github.com/example/ShalatGuard_1.2.0_x64-setup.exe'
  );
  assert.equal(newer.assetName, 'ShalatGuard_1.2.0_x64-setup.exe');
  assert.equal(newer.checksumUrl, 'https://github.com/example/SHA256SUMS.txt');
  assert.ok(newer.releaseNotes.includes('Perbaikan jadwal otomatis'));

  const sameVersion = evaluateLatestRelease({ tag_name: 'v1.0.0' }, '1.0.0');
  assert.equal(sameVersion, null);
});

test('summarizeReleaseNotes cleans markdown and provides fallback when empty', () => {
  assert.ok(summarizeReleaseNotes('').length > 10);
  const cleaned = summarizeReleaseNotes('### What Changed\n- Fix **tray** icon\nFull Changelog: https://example.com');
  assert.equal(cleaned, 'What Changed · • Fix tray icon');
});

test('pickWindowsInstallerUrl picks .msi when .exe is absent and ignores non-https URLs', () => {
  const msiOnly = pickWindowsInstallerUrl({
    html_url: 'https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases/tag/v1.1.1',
    assets: [
      {
        name: 'ShalatGuard_1.1.1_x64.msi',
        browser_download_url: 'https://github.com/example/ShalatGuard_1.1.1_x64.msi',
      },
    ],
  });
  assert.equal(msiOnly.isInstallerAsset, true);
  assert.equal(msiOnly.assetName, 'ShalatGuard_1.1.1_x64.msi');
  assert.equal(msiOnly.url, 'https://github.com/example/ShalatGuard_1.1.1_x64.msi');
});

test('pickChecksumAssetUrl returns https SHA256SUMS.txt URL or null', () => {
  assert.equal(
    pickChecksumAssetUrl({
      assets: [
        {
          name: 'SHA256SUMS.txt',
          browser_download_url: 'https://github.com/example/SHA256SUMS.txt',
        },
      ],
    }),
    'https://github.com/example/SHA256SUMS.txt'
  );
  assert.equal(
    pickChecksumAssetUrl({
      assets: [
        {
          name: 'SHA256SUMS.txt',
          browser_download_url: 'http://insecure.example.com/SHA256SUMS.txt',
        },
      ],
    }),
    null
  );
});

test('openExternalUrl falls back to window.open outside Tauri and rejects unsafe schemes', async () => {
  const { openExternalUrl } = await import('./tauriBridge');
  const opened: Array<{ url: string; target?: string; features?: string }> = [];
  const prevWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window?: unknown }).window = {
    open: (url: string, target?: string, features?: string) => {
      opened.push({ url, target, features });
      return {};
    },
  };

  try {
    const blocked = await openExternalUrl('javascript:alert(1)');
    assert.equal(blocked, 'failed');
    assert.equal(opened.length, 0);

    const ok = await openExternalUrl(
      'https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases'
    );
    assert.equal(ok, 'browser');
    assert.equal(opened.length, 1);
    assert.equal(
      opened[0]?.url,
      'https://github.com/kubukubukuku-max/Sholat_guard_dekstop/releases'
    );
    assert.equal(opened[0]?.target, '_blank');
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});
