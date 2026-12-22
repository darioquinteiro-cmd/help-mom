import type { Timestamp } from 'firebase/firestore';

export enum ApkCategory {
  REMOTE = 'remote',
  SIDELOAD = 'sideload',
  LAUNCHER = 'launcher',
  MEDIA = 'media',
  UTILITY = 'utility',
}

export enum RemoteAppChoice {
  RUSTDESK = 'rustdesk',
  ANYDESK = 'anydesk',
  TEAMVIEWER = 'teamviewer',
  OTHER = 'other',
}

export interface SetupChecklist {
  downloaderInstalled: boolean;
  developerEnabled: boolean;
  unknownAppsEnabled: boolean;
  remoteAppInstalled: boolean;
  accessibilityEnabled: boolean;
  unattendedTested: boolean;
  homeScreenPinned: boolean;
}

export interface TvProfile {
  id: string;
  ownerId: string;
  label: string;
  deviceModel: string;
  locationLabel: string;
  roomCode: string;
  remoteApp: RemoteAppChoice;
  remoteId: string;
  tailscaleAddress: string;
  caregiverNotes: string;
  checklist: SetupChecklist;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ApkLink {
  id: string;
  ownerId: string;
  title: string;
  packageName: string;
  category: ApkCategory;
  version: string;
  url: string;
  shortCode: string;
  plainNote: string;
  installTip: string;
  verifiedSource: string;
  pinned: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ShortCodeDoc {
  code: string;
  ownerId: string;
  title: string;
  category: ApkCategory;
  version: string;
  url: string;
  plainNote: string;
  installTip: string;
  verifiedSource: string;
  active: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export enum RemoteAction {
  NONE = 'NONE',
  UP = 'UP',
  DOWN = 'DOWN',
  LEFT = 'LEFT',
  RIGHT = 'RIGHT',
  OK = 'OK',
  BACK = 'BACK',
  HOME = 'HOME',
  VOL_UP = 'VOL_UP',
  VOL_DOWN = 'VOL_DOWN',
  MUTE = 'MUTE',
  OPEN_APK = 'OPEN_APK',
}

export interface RemoteCommand {
  seq: number;
  action: RemoteAction;
  text: string;
}

export interface TvRoomDoc {
  roomCode: string;
  ownerId: string;
  label: string;
  activeCode: string;
  activeTitle: string;
  activeUrl: string;
  activeTip: string;
  caregiverMessage: string;
  remoteCmd?: RemoteCommand;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * Validation constants mirrored verbatim from firebase-blueprint.json and firestore.rules.
 */
export const LIMITS = {
  LABEL_MAX: 60,
  DEVICE_MODEL_MAX: 80,
  LOCATION_MAX: 60,
  REMOTE_ID_MAX: 64,
  TAILSCALE_MAX: 64,
  NOTES_MAX: 800,
  TITLE_MAX: 60,
  PACKAGE_NAME_MAX: 100,
  VERSION_MAX: 24,
  URL_MIN: 10,
  URL_MAX: 400,
  PLAIN_NOTE_MAX: 240,
  INSTALL_TIP_MAX: 240,
  SOURCE_MAX: 60,
  MESSAGE_MAX: 240,
  CODE_LENGTH: 6,
} as const;

export const CODE_PATTERN = /^[0-9]{6}$/;
export const HTTPS_URL_PATTERN = /^https:\/\/[^\s]+$/;

export function isValidHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < LIMITS.URL_MIN || trimmed.length > LIMITS.URL_MAX) {
    return false;
  }
  if (!HTTPS_URL_PATTERN.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidSixDigitCode(raw: string): boolean {
  return CODE_PATTERN.test(raw.trim());
}

export function formatCodeSpaced(code: string): string {
  const digits = code.replace(/\D/g, '').slice(0, 6);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function clampText(raw: string, maxLength: number): string {
  return raw.trim().slice(0, maxLength);
}

export const EMPTY_CHECKLIST: SetupChecklist = {
  downloaderInstalled: false,
  developerEnabled: false,
  unknownAppsEnabled: false,
  remoteAppInstalled: false,
  accessibilityEnabled: false,
  unattendedTested: false,
  homeScreenPinned: false,
};

export const CHECKLIST_META: {
  key: keyof SetupChecklist;
  title: string;
  momPrompt: string;
  detail: string;
}[] = [
  {
    key: 'downloaderInstalled',
    title: 'Install Downloader by AFTVnews',
    momPrompt: 'Hold the microphone button and say "Downloader", then press Install.',
    detail: 'Available directly in the Google Play Store on Google TV. This avoids typing long URLs.',
  },
  {
    key: 'developerEnabled',
    title: 'Turn on Developer Options',
    momPrompt: 'Go to Settings, then System, then About. Press OK on "Android TV OS build" seven times.',
    detail: 'Unlocks the hidden menu needed to grant install permissions for remote helper APKs.',
  },
  {
    key: 'unknownAppsEnabled',
    title: 'Allow Unknown Apps for Downloader',
    momPrompt: 'Open Settings, Apps, Security & Restrictions, Unknown sources, and turn Downloader on.',
    detail: 'Allows Downloader (or the TV browser) to launch APK installers you send from your PC.',
  },
  {
    key: 'remoteAppInstalled',
    title: 'Install the remote support APK',
    momPrompt: 'Type the 6-digit code in Downloader or KinBeam TV View, then press Install.',
    detail: 'Recommended: RustDesk (open-source, works great with Tailscale) or AnyDesk.',
  },
  {
    key: 'accessibilityEnabled',
    title: 'Grant screen control & accessibility',
    momPrompt: 'Inside Settings, System, Accessibility, switch your remote app to On.',
    detail: 'Required so you can click menus with your PC mouse instead of only viewing the TV screen.',
  },
  {
    key: 'unattendedTested',
    title: 'Test a cross-state PC connection',
    momPrompt: 'Leave the TV on the home screen for a minute while I try connecting from my computer.',
    detail: 'Verify mouse clicks, D-pad arrows, and audio/volume while on the phone together.',
  },
  {
    key: 'homeScreenPinned',
    title: 'Bookmark KinBeam TV View & keep it simple',
    momPrompt: 'Look for the blue square on the top row whenever we need to add a new app.',
    detail: 'Place the remote helper app and favorite streaming apps right on the first row.',
  },
];

export const CATEGORY_LABELS: Record<ApkCategory, string> = {
  [ApkCategory.REMOTE]: 'Remote Control',
  [ApkCategory.SIDELOAD]: 'Sideload Tool',
  [ApkCategory.LAUNCHER]: 'Simple Launcher',
  [ApkCategory.MEDIA]: 'Media & TV',
  [ApkCategory.UTILITY]: 'Network & Utility',
};

export const REMOTE_APP_LABELS: Record<RemoteAppChoice, string> = {
  [RemoteAppChoice.RUSTDESK]: 'RustDesk',
  [RemoteAppChoice.ANYDESK]: 'AnyDesk',
  [RemoteAppChoice.TEAMVIEWER]: 'TeamViewer QuickSupport',
  [RemoteAppChoice.OTHER]: 'Other Remote App',
};

export interface StarterApkPreset {
  title: string;
  packageName: string;
  category: ApkCategory;
  version: string;
  url: string;
  plainNote: string;
  installTip: string;
  verifiedSource: string;
  pinned: boolean;
}

export function isDirectApkUrl(raw: string): boolean {
  const trimmed = raw.trim().toLowerCase();
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.pathname.endsWith('.apk');
  } catch {
    return false;
  }
}

/**
 * Verified direct .apk download links from official release servers.
 * These trigger real APK downloads on Fire TV 4K (Silk Browser / Downloader) and Google TV.
 */
export const STARTER_APK_PRESETS: StarterApkPreset[] = [
  {
    title: 'Tailscale (Fire TV 4K & Google TV)',
    packageName: 'com.tailscale.ipn',
    category: ApkCategory.UTILITY,
    version: 'Latest APK',
    url: 'https://pkgs.tailscale.com/stable/tailscale-android-universal-latest.apk',
    plainNote: 'Connects Mom’s TV to your private PC network across states so you can control it with scrcpy.',
    installTip: 'After downloading, open the file and press Install. Then sign in once so your PC can connect.',
    verifiedSource: 'Official Tailscale APK',
    pinned: true,
  },
  {
    title: 'RustDesk Universal APK (v1.5.5)',
    packageName: 'com.carriez.flutter_hbb',
    category: ApkCategory.REMOTE,
    version: '1.5.5',
    url: 'https://github.com/rustdesk/rustdesk/releases/download/1.5.5/rustdesk-1.5.5-universal-signed.apk',
    plainNote: 'Direct Android APK for viewing Mom’s TV screen. Works on both 64-bit and 32-bit sticks.',
    installTip: 'Press OK on Install. Note: Fire TV OS often blocks remote clicking without ADB/Accessibility.',
    verifiedSource: 'Official GitHub APK',
    pinned: true,
  },
  {
    title: 'RustDesk ARMv7 APK (v1.5.5)',
    packageName: 'com.carriez.flutter_hbb',
    category: ApkCategory.REMOTE,
    version: '1.5.5 (32-bit)',
    url: 'https://github.com/rustdesk/rustdesk/releases/download/1.5.5/rustdesk-1.5.5-armv7-signed.apk',
    plainNote: 'Smaller 32-bit APK if an older Fire TV stick says "App not installed" on the universal file.',
    installTip: 'After downloading, open it and press Install. Read the ID number on screen to your family.',
    verifiedSource: 'Official GitHub APK',
    pinned: false,
  },
];
