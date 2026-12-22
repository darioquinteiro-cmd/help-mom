import { FormEvent, useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  ImagePlus,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { isDirectApkUrl, isValidHttpsUrl } from '../types/kinbeam';

export interface QuickBookmark {
  id: string;
  title: string;
  url: string;
  note: string;
  isDefault?: boolean;
}

const STORAGE_KEY = 'kinbeam_pc_bookmarks_v1';

const DEFAULT_BOOKMARKS: QuickBookmark[] = [
  {
    id: 'def-releases',
    title: 'GitHub Releases',
    url: 'https://github.com/darioquinteiro-cmd/help-mom/releases',
    note: 'Open in Fire TV Downloader',
    isDefault: true,
  },
  {
    id: 'def-actions',
    title: 'GitHub Actions',
    url: 'https://github.com/darioquinteiro-cmd/help-mom/actions',
    note: 'Download new built APK',
    isDefault: true,
  },
  {
    id: 'def-new-release',
    title: 'Post New Release',
    url: 'https://github.com/darioquinteiro-cmd/help-mom/releases/new',
    note: 'Upload a new app-debug.apk',
    isDefault: true,
  },
  {
    id: 'def-latest-apk',
    title: 'Latest Global Com Link APK',
    url: 'https://github.com/darioquinteiro-cmd/help-mom/releases/latest/download/app-debug.apk',
    note: 'Direct .apk file link',
    isDefault: true,
  },
  {
    id: 'def-shared-app',
    title: 'Global Com Link Shared Page',
    url: 'https://ais-pre-gwcrravfrkuo6wynbi75pe-606689700503.us-west1.run.app',
    note: 'Share or bookmark this web page',
    isDefault: true,
  },
];

function loadBookmarks(): QuickBookmark[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BOOKMARKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_BOOKMARKS;
    return parsed.filter(
      (b): b is QuickBookmark =>
        b &&
        typeof b.id === 'string' &&
        typeof b.title === 'string' &&
        typeof b.url === 'string' &&
        isValidHttpsUrl(b.url),
    );
  } catch {
    return DEFAULT_BOOKMARKS;
  }
}

interface BookmarksBarProps {
  logoSrc: string;
  hasCustomLogo: boolean;
  onUploadLogo: (file: File) => void;
  onResetLogo: () => void;
  onUseApkLink: (title: string, url: string) => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export function BookmarksBar({
  logoSrc,
  hasCustomLogo,
  onUploadLogo,
  onResetLogo,
  onUseApkLink,
  onNotify,
}: BookmarksBarProps) {
  const [bookmarks, setBookmarks] = useState<QuickBookmark[]>(() => loadBookmarks());
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage quota issues.
    }
  }, [bookmarks]);

  function copyLink(id: string, value: string) {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  }

  async function pasteBookmarkUrl() {
    if (!navigator.clipboard?.readText) {
      onNotify('err', 'Browser blocked automatic paste. Click inside the link box and press Ctrl+V.');
      return;
    }
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        onNotify('err', 'Clipboard is empty. Copy a link first.');
        return;
      }
      setUrl(text);
      onNotify('ok', 'Pasted link from clipboard.');
    } catch {
      onNotify('err', 'Browser blocked automatic paste. Click inside the link box and press Ctrl+V.');
    }
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanUrl = url.trim();
    if (!cleanTitle) {
      onNotify('err', 'Enter a name for the bookmark.');
      return;
    }
    if (!isValidHttpsUrl(cleanUrl)) {
      onNotify('err', 'Bookmark link must start with https:// and have no spaces.');
      return;
    }
    const next: QuickBookmark = {
      id: `bm-${Date.now()}`,
      title: cleanTitle,
      url: cleanUrl,
      note: note.trim(),
    };
    setBookmarks((prev) => [...prev, next]);
    setTitle('');
    setUrl('');
    setNote('');
    setShowAdd(false);
    onNotify('ok', `Saved bookmark "${cleanTitle}".`);
  }

  function removeBookmark(id: string) {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }

  function restoreDefaults() {
    setBookmarks((prev) => {
      const existingIds = new Set(prev.map((b) => b.id));
      const missing = DEFAULT_BOOKMARKS.filter((d) => !existingIds.has(d.id));
      return [...missing, ...prev];
    });
    onNotify('ok', 'Restored default Global Com Link bookmarks.');
  }

  const hasMissingDefault = DEFAULT_BOOKMARKS.some(
    (def) => !bookmarks.some((b) => b.id === def.id),
  );

  return (
    <section className="bg-white border border-[#E2E6EC] rounded-2xl p-6 sm:p-8 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src={logoSrc}
            alt="Global Com Link logo"
            className="h-12 w-24 rounded-xl bg-black object-contain p-0.5 border border-[#E2E6EC] shrink-0"
          />
          <div>
            <h2 className="font-display text-xl font-semibold text-[#111827] flex items-center gap-1.5">
              <Bookmark className="w-4 h-4 text-[#1D4ED8]" />
              <span>Quick Bookmarks</span>
            </h2>
            <p className="text-sm text-[#4B5563] mt-0.5">
              One-click links for everything you use and post—press <strong>Ctrl+D</strong> to
              bookmark this page in your browser.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-lg cursor-pointer whitespace-nowrap">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>{hasCustomLogo ? 'Change logo' : 'Upload my logo'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadLogo(file);
                e.target.value = '';
              }}
            />
          </label>
          {hasCustomLogo && (
            <button
              type="button"
              onClick={onResetLogo}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#4B5563] hover:text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Reset logo
            </button>
          )}
          {hasMissingDefault && (
            <button
              type="button"
              onClick={restoreDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4B5563] hover:text-[#111827] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore defaults</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showAdd ? 'Close' : 'Add Bookmark'}</span>
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleSave}
          className="bg-[#F9FAFB] border border-[#E2E6EC] rounded-xl p-4 space-y-3"
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="bm-title"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Bookmark name
              </label>
              <input
                id="bm-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. My APK Site"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label
                htmlFor="bm-note"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                Short note (optional)
              </label>
              <input
                id="bm-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Where I grab apps"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D1D5DB] rounded-lg"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="bm-url"
              className="block text-xs font-medium text-[#374151] mb-1"
            >
              Website or .apk link
            </label>
            <div className="flex items-center gap-2">
              <input
                id="bm-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
                className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white border border-[#D1D5DB] rounded-lg"
              />
              <button
                type="button"
                onClick={pasteBookmarkUrl}
                title="Paste link from clipboard"
                aria-label="Paste bookmark link"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#111827] bg-white hover:bg-[#F3F4F6] border border-[#D1D5DB] rounded-lg cursor-pointer shrink-0"
              >
                <ClipboardPaste className="w-4 h-4 text-[#1D4ED8]" />
                <span>Paste</span>
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-1.5 text-sm text-[#4B5563] hover:text-[#111827] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              Save Bookmark
            </button>
          </div>
        </form>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {bookmarks.map((bm) => {
          const isApk = isDirectApkUrl(bm.url);
          return (
            <div
              key={bm.id}
              className="border border-[#E2E6EC] rounded-xl p-4 bg-[#F9FAFB] flex flex-col justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <a
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-[#111827] hover:text-[#1D4ED8] hover:underline truncate"
                  >
                    {bm.title}
                  </a>
                  <button
                    type="button"
                    onClick={() => removeBookmark(bm.id)}
                    aria-label={`Remove ${bm.title}`}
                    title="Remove bookmark"
                    className="text-[#9CA3AF] hover:text-[#B91C1C] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {bm.note && <p className="text-xs text-[#6B7280] mt-0.5">{bm.note}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <a
                  href={bm.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open</span>
                </a>
                <button
                  type="button"
                  onClick={() => copyLink(bm.id, bm.url)}
                  title="Copy link"
                  aria-label={`Copy link for ${bm.title}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#374151] bg-white hover:bg-[#F3F4F6] border border-[#D1D5DB] rounded-md cursor-pointer whitespace-nowrap"
                >
                  {copiedId === bm.id ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === bm.id ? 'Copied' : 'Copy'}</span>
                </button>
                {isApk && (
                  <button
                    type="button"
                    onClick={() => onUseApkLink(bm.title, bm.url)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#15803D] bg-[#F0FDF4] hover:bg-[#DCFCE7] border border-[#BBF7D0] rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Use</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
