import { useState } from 'react';
import { Monitor, Tv, ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

interface AuthWelcomeProps {
  onOpenTvView: () => void;
}

export function AuthWelcome({ onOpenTvView }: AuthWelcomeProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');

  async function handlePcStart() {
    setError('');
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was canceled.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in window closed. Click again when ready.');
      } else {
        setError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="bg-white border-b border-[#E2E6EC]">
        <div className="max-w-[1040px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 whitespace-nowrap">
            <img
              src="/assets/aistudio/download_1968eebe.jpg"
              alt="Global Com Link logo"
              className="h-9 w-auto rounded-lg bg-black object-contain px-1"
            />
            <span className="font-display text-xl font-bold tracking-tight text-[#111827]">
              Global Com Link
            </span>
          </div>
          <span className="text-sm text-[#6B7280] whitespace-nowrap">
            PC to Fire TV &amp; Google TV
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-6 py-12 lg:py-20 flex flex-col justify-center">
        <div className="text-center max-w-xl mx-auto mb-10">
          <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-bold tracking-tight text-[#111827] leading-[1.1] [text-wrap:balance] mb-3">
            Which screen are you on?
          </h1>
          <p className="text-base sm:text-lg text-[#4B5563]">
            Pick your side to send an app from your computer to Mom’s Google TV.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          {/* PC Side */}
          <button
            type="button"
            onClick={handlePcStart}
            disabled={signingIn}
            className="text-left bg-white border-2 border-[#E2E6EC] hover:border-[#1D4ED8] rounded-2xl p-8 sm:p-10 flex flex-col justify-between transition-colors cursor-pointer disabled:opacity-60 group"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mb-6">
                <Monitor className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-[#1D4ED8] mb-1">For you</p>
              <h2 className="font-display text-3xl font-bold text-[#111827] mb-3">
                PC Side
              </h2>
              <p className="text-base text-[#4B5563] leading-relaxed mb-8">
                Sign in with Google, add an app link, and get a simple 6-digit code to read
                to Mom.
              </p>
            </div>

            <span className="inline-flex items-center justify-center gap-2 w-full px-6 py-4 text-base font-semibold text-white bg-[#1D4ED8] group-hover:bg-[#1E40AF] rounded-xl transition-colors">
              <span>{signingIn ? 'Opening Google Sign-In...' : 'Open PC Side'}</span>
              <ArrowRight className="w-5 h-5" />
            </span>
          </button>

          {/* TV Side */}
          <button
            type="button"
            onClick={onOpenTvView}
            className="text-left bg-[#0F172A] border-2 border-[#0F172A] hover:border-[#38BDF8] rounded-2xl p-8 sm:p-10 flex flex-col justify-between transition-colors cursor-pointer group"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-[#1E293B] text-[#38BDF8] flex items-center justify-center mb-6">
                <Tv className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-[#38BDF8] mb-1">For Mom</p>
              <h2 className="font-display text-3xl font-bold text-white mb-3">
                TV Side
              </h2>
              <p className="text-base text-slate-300 leading-relaxed mb-8">
                No sign-in needed. Type the 6-digit code with the TV remote and press the big
                Download button.
              </p>
            </div>

            <span className="inline-flex items-center justify-center gap-2 w-full px-6 py-4 text-base font-semibold text-white bg-[#2563EB] group-hover:bg-[#1D4ED8] rounded-xl transition-colors">
              <span>Open TV Side</span>
              <ArrowRight className="w-5 h-5" />
            </span>
          </button>
        </div>

        {error && (
          <p role="alert" className="text-center text-sm text-[#B91C1C] mt-6">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}
