import {
  useEffect,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import { AlertTriangle, KeyRound, Lock, Shield, Unlock } from 'lucide-react';
import type { LockSession } from '../types/prayer';
import {
  EMERGENCY_MIN_CHARS,
  EMERGENCY_WAIT_SECONDS,
  evaluateEmergencyAccess,
  formatMinutesSeconds,
} from '../utils/prayerEngine';

interface LockScreenProps {
  session: LockSession;
  nowMs: number;
  onEmergencyUnlock: (reason: string) => void;
}

export function LockScreen({
  session,
  nowMs,
  onEmergencyUnlock,
}: LockScreenProps) {
  const [showEmergency, setShowEmergency] = useState(false);
  const [reason, setReason] = useState('');
  const [pasteWarning, setPasteWarning] = useState<string | null>(null);
  const [waitRemaining, setWaitRemaining] = useState(EMERGENCY_WAIT_SECONDS);

  const remainingMs = Math.min(
    session.totalDurationMs,
    Math.max(0, session.endsAtMs - nowMs)
  );
  const progressRatio =
    session.totalDurationMs > 0
      ? Math.min(
          1,
          Math.max(
            0,
            (session.totalDurationMs - remainingMs) / session.totalDurationMs
          )
        )
      : 1;

  const evaluation = evaluateEmergencyAccess(reason, waitRemaining);

  // Start the 15-second wait countdown only after the user reaches >= 40 chars.
  // Reset back to 15 seconds if they delete characters below the minimum.
  useEffect(() => {
    if (!showEmergency || !evaluation.meetsLength) {
      setWaitRemaining(EMERGENCY_WAIT_SECONDS);
      return;
    }

    const timer = window.setInterval(() => {
      setWaitRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [showEmergency, evaluation.meetsLength]);

  // Block standard exit/fullscreen/reload shortcuts while locked
  useEffect(() => {
    const handleWindowKeyDown = (e: globalThis.KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isBlockedShortcut =
        e.key === 'Escape' ||
        e.key === 'F11' ||
        e.key === 'F5' ||
        (e.altKey && e.key === 'F4') ||
        ((e.ctrlKey || e.metaKey) && (key === 'w' || key === 'q' || key === 'r'));

      if (isBlockedShortcut) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown, {
        capture: true,
      });
    };
  }, []);

  function triggerPasteBlockedNotice() {
    setPasteWarning(
      'Tempel teks (Paste / Ctrl+V) dinonaktifkan. Ketik alasan darurat Anda secara manual.'
    );
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    e.preventDefault();
    triggerPasteBlockedNotice();
  }

  function handleDrop(e: DragEvent<HTMLTextAreaElement>) {
    e.preventDefault();
    triggerPasteBlockedNotice();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    const key = e.key.toLowerCase();
    const isPasteShortcut =
      ((e.ctrlKey || e.metaKey) && key === 'v') ||
      (e.shiftKey && e.key === 'Insert');
    if (isPasteShortcut) {
      e.preventDefault();
      triggerPasteBlockedNotice();
    }
  }

  function handleCancelEmergency() {
    setShowEmergency(false);
    setReason('');
    setPasteWarning(null);
    setWaitRemaining(EMERGENCY_WAIT_SECONDS);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-screen-title"
      data-testid="lock-screen-overlay"
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#14110E] px-6 py-8 text-[#F3EDE3] sm:px-10 sm:py-12"
    >
      {/* Top quiet header */}
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between text-xs text-[#A89B8B]">
        <div className="flex items-center gap-2">
          <Shield
            aria-hidden="true"
            className="h-4 w-4 text-[#C8935B] stroke-[1.75]"
          />
          <span className="font-medium text-[#E5DBD0]">ShalatGuard</span>
        </div>
        <span>
          {session.isTest ? 'Simulasi Layar Blokir' : 'Penguncian Otomatis Aktif'}
        </span>
      </div>

      {/* Main center sanctuary or emergency access form */}
      <main className="mx-auto my-auto flex w-full max-w-xl flex-col items-center py-8 text-center">
        {!showEmergency ? (
          <div className="w-full space-y-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3B3228] bg-[#1F1A15] text-[#C8935B]">
              <Lock aria-hidden="true" className="h-6 w-6 stroke-[1.6]" />
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium text-[#C8935B]">
                {session.isTest
                  ? 'Mode Uji Layar Kunci'
                  : 'Saatnya Menunaikan Shalat'}
              </p>
              <h1
                id="lock-screen-title"
                className="text-4xl sm:text-5xl font-semibold tracking-tight text-[#F6F1E9]"
                style={{ textWrap: 'balance' }}
              >
                Waktu {session.prayerLabel}
              </h1>
              <p className="mx-auto max-w-md text-sm sm:text-base leading-relaxed text-[#B6A999]">
                {session.reminderText}
              </p>
            </div>

            <div className="mx-auto max-w-sm space-y-3 pt-2">
              <p className="text-xs text-[#9C8F7F]">Sisa waktu blokir layar</p>
              <p
                data-testid="lock-remaining-countdown"
                className="font-mono text-6xl sm:text-7xl font-semibold tracking-tight tabular-nums text-[#F6F1E9]"
              >
                {formatMinutesSeconds(remainingMs)}
              </p>
              <div
                aria-hidden="true"
                className="h-1.5 w-full overflow-hidden rounded-full bg-[#2A241E]"
              >
                <div
                  className="h-full rounded-full bg-[#C8935B] transition-transform duration-300 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, 1 - progressRatio)})` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full rounded-2xl border border-[#342C24] bg-[#1C1814] p-6 sm:p-8 text-left space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-[#C8935B]">
                  <KeyRound aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Akses Darurat Anti-Curang</span>
                </div>
                <h1
                  id="lock-screen-title"
                  className="text-xl font-semibold text-[#F6F1E9]"
                >
                  Konfirmasi Pembukaan Darurat
                </h1>
              </div>

              <span className="font-mono text-sm tabular-nums text-[#A89B8B]">
                {formatMinutesSeconds(remainingMs)}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#B1A393]">
              Ketik alasan mendesak Anda secara manual minimal{' '}
              <strong className="text-[#F3EDE3]">
                {EMERGENCY_MIN_CHARS} karakter
              </strong>
              . Setelah syarat karakter terpenuhi, tunggu{' '}
              <strong className="text-[#F3EDE3]">
                {EMERGENCY_WAIT_SECONDS} detik
              </strong>{' '}
              untuk mengaktifkan tombol buka (jeda 5 menit).
            </p>

            <div className="space-y-2">
              <label
                htmlFor="emergency-reason-input"
                className="flex items-center justify-between text-xs text-[#C5B9AA]"
              >
                <span>Alasan darurat (ketik manual)</span>
                <span
                  data-testid="emergency-char-count"
                  className={`font-mono tabular-nums ${
                    evaluation.meetsLength
                      ? 'text-[#7BBF88]'
                      : 'text-[#A89B8B]'
                  }`}
                >
                  {evaluation.charCount} / {EMERGENCY_MIN_CHARS} karakter
                </span>
              </label>

              <textarea
                id="emergency-reason-input"
                rows={4}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (pasteWarning) setPasteWarning(null);
                }}
                onPaste={handlePaste}
                onDrop={handleDrop}
                onKeyDown={handleKeyDown}
                onContextMenu={(e) => {
                  e.preventDefault();
                  triggerPasteBlockedNotice();
                }}
                autoFocus
                placeholder="Tuliskan alasan darurat secara jelas mengapa Anda harus membuka layar saat waktu shalat..."
                className="w-full resize-none rounded-xl border border-[#3E352B] bg-[#14110E] p-3.5 text-sm text-[#F3EDE3] placeholder:text-[#6E6356] focus:border-[#C8935B] focus:outline-none"
              />

              {pasteWarning && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#6E3B33] bg-[#2D1A17] px-3 py-2 text-xs text-[#F2A89F]"
                >
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  />
                  <span>{pasteWarning}</span>
                </div>
              )}
            </div>

            {/* 15-second wait countdown status */}
            <div className="rounded-xl border border-[#2F2821] bg-[#161310] px-4 py-3 space-y-2">
              {!evaluation.meetsLength ? (
                <p className="text-xs text-[#A89B8B]">
                  Ketik{' '}
                  <span className="font-mono tabular-nums text-[#F3EDE3]">
                    {EMERGENCY_MIN_CHARS - evaluation.charCount}
                  </span>{' '}
                  karakter lagi untuk memulai hitung mundur tunggu{' '}
                  {EMERGENCY_WAIT_SECONDS} detik.
                </p>
              ) : waitRemaining > 0 ? (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#D8BFA3]">
                      Hitung mundur keamanan sedang berjalan...
                    </span>
                    <span
                      data-testid="emergency-wait-seconds"
                      className="font-mono font-semibold tabular-nums text-[#F3EDE3]"
                    >
                      {waitRemaining} detik
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-1 w-full overflow-hidden rounded-full bg-[#2B251E]"
                  >
                    <div
                      className="h-full rounded-full bg-[#C8935B] transition-transform duration-300 origin-left"
                      style={{
                        transform: `scaleX(${
                          (EMERGENCY_WAIT_SECONDS - waitRemaining) /
                          EMERGENCY_WAIT_SECONDS
                        })`,
                      }}
                    />
                  </div>
                </>
              ) : (
                <p className="text-xs font-medium text-[#7BBF88]">
                  Waktu tunggu selesai. Tombol buka darurat sudah aktif (memberikan jeda 5 menit).
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end pt-1">
              <button
                type="button"
                onClick={handleCancelEmergency}
                className="h-10 rounded-lg border border-[#3E352B] bg-transparent px-4 text-xs font-medium text-[#D6CABD] whitespace-nowrap transition-colors hover:bg-[#26201A]"
              >
                Kembali ke Layar Kunci
              </button>
              <button
                type="button"
                disabled={!evaluation.canUnlock}
                onClick={() => onEmergencyUnlock(reason.trim())}
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition-colors ${
                  evaluation.canUnlock
                    ? 'bg-[#C8935B] text-[#171411] hover:bg-[#D5A36E]'
                    : 'cursor-not-allowed bg-[#2B251F] text-[#7A6E60]'
                }`}
              >
                <Unlock aria-hidden="true" className="h-3.5 w-3.5" />
                <span>
                  {evaluation.canUnlock
                    ? 'Buka Kunci (Jeda 5 Menit)'
                    : evaluation.meetsLength
                      ? `Tunggu ${waitRemaining} detik...`
                      : 'Buka Kunci (Belum Memenuhi Syarat)'}
                </span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Subtle bottom emergency trigger */}
      <footer className="mx-auto flex w-full max-w-3xl items-center justify-center">
        {!showEmergency ? (
          <button
            type="button"
            onClick={() => setShowEmergency(true)}
            className="rounded-lg px-3.5 py-2 text-xs text-[#9C8F7F] underline-offset-4 transition-colors hover:bg-[#1F1B16] hover:text-[#E5DBD0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8935B]"
          >
            Akses Darurat
          </button>
        ) : (
          <p className="text-[11px] text-[#786C5F]">
            Penguncian otomatis akan kembali aktif setelah jeda darurat 5 menit berakhir.
          </p>
        )}
      </footer>
    </div>
  );
}
