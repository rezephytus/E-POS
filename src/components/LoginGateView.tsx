import {motion} from 'motion/react';
import {useState, type FormEvent} from 'react';
import {
  IoArrowBack,
  IoChevronForward,
  IoFlash,
  IoLockClosedOutline,
  IoPersonOutline,
} from 'react-icons/io5';
import {STAFF_ROLE_OPTIONS, type StaffMember} from '../data/masterDataStore.ts';

interface LoginGateViewProps {
  staffList: StaffMember[];
  lastActiveStaffId: string;
  onLoginStaff: (member: StaffMember) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function LoginGateView({
  staffList,
  lastActiveStaffId,
  onLoginStaff,
  onNotify,
}: LoginGateViewProps) {
  const activeAccounts = staffList.filter((m) => m.isActive);
  const selectableAccounts =
    activeAccounts.length > 0
      ? [...activeAccounts].sort((a, b) => {
          if (a.id === lastActiveStaffId) return -1;
          if (b.id === lastActiveStaffId) return 1;
          return 0;
        })
      : staffList.slice(0, 1);

  const [pendingMember, setPendingMember] = useState<StaffMember | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const getRoleLabel = (role: StaffMember['role']) =>
    STAFF_ROLE_OPTIONS.find((r) => r.id === role)?.label ?? 'Kasir';

  const handleSelectAccount = (member: StaffMember) => {
    if (member.pin && member.pin.trim().length > 0) {
      setPendingMember(member);
      setPinInput('');
      setPinError('');
      return;
    }
    onLoginStaff(member);
  };

  const handleSubmitPin = (e: FormEvent) => {
    e.preventDefault();
    if (!pendingMember) return;
    if (pinInput.trim() !== (pendingMember.pin ?? '').trim()) {
      setPinError('PIN salah. Silakan coba lagi.');
      onNotify('PIN akun tidak cocok', 'error');
      return;
    }
    setPinError('');
    onLoginStaff(pendingMember);
  };

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-canvas px-4 py-8 text-ink antialiased">
      <motion.div
        initial={{opacity: 0, y: 12}}
        animate={{opacity: 1, y: 0}}
        transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
        className="w-full max-w-md space-y-6 rounded-3xl border border-line/15 bg-surface/68 p-6 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/35 bg-accent/15 text-accent">
            <IoFlash className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="inline-flex items-center gap-1 text-xl font-black tracking-tight leading-none">
            <span>E</span>
            <span
              aria-hidden="true"
              className="inline-block h-[0.22rem] w-[0.22rem] shrink-0 rounded-full bg-ink"
            />
            <span>POS</span>
          </div>
          <h1 className="mt-3 text-base font-bold text-ink">
            {pendingMember ? 'Masukkan PIN Akun' : 'Masuk ke Akun'}
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            {pendingMember
              ? `Verifikasi PIN untuk akun ${pendingMember.name}.`
              : 'Pilih akun staff aktif untuk mulai menggunakan aplikasi.'}
          </p>
        </div>

        {pendingMember ? (
          <form onSubmit={handleSubmitPin} className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-line/15 bg-canvas/50 p-3 backdrop-blur-[10px]">
              {pendingMember.avatarDataUrl ? (
                <img
                  src={pendingMember.avatarDataUrl}
                  alt={pendingMember.name}
                  className="h-11 w-11 shrink-0 rounded-full border border-accent/45 object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent/15 text-accent">
                  <IoPersonOutline className="h-5 w-5" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-ink">
                  {pendingMember.name}
                </p>
                <span className="mt-0.5 inline-block rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                  {getRoleLabel(pendingMember.role)}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="login-pin-input"
                className="mb-1.5 block text-xs font-medium text-ink-3"
              >
                PIN (4–6 digit)
              </label>
              <input
                id="login-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (pinError) setPinError('');
                }}
                placeholder="••••"
                className="h-12 w-full rounded-xl border border-line/15 bg-canvas/55 px-4 text-center text-lg font-bold tracking-[0.4em] text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
              />
              {pinError && (
                <p className="mt-1.5 text-xs font-medium text-rose-500">
                  {pinError}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPendingMember(null);
                  setPinInput('');
                  setPinError('');
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line/15 px-3.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-line/[0.06]"
              >
                <IoArrowBack className="h-4 w-4" aria-hidden="true" />
                <span>Kembali</span>
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 cursor-pointer rounded-xl bg-accent px-4 py-2 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
              >
                Masuk
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-2.5">
            {selectableAccounts.map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => handleSelectAccount(member)}
                className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-line/15 bg-canvas/55 p-3 text-left backdrop-blur-[10px] transition-colors hover:border-accent/55 hover:bg-accent/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {member.avatarDataUrl ? (
                  <img
                    src={member.avatarDataUrl}
                    alt={member.name}
                    className="h-11 w-11 shrink-0 rounded-full border border-accent/45 object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent/15 text-accent">
                    <IoPersonOutline className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold text-ink">
                      {member.name}
                    </p>
                    <span className="shrink-0 rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold leading-none text-accent">
                      {getRoleLabel(member.role)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-ink-muted">
                    {member.email || member.phone || 'Tap untuk masuk'}
                  </p>
                </div>

                {member.pin ? (
                  <IoLockClosedOutline
                    className="h-4 w-4 shrink-0 text-ink-muted group-hover:text-accent"
                    aria-label="Dilindungi PIN"
                  />
                ) : (
                  <IoChevronForward
                    className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}
