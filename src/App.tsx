import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signOutUser } from './lib/firebase';
import {
  ApkInput,
  createApkLinkWithCode,
  createTvProfileWithRoom,
  deleteApkLinkWithCode,
  fetchCaregiverWorkspace,
  ProfileInput,
  pushApkToTvRoom,
  sendRemoteCommand,
  updateTvRoomMessage,
} from './lib/kinbeamService';
import { ApkLink, RemoteAction, TvProfile, TvRoomDoc } from './types/kinbeam';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthWelcome } from './components/AuthWelcome';
import { PcSideView } from './components/PcSideView';
import { TvReceiverView } from './components/TvReceiverView';

function readInitialQueryParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    isTvMode: params.get('mode') === 'tv',
    roomCode: params.get('room') || '',
    shortCode: params.get('code') || '',
  };
}

function KinBeamApp() {
  const initial = readInitialQueryParams();
  const [tvViewOpen, setTvViewOpen] = useState(initial.isTvMode);
  const [tvInitialRoom, setTvInitialRoom] = useState(initial.roomCode);
  const [tvInitialCode, setTvInitialCode] = useState(initial.shortCode);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [profiles, setProfiles] = useState<TvProfile[]>([]);
  const [apks, setApks] = useState<ApkLink[]>([]);
  const [activeRoom, setActiveRoom] = useState<TvRoomDoc | null>(null);

  const activeProfile = profiles[0] ?? null;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshWorkspace = useCallback(async (uid: string) => {
    setLoadingWorkspace(true);
    setWorkspaceError('');
    try {
      const data = await fetchCaregiverWorkspace(uid);
      setProfiles(data.profiles);
      setApks(data.apks);
      setActiveRoom(data.activeRoom);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not load your saved apps.',
      );
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setProfiles([]);
      setApks([]);
      setActiveRoom(null);
      return;
    }
    void refreshWorkspace(user.uid);
  }, [authReady, user, refreshWorkspace]);

  function openTvView(code?: string) {
    setTvInitialRoom(code || '');
    setTvInitialCode('');
    setTvViewOpen(true);
  }

  async function handleAddApk(input: ApkInput) {
    if (!user) return;
    await createApkLinkWithCode(user.uid, input);
    await refreshWorkspace(user.uid);
  }

  async function handleDeleteApk(apkId: string, shortCode: string) {
    if (!user) return;
    await deleteApkLinkWithCode(user.uid, apkId, shortCode);
    await refreshWorkspace(user.uid);
  }

  async function handleCreateRoom(input: ProfileInput) {
    if (!user) return;
    await createTvProfileWithRoom(user.uid, input);
    await refreshWorkspace(user.uid);
  }

  async function handlePushApk(apk: ApkLink, message: string) {
    if (!user || !activeProfile) return;
    await pushApkToTvRoom(activeProfile.roomCode, apk, message);
    await refreshWorkspace(user.uid);
  }

  async function handleSaveMessage(message: string) {
    if (!user || !activeProfile) return;
    await updateTvRoomMessage(activeProfile.roomCode, message, false);
    await refreshWorkspace(user.uid);
  }

  async function handleSendRemote(action: RemoteAction) {
    if (!user || !activeProfile) return;
    const nextSeq = (activeRoom?.remoteCmd?.seq ?? 0) + 1;
    await sendRemoteCommand(activeProfile.roomCode, nextSeq, action, '');
    setActiveRoom((prev) =>
      prev
        ? { ...prev, remoteCmd: { seq: nextSeq, action, text: '' } }
        : prev,
    );
  }

  if (tvViewOpen) {
    return (
      <TvReceiverView
        initialRoomCode={tvInitialRoom}
        initialShortCode={tvInitialCode}
        onExit={() => setTvViewOpen(false)}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <p className="text-sm text-[#4B5563]">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthWelcome onOpenTvView={() => openTvView()} />;
  }

  if (loadingWorkspace && profiles.length === 0 && apks.length === 0) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <p className="text-sm text-[#4B5563]">Loading your PC Side...</p>
      </div>
    );
  }

  return (
    <>
      {workspaceError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] text-[#991B1B] border-b border-[#FECACA] px-6 py-3 text-sm flex items-center justify-between gap-4"
        >
          <span>{workspaceError}</span>
          <button
            type="button"
            onClick={() => void refreshWorkspace(user.uid)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
      <PcSideView
        userEmail={user.email}
        profile={activeProfile}
        activeRoom={activeRoom}
        apks={apks}
        onAddApk={handleAddApk}
        onDeleteApk={handleDeleteApk}
        onCreateRoom={handleCreateRoom}
        onPushApk={handlePushApk}
        onSaveMessage={handleSaveMessage}
        onSendRemote={handleSendRemote}
        onOpenTvView={openTvView}
        onSignOut={() => void signOutUser()}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KinBeamApp />
    </ErrorBoundary>
  );
}
