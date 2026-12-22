import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Home,
  Plus,
  Send,
  Trash2,
  Tv,
  Undo2,
  Volume2,
  VolumeX,
  Volume1,
} from 'lucide-react';
import {
  ApkCategory,
  ApkLink,
  formatCodeSpaced,
  isDirectApkUrl,
  isValidHttpsUrl,
  LIMITS,
  RemoteAction,
  RemoteAppChoice,
  TvProfile,
  TvRoomDoc,
} from '../types/kinbeam';
import { ApkInput, ProfileInput } from '../lib/kinbeamService';
import { BookmarksBar } from './BookmarksBar';

const DEFAULT_LOGO = '/assets/aistudio/download_1968eebe.jpg';
const CUSTOM_LOGO_KEY = 'kinbeam_custom_logo_v1';

interface PcSideViewProps {
  userEmail: string | null;
  profile: TvProfile | null;
  activeRoom: TvRoomDoc | null;
  apks: ApkLink[];
  onAddApk: (input: ApkInput) => Promise<void>;
  onDeleteApk: (apkId: string, shortCode: string) => Promise<void>;
  onCreateRoom: (input: ProfileInput) => Promise<void>;
  onPushApk: (apk: ApkLink, message: string) => Promise<void>;
  onSaveMessage: (message: string) => Promise<void>;
  onSendRemote: (action: RemoteAction) => Promise<void>;
  onOpenTvView: (code?: string) => void;
  onSignOut: () => void;
}

export function PcSideView({
  userEmail,
  profile,
  activeRoom,
  apks,
  onAddApk,
  onDeleteApk,
  onCreateRoom,
  onPushApk,
  onSaveMessage,
  onSendRemote,
  onOpenTvView,
  onSignOut,
}: PcSideViewProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [message, setMessage] = useState(
    activeRoom?.caregiverMessage || 'Hi Mom! Press OK on Download & Install.',
  );
  const [busy, setBusy] = useState(false);
  const [sendingRemote, setSendingRemote] = useState(false);
  const [lastRemoteLabel, setLastRemoteLabel] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [customLogo, setCustomLogo] = useState<string | null>(() => {
    try {
      const saved = window.localStorage.getItem(CUSTOM_LOGO_KEY);
      return saved && saved.startsWith('data:image/') ? saved : null;
    } catch {
      return null;
    }
  });
  const apkSectionRef = useRef<HTMLElement | null>(null);
  const activeLogoSrc = customLogo || DEFAULT_LOGO;

  function handleUploadLogo(file: File) {
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'err', text: 'Please pick an image file (PNG, JPG, or WebP).' });
      return;
    }
    if (file.size > 1_500_000) {
      setNotice({ type: 'err', text: 'Logo image is too large. Please pick a file under 1.5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:image/')) return;
      try {
        window.localStorage.setItem(CUSTOM_LOGO_KEY, result);
        setCustomLogo(result);
        setNotice({ type: 'ok', text: 'Updated your logo on this page.' });
      } catch {
        setNotice({ type: 'err', text: 'Could not save logo — try a smaller image file.' });
      }
    };
    reader.readAsDataURL(file);
  }

  function handleResetLogo() {
    try {
      window.localStorage.removeItem(CUSTOM_LOGO_KEY);
    } catch {
      // Ignore storage errors.
    }
    setCustomLogo(null);
    setNotice({ type: 'ok', text: 'Restored default Global Com Link logo.' });
  }

  function handleUseBookmarkApk(bmTitle: string, bmUrl: string) {
    setTitle(bmTitle);
    setUrl(bmUrl);
    setShowAddForm(true);
    setNotice({ type: 'ok', text: `Loaded "${bmTitle}" below — click Save APK Link to queue it.` });
    window.setTimeout(() => {
      apkSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  useEffect(() => {
    if (activeRoom?.caregiverMessage !== undefined) {
      setMessage(activeRoom.caregiverMessage);
    }
  }, [activeRoom?.caregiverMessage]);

  function copy(key: string, value: string) {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  }

  async function pasteUrl() {
    setNotice(null);
    if (!navigator.clipboard?.readText) {
      setNotice({
        type: 'err',
        text: 'Browser blocked automatic paste. Click inside the link box and press Ctrl+V.',
      });
      return;
    }
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setNotice({ type: 'err', text: 'Clipboard is empty. Copy an APK link first.' });
        return;
      }
      setUrl(text);
      setNotice({ type: 'ok', text: 'Pasted link from clipboard.' });
    } catch {
      setNotice({
        type: 'err',
        text: 'Browser blocked automatic paste. Click inside the link box and press Ctrl+V.',
      });
    }
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (!title.trim()) {
      setNotice({ type: 'err', text: 'Enter an app name.' });
      return;
    }
    if (!isValidHttpsUrl(url)) {
      setNotice({
        type: 'err',
        text: 'Link must start with https:// and contain no spaces.',
      });
      return;
    }
    setBusy(true);
    try {
      await onAddApk({
        title: title.trim(),
        packageName: '',
        category: ApkCategory.UTILITY,
        version: 'APK',
        url: url.trim(),
        plainNote: note.trim(),
        installTip: 'Press OK on Install after downloading.',
        verifiedSource: 'Added on PC Side',
        pinned: false,
      });
      setTitle('');
      setUrl('');
      setNote('');
      setShowAddForm(false);
      setNotice({ type: 'ok', text: 'Saved. Click Send to TV to push it across networks.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save app link.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRoom() {
    setBusy(true);
    setNotice(null);
    try {
      await onCreateRoom({
        label: "Mom's TV",
        deviceModel: 'Fire TV / Google TV',
        locationLabel: '',
        remoteApp: RemoteAppChoice.OTHER,
        remoteId: '',
        tailscaleAddress: '',
        caregiverNotes: '',
      });
      setNotice({
        type: 'ok',
        text: 'Created Mom’s 6-digit TV code. Type it once in the Global Com Link APK.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not create TV code.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handlePush(apk: ApkLink) {
    setBusy(true);
    setNotice(null);
    try {
      await onPushApk(
        apk,
        message.trim() || `Hi Mom! Press OK on Download & Install for ${apk.title}.`,
      );
      setNotice({
        type: 'ok',
        text: `Sent "${apk.title}" to Mom’s TV over the internet.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send to TV.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveMsg() {
    setBusy(true);
    setNotice(null);
    try {
      await onSaveMessage(message.trim());
      setNotice({ type: 'ok', text: 'Updated note on Mom’s TV.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update note.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemote(action: RemoteAction, label: string) {
    if (!profile) return;
    setSendingRemote(true);
    setLastRemoteLabel('');
    try {
      await onSendRemote(action);
      setLastRemoteLabel(`Sent ${label} across networks`);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send remote button.',
      });
    } finally {
      setSendingRemote(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#111827] flex flex-col">
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E6EC]">
        <div className="max-w-[960px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <img
              src={activeLogoSrc}
              alt="Global Com Link logo"
              className="h-9 w-auto rounded-lg bg-black object-contain px-1 border border-[#E2E6EC]"
            />
            <span className="font-display text-xl font-bold tracking-tight">Global Com Link</span>
          </div>

          <button
            type="button"
            onClick={() => onOpenTvView(profile?.roomCode)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Tv className="w-4 h-4" />
            <span>Open TV Side</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[960px] w-full mx-auto px-6 py-8 sm:py-10 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#111827]">
            Control &amp; send APKs across different networks
          </h1>
          <p className="text-base text-[#4B5563] mt-1">
            No RustDesk, AnyDesk, or TeamViewer needed. Everything goes through our own{' '}
            <strong>Global Com Link</strong> APK over the internet.
          </p>
        </div>

        {notice && (
          <div
            role={notice.type === 'err' ? 'alert' : 'status'}
            className={`px-4 py-3 text-sm rounded-lg border ${
              notice.type === 'err'
                ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                : 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
            }`}
          >
            {notice.text}
          </div>
        )}

        <BookmarksBar
          logoSrc={activeLogoSrc}
          hasCustomLogo={Boolean(customLogo)}
          onUploadLogo={handleUploadLogo}
          onResetLogo={handleResetLogo}
          onUseApkLink={handleUseBookmarkApk}
          onNotify={(type, text) => setNotice({ type, text })}
        />

        {/* Step 1: Mom's 6-digit code + Cross-Network Remote */}
        <section className="bg-white border border-[#E2E6EC] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#111827]">
                1. Mom’s TV connection &amp; remote control
              </h2>
              <p className="text-sm text-[#4B5563] mt-0.5">
                Type this 6-digit code once inside the <strong>Global Com Link</strong> APK. Works
                across different Wi-Fi networks and different states.
              </p>
            </div>

            {profile ? (
              <div className="flex items-center gap-2">
                <span className="font-mono text-2xl sm:text-3xl font-bold text-[#1D4ED8] tabular-nums tracking-[0.12em]">
                  {formatCodeSpaced(profile.roomCode)}
                </span>
                <button
                  type="button"
                  onClick={() => copy('room', profile.roomCode)}
                  aria-label="Copy Mom's TV code"
                  className="p-2.5 text-[#4B5563] hover:text-[#1D4ED8] bg-[#F3F4F6] rounded-lg cursor-pointer"
                >
                  {copiedKey === 'room' ? (
                    <Check className="w-4 h-4 text-[#15803D]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={busy}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                Create 6-Digit TV Code
              </button>
            )}
          </div>

          {profile && (
            <div className="grid md:grid-cols-12 gap-6 pt-5 border-t border-[#E2E6EC] items-start">
              {/* Remote Pad */}
              <div className="md:col-span-5 space-y-3">
                <p className="text-xs font-semibold text-[#374151]">
                  Live remote buttons (requires Global Com Link APK + Remote Control ON)
                </p>

                <div className="bg-[#0F172A] rounded-2xl p-4 space-y-3 text-white">
                  <div className="grid grid-cols-3 gap-2">
                    <div />
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.UP, 'Up')}
                      className="h-12 flex items-center justify-center bg-[#1E293B] hover:bg-[#334155] rounded-xl cursor-pointer disabled:opacity-50"
                      aria-label="Up"
                    >
                      <ArrowUp className="w-5 h-5" />
                    </button>
                    <div />

                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.LEFT, 'Left')}
                      className="h-12 flex items-center justify-center bg-[#1E293B] hover:bg-[#334155] rounded-xl cursor-pointer disabled:opacity-50"
                      aria-label="Left"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.OK, 'OK')}
                      className="h-12 text-sm font-bold bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.RIGHT, 'Right')}
                      className="h-12 flex items-center justify-center bg-[#1E293B] hover:bg-[#334155] rounded-xl cursor-pointer disabled:opacity-50"
                      aria-label="Right"
                    >
                      <ArrowRight className="w-5 h-5" />
                    </button>

                    <div />
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.DOWN, 'Down')}
                      className="h-12 flex items-center justify-center bg-[#1E293B] hover:bg-[#334155] rounded-xl cursor-pointer disabled:opacity-50"
                      aria-label="Down"
                    >
                      <ArrowDown className="w-5 h-5" />
                    </button>
                    <div />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.BACK, 'Back')}
                      className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-[#1E293B] hover:bg-[#334155] rounded-lg cursor-pointer"
                    >
                      <Undo2 className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.HOME, 'Home')}
                      className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-[#1E293B] hover:bg-[#334155] rounded-lg cursor-pointer"
                    >
                      <Home className="w-4 h-4" />
                      <span>Home</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.VOL_DOWN, 'Volume Down')}
                      className="h-10 flex items-center justify-center bg-[#1E293B] hover:bg-[#334155] rounded-lg cursor-pointer"
                      aria-label="Volume down"
                    >
                      <Volume1 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.MUTE, 'Mute')}
                      className="h-10 flex items-center justify-center bg-[#1E293B] hover:bg-[#334155] rounded-lg cursor-pointer"
                      aria-label="Mute"
                    >
                      <VolumeX className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() => handleRemote(RemoteAction.VOL_UP, 'Volume Up')}
                      className="h-10 flex items-center justify-center bg-[#1E293B] hover:bg-[#334155] rounded-lg cursor-pointer"
                      aria-label="Volume up"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  {activeRoom?.activeUrl && (
                    <button
                      type="button"
                      disabled={sendingRemote}
                      onClick={() =>
                        handleRemote(RemoteAction.OPEN_APK, 'Start APK Download on TV')
                      }
                      className="w-full h-11 inline-flex items-center justify-center gap-2 text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] rounded-lg cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Start APK Download on TV</span>
                    </button>
                  )}
                </div>

                {lastRemoteLabel && (
                  <p className="text-xs text-[#15803D] font-medium" role="status">
                    {lastRemoteLabel}
                  </p>
                )}
              </div>

              {/* Message to TV */}
              <div className="md:col-span-7 space-y-3">
                <label
                  htmlFor="tv-note-simple"
                  className="block text-xs font-semibold text-[#374151]"
                >
                  Big note shown on Mom’s TV screen
                </label>
                <textarea
                  id="tv-note-simple"
                  rows={3}
                  maxLength={LIMITS.MESSAGE_MAX}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Hi Mom! Press OK on Download & Install."
                  className="w-full px-4 py-3 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:bg-white resize-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#6B7280]">
                    Currently queued:{' '}
                    <strong className="text-[#111827]">
                      {activeRoom?.activeTitle || 'None'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveMsg}
                    disabled={busy}
                    className="px-4 py-2 text-sm font-semibold text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    Update Note
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Step 2: Send any real .apk across networks */}
        <section
          ref={apkSectionRef}
          className="bg-white border border-[#E2E6EC] rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#111827]">
                2. Send an APK file to Mom’s TV
              </h2>
              <p className="text-sm text-[#4B5563] mt-0.5">
                Paste any direct HTTPS <span className="font-mono">.apk</span> link. The{' '}
                <strong>Global Com Link</strong> APK downloads and opens the installer automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'Close' : 'Add APK Link'}</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAdd}
              className="bg-[#F9FAFB] border border-[#E2E6EC] rounded-xl p-5 space-y-4"
            >
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="simple-title"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    App name
                  </label>
                  <input
                    id="simple-title"
                    type="text"
                    required
                    maxLength={LIMITS.TITLE_MAX}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. My App APK"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="simple-url"
                    className="block text-xs font-medium text-[#374151] mb-1"
                  >
                    Direct HTTPS .apk link
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="simple-url"
                      type="url"
                      required
                      maxLength={LIMITS.URL_MAX}
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://example.com/app.apk"
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-mono bg-white border border-[#D1D5DB] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={pasteUrl}
                      title="Paste link from clipboard"
                      aria-label="Paste link from clipboard"
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-[#111827] bg-white hover:bg-[#F3F4F6] border border-[#D1D5DB] rounded-lg cursor-pointer shrink-0"
                    >
                      <ClipboardPaste className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Paste</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copy('form-url', url)}
                      disabled={!url}
                      title="Copy link"
                      aria-label="Copy link"
                      className="p-2.5 text-[#4B5563] hover:text-[#1D4ED8] bg-white hover:bg-[#F3F4F6] border border-[#D1D5DB] rounded-lg cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {copiedKey === 'form-url' ? (
                        <Check className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <label
                  htmlFor="simple-note"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Short note (optional)
                </label>
                <input
                  id="simple-note"
                  type="text"
                  maxLength={LIMITS.PLAIN_NOTE_MAX}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Press OK on Install."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 text-sm text-[#4B5563] hover:text-[#111827] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save APK Link'}
                </button>
              </div>
            </form>
          )}

          {apks.length === 0 ? (
            <div className="py-8 px-4 text-center border border-dashed border-[#D1D5DB] rounded-xl">
              <p className="text-sm text-[#4B5563]">
                No custom APK links saved yet. Click <strong>Add APK Link</strong> above when
                you have a <span className="font-mono">.apk</span> file URL to send to Mom’s TV.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E6EC]">
              {apks.map((apk) => {
                const isSent = activeRoom?.activeCode === apk.shortCode;
                const directApk = isDirectApkUrl(apk.url);
                const confirming = confirmDeleteId === apk.id;
                return (
                  <div
                    key={apk.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-mono text-lg font-bold text-[#1D4ED8] tabular-nums tracking-wider">
                          {formatCodeSpaced(apk.shortCode)}
                        </span>
                        <span className="text-base font-semibold text-[#111827]">
                          {apk.title}
                        </span>
                        {isSent && (
                          <span className="text-xs font-semibold text-[#15803D]">
                            Sent to TV
                          </span>
                        )}
                      </div>
                      <p className="text-xs mt-1">
                        {directApk ? (
                          <span className="text-[#15803D] font-medium">Direct .apk file</span>
                        ) : (
                          <span className="text-[#B45309] font-medium">
                            Web page (not a .apk file — remove this old link)
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => copy(`code-${apk.id}`, apk.shortCode)}
                        title="Copy 6-digit code"
                        aria-label={`Copy code for ${apk.title}`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === `code-${apk.id}` ? (
                          <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>Copy code</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copy(`url-${apk.id}`, apk.url)}
                        title="Copy APK link"
                        aria-label={`Copy link for ${apk.title}`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {copiedKey === `url-${apk.id}` ? (
                          <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>Copy link</span>
                      </button>
                      {profile && (
                        <button
                          type="button"
                          onClick={() => handlePush(apk)}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send to TV</span>
                        </button>
                      )}
                      {confirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteApk(apk.id, apk.shortCode);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#B91C1C] rounded-md cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 text-xs text-[#4B5563] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(apk.id)}
                          aria-label={`Delete ${apk.title}`}
                          className="p-2 text-[#6B7280] hover:text-[#B91C1C] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 3: Build Our Real Global Com Link APK (Honest + Actionable) */}
        <section className="bg-white border border-[#E2E6EC] rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#111827]">
            3. Download our new Global Com Link APK (Fire TV 4K &amp; Google TV)
          </h2>
          <p className="text-sm text-[#4B5563] leading-relaxed">
            This web preview does not have the Android compiler installed, so the full native{' '}
            <strong>Global Com Link</strong> Android source code (<span className="font-mono">android-app/</span>)
            and automatic cloud builder (<span className="font-mono">.github/workflows/build-apk.yml</span>)
            are included right inside this project. It works across <strong>different networks</strong>{' '}
            using your Firebase database over HTTPS—no Google Play Store, no same Wi-Fi, no VPN.
          </p>

          <ol className="list-decimal list-inside space-y-2 text-sm text-[#111827] leading-relaxed">
            <li>
              Click the <strong>GitHub</strong> button in AI Studio to push this project to your
              GitHub account.
            </li>
            <li>
              Open your repo on GitHub → click the <strong>Actions</strong> tab → run{' '}
              <strong>Build KinBeam TV APK</strong> → download the compiled{' '}
              <strong>KinBeam-TV-APK</strong> (<span className="font-mono">app-debug.apk</span>).
            </li>
            <li>
              Install that one APK on Mom’s Fire TV 4K or Google TV using{' '}
              <strong>Downloader</strong> (only once!). Open it, type her 6-digit code above,
              and tap <strong>Enable Remote Button Control</strong>.
            </li>
          </ol>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs text-[#6B7280]">
          <span>Signed in as {userEmail || 'Caregiver'}</span>
          <button
            type="button"
            onClick={onSignOut}
            className="text-[#4B5563] hover:text-[#111827] underline underline-offset-2 cursor-pointer"
          >
            Sign out
          </button>
        </footer>
      </main>
    </div>
  );
}
