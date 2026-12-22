import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Delete,
  Download,
  RefreshCw,
  Tv,
  AlertCircle,
} from 'lucide-react';
import {
  formatCodeSpaced,
  isValidHttpsUrl,
  isValidSixDigitCode,
  ShortCodeDoc,
  TvRoomDoc,
} from '../types/kinbeam';
import { lookupShortCode, lookupTvRoom } from '../lib/kinbeamService';

interface TvReceiverViewProps {
  initialRoomCode?: string;
  initialShortCode?: string;
  onExit: () => void;
}

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function TvReceiverView({
  initialRoomCode = '',
  initialShortCode = '',
  onExit,
}: TvReceiverViewProps) {
  const startCode = (initialRoomCode || initialShortCode).replace(/\D/g, '').slice(0, 6);
  const [digits, setDigits] = useState(startCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [foundApk, setFoundApk] = useState<ShortCodeDoc | null>(null);
  const [foundRoom, setFoundRoom] = useState<TvRoomDoc | null>(null);

  const runSmartLookup = useCallback(async (rawCode: string) => {
    const cleaned = rawCode.replace(/\D/g, '').slice(0, 6);
    if (!isValidSixDigitCode(cleaned)) {
      setError('Please enter all 6 numbers.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      // Automatically check both app download codes and live TV room codes.
      const apk = await lookupShortCode(cleaned);
      if (apk) {
        setFoundRoom(null);
        setFoundApk(apk);
        return;
      }
      const room = await lookupTvRoom(cleaned);
      if (room) {
        setFoundApk(null);
        setFoundRoom(room);
        return;
      }
      setFoundApk(null);
      setFoundRoom(null);
      setError('Code not found. Check the 6 numbers and try again.');
    } catch {
      setError('Could not connect. Check the TV Wi-Fi and press Go again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isValidSixDigitCode(startCode)) {
      void runSmartLookup(startCode);
    }
  }, [startCode, runSmartLookup]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (foundApk || foundRoom) return;
      if (e.key >= '0' && e.key <= '9') {
        setDigits((prev) => (prev.length < 6 ? prev + e.key : prev));
        setError('');
      } else if (e.key === 'Backspace') {
        setDigits((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && digits.length === 6) {
        void runSmartLookup(digits);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [digits, foundApk, foundRoom, runSmartLookup]);

  function pressDigit(d: string) {
    setError('');
    setDigits((prev) => (prev.length < 6 ? prev + d : prev));
  }

  function resetSearch() {
    setFoundApk(null);
    setFoundRoom(null);
    setError('');
  }

  return (
    <div className="tv-surface min-h-screen bg-[#0F172A] text-white flex flex-col">
      <header className="px-6 sm:px-10 py-5 flex items-center justify-between gap-6 border-b border-white/10">
        <div className="flex items-center gap-3">
          <Tv className="w-7 h-7 text-[#38BDF8]" />
          <span className="font-display text-2xl font-bold tracking-tight whitespace-nowrap">
            TV Side
          </span>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-base font-medium text-white bg-white/10 hover:bg-white/20 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back</span>
        </button>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-10 flex flex-col justify-center">
        {/* Result: Direct App Download */}
        {foundApk && (
          <section className="bg-[#1E293B] border border-white/15 rounded-3xl p-8 sm:p-12 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="font-mono text-2xl font-bold text-[#38BDF8] tabular-nums tracking-[0.14em]">
                {formatCodeSpaced(foundApk.code)}
              </p>
              <button
                type="button"
                onClick={resetSearch}
                className="px-5 py-3 text-base font-medium text-white bg-white/10 hover:bg-white/20 rounded-xl cursor-pointer"
              >
                New Code
              </button>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-4xl sm:text-5xl font-bold leading-tight [text-wrap:balance]">
                {foundApk.title}
              </h1>
              {foundApk.plainNote && (
                <p className="text-xl sm:text-2xl text-slate-200 leading-relaxed max-w-3xl">
                  {foundApk.plainNote}
                </p>
              )}
            </div>

            {isValidHttpsUrl(foundApk.url) ? (
              <div className="space-y-4">
                <a
                  href={foundApk.url}
                  download={foundApk.url.toLowerCase().endsWith('.apk') ? '' : undefined}
                  target={foundApk.url.toLowerCase().endsWith('.apk') ? undefined : '_blank'}
                  rel={foundApk.url.toLowerCase().endsWith('.apk') ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center justify-center gap-3 w-full sm:w-auto px-12 py-6 text-2xl font-bold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-2xl transition-colors"
                >
                  <Download className="w-7 h-7" />
                  <span>{foundApk.url.toLowerCase().endsWith('.apk') ? 'Download APK' : 'Open Link'}</span>
                </a>
                <p className="text-sm font-mono text-slate-400 break-all max-w-3xl">
                  {foundApk.url}
                </p>
              </div>
            ) : (
              <p className="text-xl text-amber-300">
                Link is missing. Ask your family to check it on the PC Side.
              </p>
            )}

            <p className="text-xl text-slate-200 pt-6 border-t border-white/15">
              {foundApk.installTip || 'After downloading, press OK on Install.'}
            </p>
          </section>
        )}

        {/* Result: Live TV Room */}
        {foundRoom && (
          <section className="bg-[#1E293B] border border-white/15 rounded-3xl p-8 sm:p-12 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="font-mono text-2xl font-bold text-[#38BDF8] tabular-nums tracking-[0.14em]">
                {formatCodeSpaced(foundRoom.roomCode)}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void runSmartLookup(foundRoom.roomCode)}
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-5 py-3 text-lg font-semibold text-white bg-white/10 hover:bg-white/20 rounded-xl cursor-pointer"
                >
                  <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={resetSearch}
                  className="px-5 py-3 text-lg font-medium text-white bg-white/10 hover:bg-white/20 rounded-xl cursor-pointer"
                >
                  New Code
                </button>
              </div>
            </div>

            {foundRoom.caregiverMessage && (
              <p className="text-2xl sm:text-3xl font-medium text-white leading-snug bg-[#0F172A]/70 border border-white/10 rounded-2xl p-6">
                “{foundRoom.caregiverMessage}”
              </p>
            )}

            {foundRoom.activeCode && isValidHttpsUrl(foundRoom.activeUrl) ? (
              <div className="space-y-6">
                <h1 className="font-display text-4xl sm:text-5xl font-bold text-white">
                  {foundRoom.activeTitle}
                </h1>
                <a
                  href={foundRoom.activeUrl}
                  download={foundRoom.activeUrl.toLowerCase().endsWith('.apk') ? '' : undefined}
                  target={foundRoom.activeUrl.toLowerCase().endsWith('.apk') ? undefined : '_blank'}
                  rel={foundRoom.activeUrl.toLowerCase().endsWith('.apk') ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center justify-center gap-3 w-full sm:w-auto px-12 py-6 text-2xl font-bold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-2xl transition-colors"
                >
                  <Download className="w-7 h-7" />
                  <span>{foundRoom.activeUrl.toLowerCase().endsWith('.apk') ? 'Download APK' : 'Open Link'}</span>
                </a>
                {foundRoom.activeTip && (
                  <p className="text-xl text-slate-200">{foundRoom.activeTip}</p>
                )}
              </div>
            ) : (
              <p className="text-2xl text-slate-300">
                Nothing waiting right now. Press Refresh when your family sends an app.
              </p>
            )}
          </section>
        )}

        {/* Single Simple Keypad */}
        {!foundApk && !foundRoom && (
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <section className="lg:col-span-6 space-y-6">
              <h1 className="font-display text-4xl sm:text-5xl font-bold leading-tight [text-wrap:balance]">
                Type the 6-digit code
              </h1>
              <p className="text-xl text-slate-300 leading-relaxed max-w-md">
                Press the numbers with your TV remote, then press Go.
              </p>

              <div
                aria-live="polite"
                className="bg-[#1E293B] border-2 border-white/20 rounded-2xl px-6 py-7 text-center"
              >
                <p className="font-mono text-5xl sm:text-6xl font-bold tracking-[0.22em] tabular-nums text-white min-h-[1.15em]">
                  {digits.length > 0 ? formatCodeSpaced(digits) : '— — —'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-3 text-lg text-amber-200 bg-amber-950/50 border border-amber-500/40 rounded-xl p-4"
                >
                  <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </section>

            <section className="lg:col-span-6 bg-[#1E293B] border border-white/15 rounded-3xl p-6 sm:p-8">
              <div className="grid grid-cols-3 gap-3.5">
                {KEYPAD.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => pressDigit(num)}
                    className="h-20 text-3xl font-mono font-bold text-white bg-[#0F172A] hover:bg-[#334155] border border-white/10 rounded-2xl transition-colors cursor-pointer tabular-nums"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setDigits('');
                    setError('');
                  }}
                  className="h-20 text-lg font-semibold text-slate-200 bg-[#0F172A] hover:bg-[#334155] border border-white/10 rounded-2xl transition-colors cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => pressDigit('0')}
                  className="h-20 text-3xl font-mono font-bold text-white bg-[#0F172A] hover:bg-[#334155] border border-white/10 rounded-2xl transition-colors cursor-pointer tabular-nums"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDigits((prev) => prev.slice(0, -1));
                    setError('');
                  }}
                  aria-label="Erase one number"
                  className="h-20 flex items-center justify-center text-slate-200 bg-[#0F172A] hover:bg-[#334155] border border-white/10 rounded-2xl transition-colors cursor-pointer"
                >
                  <Delete className="w-7 h-7" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => void runSmartLookup(digits)}
                disabled={digits.length !== 6 || loading}
                className="mt-4 w-full h-20 text-2xl font-bold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-700 disabled:text-slate-400 rounded-2xl transition-colors cursor-pointer"
              >
                {loading ? 'Loading...' : 'Go'}
              </button>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
