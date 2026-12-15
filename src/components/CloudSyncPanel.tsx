import type {User} from 'firebase/auth';
import {useEffect, useState, type FormEvent} from 'react';
import {
  IoCheckmarkCircle,
  IoCloudDoneOutline,
  IoCloudOfflineOutline,
  IoCopyOutline,
  IoLinkOutline,
  IoLogoGoogle,
  IoLogOutOutline,
  IoPeopleOutline,
  IoSyncOutline,
} from 'react-icons/io5';
import type {
  CloudInviteTarget,
  CloudMembershipMeta,
  CloudSyncStatus,
  CloudWorkspaceMeta,
} from '../utils/cloudSync.ts';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';
import type {ToastTone} from './ToastContainer.tsx';

interface CloudSyncPanelProps {
  firebaseUser: User | null;
  workspaceMeta: CloudWorkspaceMeta | null;
  membership: CloudMembershipMeta | null;
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  busyAction: boolean;
  shareUrl: string;
  defaultStoreName?: string;
  initialInvite?: CloudInviteTarget | null;
  compact?: boolean;
  onConnectGoogle: (inviteHint?: CloudInviteTarget | null) => Promise<string>;
  onCreateWorkspace: (
    storeName?: string,
  ) => Promise<{workspaceId: string; shareCode: string}>;
  onJoinWorkspace: (target: CloudInviteTarget) => Promise<string>;
  onToggleCodeJoin?: (enabled: boolean) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onNotify: (message: string, tone?: ToastTone) => void;
}

export default function CloudSyncPanel({
  firebaseUser,
  workspaceMeta,
  membership,
  status,
  lastSyncedAt,
  busyAction,
  shareUrl,
  defaultStoreName = 'Toko E·POS',
  initialInvite = null,
  compact = false,
  onConnectGoogle,
  onCreateWorkspace,
  onJoinWorkspace,
  onToggleCodeJoin,
  onDisconnect,
  onNotify,
}: CloudSyncPanelProps) {
  const [lang] = useAppLanguage();
  const [setupMode, setSetupMode] = useState<'create' | 'join'>(() =>
    initialInvite?.shareCode || initialInvite?.workspaceId ? 'join' : 'create',
  );
  const [storeNameDraft, setStoreNameDraft] = useState(defaultStoreName);
  const [joinCodeDraft, setJoinCodeDraft] = useState(
    () => initialInvite?.shareCode ?? '',
  );

  useEffect(() => {
    if (initialInvite?.shareCode) {
      setJoinCodeDraft(initialInvite.shareCode);
      setSetupMode('join');
    } else if (initialInvite?.workspaceId) {
      setSetupMode('join');
    }
  }, [initialInvite?.shareCode, initialInvite?.workspaceId]);

  useEffect(() => {
    if (defaultStoreName && !storeNameDraft) {
      setStoreNameDraft(defaultStoreName);
    }
  }, [defaultStoreName, storeNameDraft]);

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onNotify(
        pickLang(lang, `${label} berhasil disalin`, `${label} copied`),
        'success',
      );
    } catch {
      onNotify(
        pickLang(lang, 'Gagal menyalin ke clipboard', 'Failed to copy'),
        'error',
      );
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await onCreateWorkspace(storeNameDraft.trim() || defaultStoreName);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat Cloud Toko',
        'error',
      );
    }
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeDraft.trim().toUpperCase();
    if (!cleaned && !initialInvite?.workspaceId) {
      onNotify(
        pickLang(
          lang,
          'Masukkan Kode Toko dari Owner terlebih dahulu',
          'Enter the store share code from Owner first',
        ),
        'error',
      );
      return;
    }
    try {
      await onJoinWorkspace({
        shareCode: cleaned || undefined,
        workspaceId: cleaned ? undefined : initialInvite?.workspaceId,
        inviteId: initialInvite?.inviteId,
      });
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal bergabung ke Cloud Toko',
        'error',
      );
    }
  };

  const handleGoogleConnect = async () => {
    try {
      await onConnectGoogle(initialInvite);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google',
        'error',
      );
    }
  };

  const isConnected = Boolean(firebaseUser && workspaceMeta);
  const isOwner =
    membership?.role === 'owner' ||
    (Boolean(firebaseUser) && workspaceMeta?.ownerUid === firebaseUser?.uid);

  const syncedTimeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      className={`rounded-2xl border backdrop-blur-[10px] backdrop-saturate-150 ${
        isConnected
          ? 'border-accent/35 bg-accent/[0.06]'
          : 'border-line/15 bg-surface/65'
      } ${compact ? 'p-3.5' : 'p-4'} space-y-3`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              isConnected
                ? 'border-accent/40 bg-accent/15 text-accent'
                : 'border-line/15 bg-line/[0.05] text-ink-3'
            }`}
          >
            {status === 'syncing' || status === 'connecting' ? (
              <IoSyncOutline
                className="h-5 w-5 animate-spin"
                aria-hidden="true"
              />
            ) : isConnected ? (
              <IoCloudDoneOutline className="h-5 w-5" aria-hidden="true" />
            ) : (
              <IoCloudOfflineOutline className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-sm font-bold text-ink">
                {isConnected
                  ? workspaceMeta?.name
                  : pickLang(lang, 'Cloud Sync Multi-Perangkat', 'Multi-Device Cloud Sync')}
              </p>
              {isConnected && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  <IoCheckmarkCircle className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {status === 'syncing'
                      ? pickLang(lang, 'Menyinkronkan', 'Syncing')
                      : syncedTimeLabel
                        ? `${pickLang(lang, 'Tersinkron', 'Synced')} · ${syncedTimeLabel}`
                        : pickLang(lang, 'Aktif', 'Active')}
                  </span>
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-ink-muted">
              {firebaseUser
                ? `${firebaseUser.email ?? firebaseUser.displayName ?? 'Google'}`
                : pickLang(
                    lang,
                    'Hubungkan Google agar data toko & staff sama di semua perangkat.',
                    'Connect Google so store & staff data stays synced across devices.',
                  )}
            </p>
          </div>
        </div>

        {firebaseUser && (
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void onDisconnect()}
            title={pickLang(lang, 'Putuskan Cloud', 'Disconnect Cloud')}
            className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-line/15 bg-canvas/55 px-2.5 text-[11px] font-semibold text-ink-3 transition-colors hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-50"
          >
            <IoLogOutOutline className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{pickLang(lang, 'Putus', 'Sign Out')}</span>
          </button>
        )}
      </div>

      {/* State 1: Not Signed In to Google */}
      {!firebaseUser && (
        <div className="space-y-2.5">
          {(initialInvite?.shareCode || initialInvite?.workspaceId) && (
            <div className="rounded-xl border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-ink">
              {pickLang(
                lang,
                `Tautan undangan toko terdeteksi${initialInvite.shareCode ? ` (${initialInvite.shareCode})` : ''}. Masuk dengan Google untuk menyinkronkan data toko.`,
                `Store invite detected${initialInvite.shareCode ? ` (${initialInvite.shareCode})` : ''}. Sign in with Google to sync store data.`,
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleGoogleConnect()}
            className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <IoLogoGoogle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {busyAction
                ? pickLang(lang, 'Menghubungkan...', 'Connecting...')
                : initialInvite?.shareCode || initialInvite?.workspaceId
                  ? pickLang(lang, 'Masuk Google & Gabung Toko', 'Sign in with Google & Join Store')
                  : pickLang(lang, 'Hubungkan Akun Google', 'Connect Google Account')}
            </span>
          </button>
        </div>
      )}

      {/* State 2: Signed in with Google, Needs Workspace Create or Join */}
      {firebaseUser && !workspaceMeta && (
        <div className="space-y-3 border-t border-line/10 pt-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line/15 bg-canvas/55 p-1">
            <button
              type="button"
              onClick={() => setSetupMode('create')}
              className={`min-h-[34px] cursor-pointer rounded-lg px-2 text-xs font-bold transition-colors ${
                setupMode === 'create'
                  ? 'bg-accent text-on-accent'
                  : 'text-ink-2 hover:bg-line/[0.06]'
              }`}
            >
              {pickLang(lang, 'Buat Cloud Toko', 'Create Cloud Store')}
            </button>
            <button
              type="button"
              onClick={() => setSetupMode('join')}
              className={`min-h-[34px] cursor-pointer rounded-lg px-2 text-xs font-bold transition-colors ${
                setupMode === 'join'
                  ? 'bg-accent text-on-accent'
                  : 'text-ink-2 hover:bg-line/[0.06]'
              }`}
            >
              {pickLang(lang, 'Gabung Toko', 'Join Store')}
            </button>
          </div>

          {setupMode === 'create' ? (
            <form onSubmit={handleCreateSubmit} className="space-y-2.5">
              <div>
                <label
                  htmlFor="cloud-store-name"
                  className="mb-1 block text-[11px] font-medium text-ink-3"
                >
                  {pickLang(lang, 'Nama Usaha / Toko di Cloud', 'Cloud Store Name')}
                </label>
                <input
                  id="cloud-store-name"
                  type="text"
                  value={storeNameDraft}
                  onChange={(e) => setStoreNameDraft(e.target.value)}
                  placeholder="Toko E·POS"
                  className="h-10 w-full rounded-xl border border-line/15 bg-canvas/65 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="min-h-[40px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {busyAction
                  ? pickLang(lang, 'Mengunggah Data...', 'Uploading Data...')
                  : pickLang(lang, 'Buat & Sinkronkan Data Lokal', 'Create & Sync Local Data')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-2.5">
              <div>
                <label
                  htmlFor="cloud-join-code"
                  className="mb-1 block text-[11px] font-medium text-ink-3"
                >
                  {pickLang(lang, 'Kode Toko dari Owner', 'Share Code from Owner')}
                </label>
                <input
                  id="cloud-join-code"
                  type="text"
                  value={joinCodeDraft}
                  onChange={(e) => setJoinCodeDraft(e.target.value.toUpperCase())}
                  placeholder="EPOS-XXXXXXXX"
                  className="h-10 w-full rounded-xl border border-line/15 bg-canvas/65 px-3 font-mono text-xs uppercase text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="min-h-[40px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {busyAction
                  ? pickLang(lang, 'Menghubungkan...', 'Joining...')
                  : pickLang(lang, 'Gabung & Sinkronkan Data Toko', 'Join & Sync Store Data')}
              </button>
            </form>
          )}
        </div>
      )}

      {/* State 3: Connected to Workspace — Share Code & Link */}
      {isConnected && workspaceMeta && (
        <div className="space-y-2.5 border-t border-line/10 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/15 bg-canvas/55 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                {pickLang(lang, 'Kode Undangan Toko', 'Store Share Code')}
              </p>
              <p className="font-mono text-xs font-bold tracking-wider text-accent">
                {workspaceMeta.shareCode}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy(workspaceMeta.shareCode, 'Kode Toko')}
                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line/15 bg-surface/80 px-2.5 text-[11px] font-semibold text-ink-2 transition-colors hover:border-accent/50 hover:text-accent"
              >
                <IoCopyOutline className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{pickLang(lang, 'Salin Kode', 'Copy Code')}</span>
              </button>
              {shareUrl && (
                <button
                  type="button"
                  onClick={() => void handleCopy(shareUrl, 'Tautan Toko')}
                  className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-accent/15 px-2.5 text-[11px] font-bold text-accent transition-colors hover:bg-accent/25"
                >
                  <IoLinkOutline className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pickLang(lang, 'Salin Link', 'Copy Link')}</span>
                </button>
              )}
            </div>
          </div>

          {isOwner && onToggleCodeJoin && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-ink-2">
                <IoPeopleOutline className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>
                  {pickLang(
                    lang,
                    'Izinkan perangkat lain gabung dengan Kode',
                    'Allow devices to join via Share Code',
                  )}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={workspaceMeta.allowCodeJoin}
                onClick={() => void onToggleCodeJoin(!workspaceMeta.allowCodeJoin)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  workspaceMeta.allowCodeJoin ? 'bg-accent' : 'bg-line/20'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                    workspaceMeta.allowCodeJoin
                      ? 'translate-x-[18px] bg-on-accent'
                      : 'translate-x-[3px] bg-ink-3'
                  }`}
                />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
