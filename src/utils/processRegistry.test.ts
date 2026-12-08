import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkImmutableProtection,
  createDefaultProcessGuardSettings,
  normalizeProcessIdentifier,
  sanitizeProcessGuardSettings,
} from './processRegistry';

test('normalizeProcessIdentifier trims, lowercases, and strips .exe suffix', () => {
  assert.equal(normalizeProcessIdentifier('  Instagram.EXE '), 'instagram');
  assert.equal(normalizeProcessIdentifier('com.apple.Safari'), 'com.apple.safari');
});

test('checkImmutableProtection blocks banking, browsers, VPN, and OS identifiers', () => {
  const protectedCases = [
    'klikbca.exe',
    'brimo',
    'mybank-desktop.exe',
    'chrome.exe',
    'com.apple.Safari',
    'openvpn.exe',
    'wireguard',
    'lsass.exe',
    'explorer.exe',
    '1Password.exe',
  ];

  for (const id of protectedCases) {
    const res = checkImmutableProtection(id);
    assert.equal(res.protected, true, `Expected ${id} to be protected`);
    assert.ok(res.groupLabel && res.groupLabel.length > 0);
  }

  assert.equal(checkImmutableProtection('instagram.exe').protected, false);
  assert.equal(checkImmutableProtection('com.burbn.instagram').protected, false);
});

test('sanitizeProcessGuardSettings strips protected apps injected into blacklist while preserving valid rules', () => {
  const defaults = createDefaultProcessGuardSettings();
  const sanitized = sanitizeProcessGuardSettings({
    enabled: true,
    dryRun: false,
    customWhitelist: ['Slack.exe', 'slack.exe', 'com.tinyspeck.slackmacgap'],
    blacklist: [
      {
        id: 'hostile-bank',
        name: 'Hostile Bank Rule',
        category: 'custom',
        executables: ['klikbca.exe', 'chrome.exe', 'openvpn.exe'],
        bundleIds: ['com.apple.Safari'],
        enabled: true,
      },
      {
        id: 'mixed-rule',
        name: 'Mixed Rule',
        category: 'social_media',
        executables: ['tiktok.exe', 'lsass.exe'],
        bundleIds: ['com.zhiliaoapp.musically', 'com.google.Chrome'],
        enabled: true,
      },
    ],
  });

  assert.equal(sanitized.enabled, true);
  assert.equal(sanitized.dryRun, false);
  assert.deepEqual(sanitized.customWhitelist, [
    'slack',
    'com.tinyspeck.slackmacgap',
  ]);
  // Hostile bank-only rule should be dropped completely
  assert.equal(
    sanitized.blacklist.some((r) => r.id === 'hostile-bank'),
    false
  );
  // Mixed rule should retain only non-protected distraction identifiers
  const mixed = sanitized.blacklist.find((r) => r.id === 'mixed-rule');
  assert.ok(mixed);
  assert.deepEqual(mixed.executables, ['tiktok']);
  assert.deepEqual(mixed.bundleIds, ['com.zhiliaoapp.musically']);
  assert.ok(defaults.blacklist.length > 0);
});
