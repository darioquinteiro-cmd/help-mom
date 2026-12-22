import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  ApkCategory,
  ApkLink,
  clampText,
  EMPTY_CHECKLIST,
  isValidHttpsUrl,
  isValidSixDigitCode,
  LIMITS,
  RemoteAppChoice,
  SetupChecklist,
  ShortCodeDoc,
  STARTER_APK_PRESETS,
  TvProfile,
  TvRoomDoc,
} from '../types/kinbeam';

function randomSixDigitCode(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  const num = 100000 + (array[0] % 900000);
  return String(num);
}

function makeDocId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

async function generateUniqueCode(collectionName: 'shortCodes' | 'tvRooms'): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = randomSixDigitCode();
    try {
      const snap = await getDoc(doc(db, collectionName, candidate));
      if (!snap.exists()) {
        return candidate;
      }
    } catch {
      return candidate;
    }
  }
  throw new Error('Could not reserve a unique 6-digit code. Please try again.');
}

export interface ProfileInput {
  label: string;
  deviceModel: string;
  locationLabel: string;
  remoteApp: RemoteAppChoice;
  remoteId: string;
  tailscaleAddress: string;
  caregiverNotes: string;
}

export interface ApkInput {
  title: string;
  packageName: string;
  category: ApkCategory;
  version: string;
  url: string;
  plainNote: string;
  installTip: string;
  verifiedSource: string;
  pinned?: boolean;
}

export async function fetchCaregiverWorkspace(uid: string): Promise<{
  profiles: TvProfile[];
  apks: ApkLink[];
  activeRoom: TvRoomDoc | null;
}> {
  const profilesPath = `users/${uid}/tvProfiles`;
  const apksPath = `users/${uid}/apkLinks`;

  let profiles: TvProfile[] = [];
  let apks: ApkLink[] = [];

  try {
    const pQuery = query(
      collection(db, profilesPath),
      where('ownerId', '==', uid),
      limit(10),
    );
    const pSnap = await getDocs(pQuery);
    profiles = pSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TvProfile, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, profilesPath);
  }

  try {
    const aQuery = query(
      collection(db, apksPath),
      where('ownerId', '==', uid),
      limit(50),
    );
    const aSnap = await getDocs(aQuery);
    apks = aSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ApkLink, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, apksPath);
  }

  let activeRoom: TvRoomDoc | null = null;
  if (profiles.length > 0) {
    activeRoom = await lookupTvRoom(profiles[0].roomCode);
  }

  return { profiles, apks, activeRoom };
}

export async function createTvProfileWithRoom(uid: string, input: ProfileInput): Promise<TvProfile> {
  const label = clampText(input.label, LIMITS.LABEL_MAX);
  if (!label) {
    throw new Error('Please give this TV a name (for example, Mom’s Living Room TV).');
  }

  const roomCode = await generateUniqueCode('tvRooms');
  const profileId = makeDocId('tv');
  const profilePath = `users/${uid}/tvProfiles/${profileId}`;
  const roomPath = `tvRooms/${roomCode}`;

  const profileData = {
    ownerId: uid,
    label,
    deviceModel: clampText(input.deviceModel, LIMITS.DEVICE_MODEL_MAX),
    locationLabel: clampText(input.locationLabel, LIMITS.LOCATION_MAX),
    roomCode,
    remoteApp: input.remoteApp,
    remoteId: clampText(input.remoteId, LIMITS.REMOTE_ID_MAX),
    tailscaleAddress: clampText(input.tailscaleAddress, LIMITS.TAILSCALE_MAX),
    caregiverNotes: clampText(input.caregiverNotes, LIMITS.NOTES_MAX),
    checklist: { ...EMPTY_CHECKLIST },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const roomData = {
    roomCode,
    ownerId: uid,
    label,
    activeCode: '',
    activeTitle: '',
    activeUrl: '',
    activeTip: '',
    caregiverMessage: 'Ready when you are. Call me before pressing any buttons.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, roomPath), roomData);
    batch.set(doc(db, profilePath), profileData);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  return {
    id: profileId,
    ...profileData,
    createdAt: null,
    updatedAt: null,
  };
}

export async function updateTvProfileDetails(
  uid: string,
  profileId: string,
  roomCode: string,
  input: ProfileInput,
): Promise<void> {
  const label = clampText(input.label, LIMITS.LABEL_MAX);
  if (!label) {
    throw new Error('TV name cannot be empty.');
  }
  const profilePath = `users/${uid}/tvProfiles/${profileId}`;
  const roomPath = `tvRooms/${roomCode}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, profilePath), {
      label,
      deviceModel: clampText(input.deviceModel, LIMITS.DEVICE_MODEL_MAX),
      locationLabel: clampText(input.locationLabel, LIMITS.LOCATION_MAX),
      remoteApp: input.remoteApp,
      remoteId: clampText(input.remoteId, LIMITS.REMOTE_ID_MAX),
      tailscaleAddress: clampText(input.tailscaleAddress, LIMITS.TAILSCALE_MAX),
      caregiverNotes: clampText(input.caregiverNotes, LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, roomPath), {
      label,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
}

export async function updateTvProfileChecklist(
  uid: string,
  profileId: string,
  checklist: SetupChecklist,
): Promise<void> {
  const profilePath = `users/${uid}/tvProfiles/${profileId}`;
  try {
    await updateDoc(doc(db, profilePath), {
      checklist,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
}

export async function deleteTvProfileWithRoom(
  uid: string,
  profileId: string,
  roomCode: string,
): Promise<void> {
  const profilePath = `users/${uid}/tvProfiles/${profileId}`;
  const roomPath = `tvRooms/${roomCode}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, profilePath));
    batch.delete(doc(db, roomPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, profilePath);
  }
}

export async function createApkLinkWithCode(uid: string, input: ApkInput): Promise<ApkLink> {
  const title = clampText(input.title, LIMITS.TITLE_MAX);
  const url = clampText(input.url, LIMITS.URL_MAX);
  if (!title) {
    throw new Error('Please enter an app name.');
  }
  if (!isValidHttpsUrl(url)) {
    throw new Error('Download URL must start with https:// and contain no spaces.');
  }

  const shortCode = await generateUniqueCode('shortCodes');
  const apkId = makeDocId('apk');
  const apkPath = `users/${uid}/apkLinks/${apkId}`;
  const codePath = `shortCodes/${shortCode}`;

  const apkData = {
    ownerId: uid,
    title,
    packageName: clampText(input.packageName, LIMITS.PACKAGE_NAME_MAX),
    category: input.category,
    version: clampText(input.version || 'Latest', LIMITS.VERSION_MAX),
    url,
    shortCode,
    plainNote: clampText(input.plainNote, LIMITS.PLAIN_NOTE_MAX),
    installTip: clampText(input.installTip, LIMITS.INSTALL_TIP_MAX),
    verifiedSource: clampText(input.verifiedSource, LIMITS.SOURCE_MAX),
    pinned: Boolean(input.pinned),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const codeData = {
    code: shortCode,
    ownerId: uid,
    title,
    category: input.category,
    version: clampText(input.version || 'Latest', LIMITS.VERSION_MAX),
    url,
    plainNote: clampText(input.plainNote, LIMITS.PLAIN_NOTE_MAX),
    installTip: clampText(input.installTip, LIMITS.INSTALL_TIP_MAX),
    verifiedSource: clampText(input.verifiedSource, LIMITS.SOURCE_MAX),
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, codePath), codeData);
    batch.set(doc(db, apkPath), apkData);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, apkPath);
  }

  return {
    id: apkId,
    ...apkData,
    createdAt: null,
    updatedAt: null,
  };
}

export async function updateApkLinkWithCode(
  uid: string,
  apkId: string,
  shortCode: string,
  input: ApkInput,
): Promise<void> {
  const title = clampText(input.title, LIMITS.TITLE_MAX);
  const url = clampText(input.url, LIMITS.URL_MAX);
  if (!title) {
    throw new Error('Please enter an app name.');
  }
  if (!isValidHttpsUrl(url)) {
    throw new Error('Download URL must start with https:// and contain no spaces.');
  }

  const apkPath = `users/${uid}/apkLinks/${apkId}`;
  const codePath = `shortCodes/${shortCode}`;

  const shared = {
    title,
    category: input.category,
    version: clampText(input.version || 'Latest', LIMITS.VERSION_MAX),
    url,
    plainNote: clampText(input.plainNote, LIMITS.PLAIN_NOTE_MAX),
    installTip: clampText(input.installTip, LIMITS.INSTALL_TIP_MAX),
    verifiedSource: clampText(input.verifiedSource, LIMITS.SOURCE_MAX),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, apkPath), {
      ...shared,
      packageName: clampText(input.packageName, LIMITS.PACKAGE_NAME_MAX),
    });
    batch.update(doc(db, codePath), shared);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, apkPath);
  }
}

export async function toggleApkPin(uid: string, apkId: string, pinned: boolean): Promise<void> {
  const apkPath = `users/${uid}/apkLinks/${apkId}`;
  try {
    await updateDoc(doc(db, apkPath), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, apkPath);
  }
}

export async function deleteApkLinkWithCode(
  uid: string,
  apkId: string,
  shortCode: string,
): Promise<void> {
  const apkPath = `users/${uid}/apkLinks/${apkId}`;
  const codePath = `shortCodes/${shortCode}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, apkPath));
    batch.delete(doc(db, codePath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, apkPath);
  }
}

export async function loadStarterToolkit(
  uid: string,
  existingTitles: Set<string>,
): Promise<number> {
  const missing = STARTER_APK_PRESETS.filter(
    (preset) => !existingTitles.has(preset.title.toLowerCase()),
  );
  if (missing.length === 0) return 0;

  const reservedCodes: string[] = [];
  for (const preset of missing) {
    void preset;
    let candidate = randomSixDigitCode();
    while (reservedCodes.includes(candidate)) {
      candidate = randomSixDigitCode();
    }
    reservedCodes.push(candidate);
  }

  try {
    const batch = writeBatch(db);
    missing.forEach((preset, index) => {
      const code = reservedCodes[index];
      const apkId = makeDocId('apk');
      batch.set(doc(db, `shortCodes/${code}`), {
        code,
        ownerId: uid,
        title: clampText(preset.title, LIMITS.TITLE_MAX),
        category: preset.category,
        version: clampText(preset.version, LIMITS.VERSION_MAX),
        url: clampText(preset.url, LIMITS.URL_MAX),
        plainNote: clampText(preset.plainNote, LIMITS.PLAIN_NOTE_MAX),
        installTip: clampText(preset.installTip, LIMITS.INSTALL_TIP_MAX),
        verifiedSource: clampText(preset.verifiedSource, LIMITS.SOURCE_MAX),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, `users/${uid}/apkLinks/${apkId}`), {
        ownerId: uid,
        title: clampText(preset.title, LIMITS.TITLE_MAX),
        packageName: clampText(preset.packageName, LIMITS.PACKAGE_NAME_MAX),
        category: preset.category,
        version: clampText(preset.version, LIMITS.VERSION_MAX),
        url: clampText(preset.url, LIMITS.URL_MAX),
        shortCode: code,
        plainNote: clampText(preset.plainNote, LIMITS.PLAIN_NOTE_MAX),
        installTip: clampText(preset.installTip, LIMITS.INSTALL_TIP_MAX),
        verifiedSource: clampText(preset.verifiedSource, LIMITS.SOURCE_MAX),
        pinned: preset.pinned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/apkLinks`);
  }

  return missing.length;
}

export async function pushApkToTvRoom(
  roomCode: string,
  apk: ApkLink,
  caregiverMessage: string,
): Promise<void> {
  const roomPath = `tvRooms/${roomCode}`;
  try {
    await updateDoc(doc(db, roomPath), {
      activeCode: apk.shortCode,
      activeTitle: clampText(apk.title, LIMITS.TITLE_MAX),
      activeUrl: clampText(apk.url, LIMITS.URL_MAX),
      activeTip: clampText(apk.installTip || apk.plainNote, LIMITS.INSTALL_TIP_MAX),
      caregiverMessage: clampText(caregiverMessage, LIMITS.MESSAGE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, roomPath);
  }
}

export async function updateTvRoomMessage(
  roomCode: string,
  caregiverMessage: string,
  clearQueued = false,
): Promise<void> {
  const roomPath = `tvRooms/${roomCode}`;
  try {
    if (clearQueued) {
      await updateDoc(doc(db, roomPath), {
        activeCode: '',
        activeTitle: '',
        activeUrl: '',
        activeTip: '',
        caregiverMessage: clampText(caregiverMessage, LIMITS.MESSAGE_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, roomPath), {
        caregiverMessage: clampText(caregiverMessage, LIMITS.MESSAGE_MAX),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, roomPath);
  }
}

export async function sendRemoteCommand(
  roomCode: string,
  nextSeq: number,
  action: string,
  text = '',
): Promise<void> {
  const roomPath = `tvRooms/${roomCode}`;
  try {
    await updateDoc(doc(db, roomPath), {
      remoteCmd: {
        seq: nextSeq,
        action,
        text: clampText(text, 120),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, roomPath);
  }
}

export async function lookupShortCode(code: string): Promise<ShortCodeDoc | null> {
  const cleaned = code.trim();
  if (!isValidSixDigitCode(cleaned)) return null;
  const path = `shortCodes/${cleaned}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    const data = snap.data() as ShortCodeDoc;
    if (!data.active) return null;
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupTvRoom(roomCode: string): Promise<TvRoomDoc | null> {
  const cleaned = roomCode.trim();
  if (!isValidSixDigitCode(cleaned)) return null;
  const path = `tvRooms/${cleaned}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    return snap.data() as TvRoomDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
