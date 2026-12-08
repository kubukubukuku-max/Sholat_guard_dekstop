import {
  Clock,
  MapPin,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { LocationConfig, PrayerScheduleSource } from '../types/prayer';

export type MainTab = 'home' | 'settings';

interface SidebarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  location: LocationConfig;
  scheduleSource: PrayerScheduleSource;
  processGuardEnabled: boolean;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  location,
  scheduleSource,
  processGuardEnabled,
}: SidebarProps) {
  const navItems: { id: MainTab; label: string; icon: typeof Clock }[] = [
    { id: 'home', label: 'Beranda', icon: Clock },
    { id: 'settings', label: 'Pengaturan', icon: SlidersHorizontal },
  ];

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:flex-col md:justify-between border-r border-[#E5DDD0] bg-[#EFE9DF]/70 px-5 py-6 dark:border-[#2E2720] dark:bg-[#1C1814]">
        <div className="space-y-8">
          <div className="flex items-center gap-3 px-2">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#241E18] text-[#F2ECE2] dark:bg-[#C8935B] dark:text-[#171411]"
            >
              <Shield className="h-4.5 w-4.5 stroke-[1.75]" />
            </div>
            <span className="text-[17px] font-semibold tracking-tight text-[#241E18] whitespace-nowrap dark:text-[#F2ECE2]">
              ShalatGuard
            </span>
          </div>

          <nav aria-label="Navigasi utama" className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:focus-visible:outline-[#C8935B] ${
                    isActive
                      ? 'bg-[#FDFBF7] text-[#241E18] shadow-2xs ring-1 ring-[#E5DDD0] dark:bg-[#27221C] dark:text-[#F2ECE2] dark:ring-[#3A3229]'
                      : 'text-[#6B5E50] hover:bg-[#E7DFD2]/60 hover:text-[#241E18] dark:text-[#A89B8B] dark:hover:bg-[#241F1A] dark:hover:text-[#F2ECE2]'
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 stroke-[1.75] ${
                      isActive
                        ? 'text-[#8C5A32] dark:text-[#C8935B]'
                        : 'text-[#857666] dark:text-[#8E8172]'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD0] pt-4 px-2 dark:border-[#2E2720]">
          <div className="flex items-start gap-2 text-xs text-[#6B5E50] dark:text-[#A89B8B]">
            <MapPin
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C5A32] dark:text-[#C8935B]"
            />
            <div className="min-w-0 space-y-0.5">
              <p className="truncate font-medium text-[#241E18] dark:text-[#E7DFD3]">
                {location.cityName}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-[#7C6E5F] dark:text-[#96897A]">
                {location.latitude.toFixed(4)}, {location.longitude.toFixed(4)}
              </p>
              <p className="text-[11px] text-[#7C6E5F] dark:text-[#96897A]">
                {scheduleSource === 'aladhan-kemenag'
                  ? 'Aladhan API · Kemenag RI'
                  : 'Offline · Kemenag RI (20°/18°)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-[#E5DDD0] bg-[#FDFBF7]/80 px-2.5 py-2 text-[11px] dark:border-[#2E2720] dark:bg-[#211D18]">
            <ShieldCheck
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-[#3A6B44] dark:text-[#7BBF88]"
            />
            <span className="truncate text-[#4C4136] dark:text-[#C5B9AA]">
              {processGuardEnabled
                ? 'Process Guard · Bank Aman'
                : 'Proteksi Perbankan Aktif'}
            </span>
          </div>
        </div>
      </aside>

      {/* Compact mobile top navigation */}
      <header className="flex md:hidden items-center justify-between gap-4 border-b border-[#E5DDD0] bg-[#EFE9DF]/90 px-4 py-3 dark:border-[#2E2720] dark:bg-[#1C1814]">
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#241E18] text-[#F2ECE2] dark:bg-[#C8935B] dark:text-[#171411]"
          >
            <Shield className="h-4 w-4 stroke-[1.75]" />
          </div>
          <span className="text-base font-semibold tracking-tight text-[#241E18] whitespace-nowrap dark:text-[#F2ECE2]">
            ShalatGuard
          </span>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="flex items-center gap-1 rounded-lg bg-[#E5DDD0]/70 p-1 dark:bg-[#27221C]"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#FDFBF7] text-[#241E18] shadow-2xs dark:bg-[#342D25] dark:text-[#F2ECE2]'
                    : 'text-[#6B5E50] hover:text-[#241E18] dark:text-[#A89B8B] dark:hover:text-[#F2ECE2]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>
    </>
  );
}
