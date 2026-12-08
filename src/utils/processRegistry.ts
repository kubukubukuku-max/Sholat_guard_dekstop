import type {
  BlacklistRule,
  DistractionCategory,
  ProcessGuardSettings,
  ProtectedAppGroup,
} from '../types/prayer';

export const DISTRACTION_CATEGORY_LABELS: Record<DistractionCategory, string> = {
  social_media: 'Media Sosial',
  entertainment: 'Hiburan & Streaming',
  gaming: 'Game & Launcher',
  messaging: 'Pesan Instan (Opsional)',
  custom: 'Kustom Pengguna',
};

export const DEFAULT_BLACKLIST_RULES: BlacklistRule[] = [
  {
    id: 'instagram',
    name: 'Instagram Desktop / PWA',
    category: 'social_media',
    executables: ['instagram', 'instagram-desktop'],
    bundleIds: ['com.burbn.instagram', 'com.instagram.desktop'],
    enabled: true,
  },
  {
    id: 'tiktok',
    name: 'TikTok Desktop',
    category: 'social_media',
    executables: ['tiktok', 'tiktok-live-studio'],
    bundleIds: ['com.zhiliaoapp.musically', 'com.tiktok.desktop'],
    enabled: true,
  },
  {
    id: 'x-twitter',
    name: 'X / Twitter Desktop',
    category: 'social_media',
    executables: ['twitter', 'x'],
    bundleIds: ['com.twitter.twitter-mac'],
    enabled: true,
  },
  {
    id: 'threads',
    name: 'Threads Desktop',
    category: 'social_media',
    executables: ['threads'],
    bundleIds: ['com.burbn.threads'],
    enabled: true,
  },
  {
    id: 'messenger',
    name: 'Facebook Messenger',
    category: 'social_media',
    executables: ['messenger'],
    bundleIds: ['com.facebook.archon', 'com.facebook.archon.developerid'],
    enabled: true,
  },
  {
    id: 'spotify',
    name: 'Spotify',
    category: 'entertainment',
    executables: ['spotify'],
    bundleIds: ['com.spotify.client'],
    enabled: true,
  },
  {
    id: 'netflix',
    name: 'Netflix Desktop',
    category: 'entertainment',
    executables: ['netflix'],
    bundleIds: ['com.netflix.netflix'],
    enabled: true,
  },
  {
    id: 'twitch',
    name: 'Twitch Desktop',
    category: 'entertainment',
    executables: ['twitch', 'twitchui'],
    bundleIds: ['tv.twitch.desktop'],
    enabled: true,
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'gaming',
    executables: ['discord', 'discordptb', 'discordcanary'],
    bundleIds: ['com.hnc.discord'],
    enabled: true,
  },
  {
    id: 'steam',
    name: 'Steam Client',
    category: 'gaming',
    executables: ['steam', 'steamwebhelper'],
    bundleIds: ['com.valvesoftware.steam'],
    enabled: true,
  },
  {
    id: 'epic-games',
    name: 'Epic Games Launcher',
    category: 'gaming',
    executables: ['epicgameslauncher', 'epicwebhelper'],
    bundleIds: ['com.epicgames.epicgameslauncher'],
    enabled: true,
  },
  {
    id: 'riot-client',
    name: 'Riot Client',
    category: 'gaming',
    executables: ['riotclientservices', 'riotclientux'],
    bundleIds: ['com.riotgames.riotgames.riotclient'],
    enabled: true,
  },
  {
    id: 'roblox',
    name: 'Roblox Player',
    category: 'gaming',
    executables: ['robloxplayerbeta', 'robloxstudiobeta'],
    bundleIds: ['com.roblox.robloxplayer'],
    enabled: true,
  },
  {
    id: 'telegram',
    name: 'Telegram Desktop',
    category: 'messaging',
    executables: ['telegram', 'telegram-desktop'],
    bundleIds: ['ru.keepcoder.telegram', 'org.telegram.desktop'],
    enabled: false,
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Desktop',
    category: 'messaging',
    executables: ['whatsapp', 'whatsapp.root'],
    bundleIds: ['net.whatsapp.whatsapp'],
    enabled: false,
  },
  {
    id: 'line',
    name: 'LINE Desktop',
    category: 'messaging',
    executables: ['line'],
    bundleIds: ['jp.naver.line.mac'],
    enabled: false,
  },
];

export const IMMUTABLE_PROTECTED_GROUPS: ProtectedAppGroup[] = [
  {
    id: 'banking-fintech',
    label: 'Perbankan, Fintech & Token Keamanan',
    category: 'banking_finance',
    description:
      'Aplikasi desktop perbankan, sekuritas, akuntansi, hardware crypto wallet, dan token otentikasi.',
    identifiers: [
      'klikbca',
      'mybca',
      'brimo',
      'livin',
      'mandiri',
      'bni',
      'bsi',
      'octoclicks',
      'digibank',
      'jenius',
      'seabank',
      'jago',
      'bibit',
      'stockbit',
      'ipot',
      'ajaib',
      'pluang',
      'bareksa',
      'ledger-live',
      'ledger live',
      'trezor-suite',
      'exodus',
      'electrum',
      'gnucash',
      'quicken',
      'quickbooks',
      'accurate',
      'jurnal',
      'safenet',
      'etoken',
      'yubico',
      'yubikey-manager',
      'ykman',
    ],
  },
  {
    id: 'browser-tls',
    label: 'Browser Web (Proteksi Sesi Internet Banking)',
    category: 'browser_tls',
    description:
      'Semua browser utama dikunci permanen agar sesi Internet Banking berbasis TLS/mTLS tidak pernah terputus.',
    identifiers: [
      'chrome',
      'msedge',
      'firefox',
      'brave',
      'safari',
      'opera',
      'arc',
      'vivaldi',
      'chromium',
      'waterfox',
      'librewolf',
      'com.google.chrome',
      'com.microsoft.edgemac',
      'org.mozilla.firefox',
      'com.brave.browser',
      'com.apple.safari',
      'com.operasoftware.opera',
      'company.thebrowser.browser',
      'com.vivaldi.vivaldi',
    ],
  },
  {
    id: 'vpn-security',
    label: 'VPN Korporat, Antivirus & Password Manager',
    category: 'vpn_security',
    description:
      'Klien VPN perusahaan, EDR/Antivirus, pengelola kata sandi, dan terowongan SSH/Remote Desktop.',
    identifiers: [
      'openvpn',
      'openvpn-gui',
      'wireguard',
      'tailscale',
      'tailscaled',
      'zerotier-one',
      'nordvpn',
      'expressvpn',
      'protonvpn',
      'mullvad-vpn',
      'mullvad-daemon',
      'cloudflare-warp',
      'warp-svc',
      'vpnagent',
      'vpnui',
      'anyconnect',
      'forticlient',
      'fortitray',
      'globalprotect',
      'pangpa',
      'pangps',
      'pulsesecure',
      'ivanti',
      'zscaler',
      'zsatunnel',
      'zsatray',
      'netskope',
      'stagent',
      'twingate',
      'pritunl',
      'citrix',
      'wfica32',
      'vmware-view',
      'mstsc',
      'msmpeng',
      'nissrv',
      'csfalconservice',
      'crowdstrike',
      'sentinelagent',
      'cbdefense',
      'avp',
      'kaspersky',
      'egui',
      'ekrn',
      'eset',
      'bdagent',
      'bitdefender',
      'mbam',
      'malwarebytes',
      'sophos',
      'norton',
      'symantec',
      'littlesnitch',
      'lulu',
      'ssh',
      'ssh-agent',
      'pageant',
      'keepass',
      'keepassxc',
      '1password',
      'bitwarden',
      'dashlane',
      'lastpass',
      'enpass',
      'roboform',
      'protonpass',
    ],
  },
  {
    id: 'os-critical',
    label: 'Proses Sistem Operasi Kritis',
    category: 'os_critical',
    description:
      'Kernel, layanan autentikasi OS, compositor desktop, dan proses inti ShalatGuard.',
    identifiers: [
      'system',
      'registry',
      'smss',
      'csrss',
      'wininit',
      'winlogon',
      'services',
      'lsass',
      'svchost',
      'dwm',
      'explorer',
      'sihost',
      'taskhostw',
      'runtimebroker',
      'ctfmon',
      'conhost',
      'dllhost',
      'audiodg',
      'spoolsv',
      'msiexec',
      'trustedinstaller',
      'tiworker',
      'fontdrvhost',
      'searchhost',
      'startmenuexperiencehost',
      'shellexperiencehost',
      'securityhealthsystray',
      'securityhealthservice',
      'smartscreen',
      'systemd',
      'init',
      'launchd',
      'windowserver',
      'loginwindow',
      'finder',
      'dock',
      'systemuiserver',
      'dbus-daemon',
      'xorg',
      'xwayland',
      'kwin',
      'gnome-shell',
      'pulseaudio',
      'pipewire',
      'shalatguard-desktop',
      'shalatguard',
    ],
  },
];

const PROTECTED_KEYWORDS = [
  'bank',
  'banking',
  'klikbca',
  'mandiri',
  'brimo',
  'livin',
  'fintech',
  'token',
  'etoken',
  'yubikey',
  'smartcard',
  'wallet',
  'ledger',
  'trezor',
  'keepass',
  '1password',
  'bitwarden',
];

export function normalizeProcessIdentifier(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  return trimmed.endsWith('.exe') ? trimmed.slice(0, -4) : trimmed;
}

export function checkImmutableProtection(identifier: string): {
  protected: boolean;
  groupLabel?: string;
} {
  const norm = normalizeProcessIdentifier(identifier);
  if (!norm) {
    return { protected: false };
  }

  for (const group of IMMUTABLE_PROTECTED_GROUPS) {
    if (group.identifiers.includes(norm)) {
      return { protected: true, groupLabel: group.label };
    }
  }

  if (PROTECTED_KEYWORDS.some((kw) => norm.includes(kw))) {
    return {
      protected: true,
      groupLabel: 'Perbankan, Fintech & Token Keamanan',
    };
  }

  return { protected: false };
}

export function createDefaultProcessGuardSettings(): ProcessGuardSettings {
  return {
    enabled: false,
    dryRun: true,
    blacklist: DEFAULT_BLACKLIST_RULES.map((rule) => ({
      ...rule,
      executables: [...rule.executables],
      bundleIds: [...rule.bundleIds],
    })),
    customWhitelist: [],
  };
}

export function sanitizeProcessGuardSettings(
  raw: unknown
): ProcessGuardSettings {
  const defaults = createDefaultProcessGuardSettings();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const candidate = raw as Partial<ProcessGuardSettings>;
  const enabled =
    typeof candidate.enabled === 'boolean' ? candidate.enabled : defaults.enabled;
  const dryRun =
    typeof candidate.dryRun === 'boolean' ? candidate.dryRun : defaults.dryRun;

  const customWhitelist: string[] = Array.isArray(candidate.customWhitelist)
    ? Array.from(
        new Set(
          candidate.customWhitelist
            .filter((item): item is string => typeof item === 'string')
            .map(normalizeProcessIdentifier)
            .filter((item) => item.length > 0)
        )
      )
    : [];

  let blacklist: BlacklistRule[] = defaults.blacklist;
  if (Array.isArray(candidate.blacklist) && candidate.blacklist.length > 0) {
    const sanitizedRules: BlacklistRule[] = [];
    for (const item of candidate.blacklist) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Partial<BlacklistRule>;
      if (typeof r.id !== 'string' || typeof r.name !== 'string') continue;

      const executables = Array.isArray(r.executables)
        ? r.executables
            .filter((e): e is string => typeof e === 'string')
            .map(normalizeProcessIdentifier)
            .filter((e) => e.length > 0 && !checkImmutableProtection(e).protected)
        : [];

      const bundleIds = Array.isArray(r.bundleIds)
        ? r.bundleIds
            .filter((b): b is string => typeof b === 'string')
            .map((b) => b.trim().toLowerCase())
            .filter((b) => b.length > 0 && !checkImmutableProtection(b).protected)
        : [];

      if (executables.length === 0 && bundleIds.length === 0) {
        continue;
      }

      const category: DistractionCategory =
        r.category === 'social_media' ||
        r.category === 'entertainment' ||
        r.category === 'gaming' ||
        r.category === 'messaging' ||
        r.category === 'custom'
          ? r.category
          : 'custom';

      sanitizedRules.push({
        id: r.id,
        name: r.name.trim() || r.id,
        category,
        executables,
        bundleIds,
        enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      });
    }

    if (sanitizedRules.length > 0) {
      blacklist = sanitizedRules;
    }
  }

  return {
    enabled,
    dryRun,
    blacklist,
    customWhitelist,
  };
}
