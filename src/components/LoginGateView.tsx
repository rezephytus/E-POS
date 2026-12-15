import {motion} from 'motion/react';
import {useState, type FormEvent, type ReactNode} from 'react';
import {
  IoArrowBack,
  IoCheckmark,
  IoCheckmarkCircle,
  IoChevronForward,
  IoEllipseOutline,
  IoEyeOffOutline,
  IoEyeOutline,
  IoFlash,
  IoLocationOutline,
  IoLockClosedOutline,
  IoPeopleOutline,
  IoShieldCheckmarkOutline,
  IoStorefrontOutline,
} from 'react-icons/io5';
import {
  DEFAULT_MERCHANT_ID,
  STAFF_ROLE_OPTIONS,
  validatePasswordRules,
  type MerchantAccount,
  type RememberedLoginContext,
  type StaffMember,
} from '../data/masterDataStore.ts';
import {useHardwareBack} from '../utils/hardwareBack.ts';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';
import {verifySecretAgainstMember} from '../utils/passwordHash.ts';

type AuthView = 'welcome' | 'register' | 'login' | 'branch-select';
type RegisterTab = 'merchant' | 'employee';

interface LoginGateViewProps {
  staffList: StaffMember[];
  merchants: MerchantAccount[];
  rememberedLogin: RememberedLoginContext | null;
  onLoginStaff: (
    member: StaffMember,
    targetBranchId?: string,
    rememberMe?: boolean,
  ) => void;
  onRegisterMerchant: (payload: {
    businessName: string;
    ownerName: string;
    phone: string;
    email: string;
    password: string;
  }) => void;
  onRegisterEmployee: (payload: {
    name: string;
    phone: string;
    email: string;
    password: string;
  }) => StaffMember | null;
  onRunLightningTransition: (onSwap: () => void) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  cloudPanel?: ReactNode;
}

export default function LoginGateView({
  staffList,
  merchants,
  rememberedLogin,
  onLoginStaff,
  onRegisterMerchant,
  onRegisterEmployee,
  onRunLightningTransition,
  onNotify,
  cloudPanel,
}: LoginGateViewProps) {
  const [lang] = useAppLanguage();
  const [authView, setAuthView] = useState<AuthView>('welcome');
  const [registerTab, setRegisterTab] = useState<RegisterTab>('merchant');

  // Merchant registration fields
  const [businessName, setBusinessName] = useState('');

  // Shared registration fields
  const [regUsername, setRegUsername] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regError, setRegError] = useState('');

  // Login (strictly Username + Password) & branch selection state
  const rememberedAccount = rememberedLogin
    ? staffList.find((m) => m.id === rememberedLogin.staffId && m.isActive) ??
      null
    : null;
  const [loginUsername, setLoginUsername] = useState(
    () => rememberedAccount?.name ?? '',
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(rememberedAccount));
  const [loginError, setLoginError] = useState('');
  const [branchSelectionMember, setBranchSelectionMember] =
    useState<StaffMember | null>(null);

  const resetLoginForm = (preserveRemembered = false) => {
    setLoginUsername(
      preserveRemembered ? (rememberedAccount?.name ?? '') : '',
    );
    setLoginPassword('');
    setShowLoginPassword(false);
    setRememberMe(
      preserveRemembered ? Boolean(rememberedAccount) : false,
    );
    setLoginError('');
  };

  useHardwareBack(
    authView === 'branch-select',
    () => {
      onRunLightningTransition(() => {
        setBranchSelectionMember(null);
        setAuthView('welcome');
      });
    },
    22,
  );

  useHardwareBack(
    authView === 'register' || authView === 'login',
    () => {
      onRunLightningTransition(() => {
        setRegError('');
        setLoginError('');
        setAuthView('welcome');
      });
    },
    20,
  );

  const getRoleLabel = (role: StaffMember['role']) =>
    STAFF_ROLE_OPTIONS.find((r) => r.id === role)?.label ?? 'Kasir';

  const getMerchantForMember = (member: StaffMember): MerchantAccount | null => {
    if (member.role === 'owner') {
      return (
        (member.merchantId
          ? merchants.find((m) => m.id === member.merchantId)
          : undefined) ??
        merchants[0] ??
        null
      );
    }
    if (!member.merchantId) return null;
    return merchants.find((m) => m.id === member.merchantId) ?? null;
  };

  const regPasswordRules = validatePasswordRules(regPassword);
  const isRegConfirmMismatch =
    regConfirmPassword.length > 0 && regConfirmPassword !== regPassword;
  const isRegConfirmMatch =
    regConfirmPassword.length > 0 && regConfirmPassword === regPassword;

  const resetRegisterForm = () => {
    setBusinessName('');
    setRegUsername('');
    setRegPhone('');
    setRegEmail('');
    setRegPassword('');
    setRegConfirmPassword('');
    setShowRegPassword(false);
    setShowRegConfirmPassword(false);
    setRegError('');
  };

  const switchToWelcomeView = () => {
    onRunLightningTransition(() => {
      setRegError('');
      setBranchSelectionMember(null);
      resetLoginForm();
      setAuthView('welcome');
    });
  };

  const switchToRegisterView = () => {
    onRunLightningTransition(() => {
      resetRegisterForm();
      setBranchSelectionMember(null);
      resetLoginForm();
      setAuthView('register');
    });
  };

  const switchToLoginView = () => {
    onRunLightningTransition(() => {
      setRegError('');
      setBranchSelectionMember(null);
      resetLoginForm(true);
      setAuthView('login');
    });
  };

  const handleRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    setRegError('');

    const cleanedName = regUsername.trim();
    const cleanedPhone = regPhone.trim();
    const cleanedEmail = regEmail.trim();

    if (registerTab === 'merchant' && !businessName.trim()) {
      setRegError('Nama Usaha / Toko wajib diisi.');
      onNotify('Nama Usaha / Toko wajib diisi', 'error');
      return;
    }

    if (!cleanedName) {
      setRegError('Username wajib diisi.');
      onNotify('Username tidak boleh kosong', 'error');
      return;
    }

    if (!regPasswordRules.isValid) {
      setRegError('Kata sandi belum memenuhi semua syarat keamanan.');
      onNotify(
        'Kata sandi harus min. 8 karakter dengan huruf besar, huruf kecil, angka, dan simbol',
        'error',
      );
      return;
    }

    if (regConfirmPassword !== regPassword) {
      setRegError('Konfirmasi kata sandi tidak cocok.');
      onNotify('Konfirmasi kata sandi tidak cocok', 'error');
      return;
    }

    if (registerTab === 'merchant') {
      const duplicateOwner = staffList.some(
        (member) =>
          member.name.trim().toLowerCase() === cleanedName.toLowerCase() ||
          (cleanedEmail.length > 0 &&
            member.email.trim().toLowerCase() === cleanedEmail.toLowerCase()),
      );
      if (duplicateOwner) {
        setRegError(
          'Username atau email sudah terdaftar. Silakan masuk ke akun Anda.',
        );
        onNotify('Akun sudah terdaftar, silakan Masuk', 'error');
        return;
      }

      onRegisterMerchant({
        businessName: businessName.trim(),
        ownerName: cleanedName,
        phone: cleanedPhone,
        email: cleanedEmail,
        password: regPassword,
      });
      return;
    }

    // Employee tab — matched across all Staff Management entries by Username/Email/Phone
    const createdOrMatched = onRegisterEmployee({
      name: cleanedName,
      phone: cleanedPhone,
      email: cleanedEmail,
      password: regPassword,
    });
    if (!createdOrMatched) return;

    onRunLightningTransition(() => {
      setBranchSelectionMember(createdOrMatched);
      setAuthView('branch-select');
    });
  };

  const completeAccountSelection = (member: StaffMember) => {
    const merchant = getMerchantForMember(member);
    if (!merchant) {
      onRunLightningTransition(() => {
        resetLoginForm();
        setBranchSelectionMember(member);
        setAuthView('branch-select');
      });
      return;
    }

    const branches = merchant.branches ?? [];
    const currentMerchantId = member.merchantId || DEFAULT_MERCHANT_ID;
    const currentAssignedBranch = member.assignedBranchId ?? '';
    const rememberedUnchanged = Boolean(
      rememberedLogin &&
        rememberedLogin.staffId === member.id &&
        rememberedLogin.role === member.role &&
        (member.role === 'owner' ||
          (rememberedLogin.merchantId === currentMerchantId &&
            rememberedLogin.assignedBranchId === currentAssignedBranch)) &&
        rememberedLogin.activeBranchId !== undefined,
    );

    // Remembered session with unchanged access/merchant skips extra branch step
    if (rememberedUnchanged && rememberedLogin) {
      if (
        member.role === 'owner' ||
        (merchant.isActive !== false &&
          (rememberedLogin.activeBranchId === '' ||
            merchant.branches.some(
              (b) =>
                b.id === rememberedLogin.activeBranchId &&
                b.isActive !== false,
            )))
      ) {
        onLoginStaff(member, rememberedLogin.activeBranchId, rememberMe);
        return;
      }
    }

    // If merchant has multiple branches OR employee is assigned/updated, show branch list
    if (branches.length > 1 || member.role !== 'owner') {
      onRunLightningTransition(() => {
        setBranchSelectionMember(member);
        setAuthView('branch-select');
      });
      return;
    }

    onLoginStaff(
      member,
      member.assignedBranchId || branches[0]?.id,
      rememberMe,
    );
  };

  const handleSubmitLogin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedUsername = loginUsername.trim();
    if (!cleanedUsername || !loginPassword) {
      setLoginError('Username dan kata sandi wajib diisi.');
      onNotify('Masukkan username dan kata sandi', 'error');
      return;
    }

    const matchingByName = staffList.filter(
      (m) => m.name.trim().toLowerCase() === cleanedUsername.toLowerCase(),
    );

    if (matchingByName.length === 0) {
      setLoginError('Username atau kata sandi salah.');
      onNotify('Username atau kata sandi tidak valid', 'error');
      return;
    }

    let activePasswordMatch: StaffMember | undefined;
    let inactivePasswordMatch: StaffMember | undefined;

    for (const member of matchingByName) {
      const ok = await verifySecretAgainstMember(
        loginPassword,
        member.password,
        member.passwordHash,
        member.passwordSalt,
      );
      if (ok) {
        if (member.isActive && !activePasswordMatch) {
          activePasswordMatch = member;
          break;
        }
        if (!member.isActive && !inactivePasswordMatch) {
          inactivePasswordMatch = member;
        }
      }
    }

    if (activePasswordMatch) {
      setLoginError('');
      completeAccountSelection(activePasswordMatch);
      return;
    }

    if (inactivePasswordMatch) {
      setLoginError('Akun ini sedang dinonaktifkan oleh Owner atau Manager.');
      onNotify('Akun sedang dinonaktifkan', 'error');
      return;
    }

    const hasAnyPassword = matchingByName.some((m) =>
      Boolean((m.password && m.password.length > 0) || m.hasPassword || m.passwordHash),
    );
    if (!hasAnyPassword) {
      setLoginError(
        'Akun ini belum memiliki kata sandi login. Hubungi Owner atau Manager untuk mengatur kata sandi.',
      );
      onNotify('Akun belum memiliki kata sandi login', 'error');
      return;
    }

    setLoginError('Username atau kata sandi salah.');
    onNotify('Kata sandi tidak cocok', 'error');
  };

  const isWelcomeScreen = authView === 'welcome';
  const branchViewMerchant = branchSelectionMember
    ? getMerchantForMember(branchSelectionMember)
    : null;

  const headingTitle =
    authView === 'welcome'
      ? pickLang(lang, 'Kasir Cepat, Bisnis Makin Rapi.', 'Fast Cashier, Smarter Business.')
      : authView === 'register'
        ? pickLang(lang, 'Buat Akun', 'Create Account')
        : authView === 'branch-select'
          ? branchViewMerchant
            ? pickLang(lang, 'Daftar Cabang / Toko', 'Store & Branch List')
            : pickLang(lang, 'Status Penempatan', 'Assignment Status')
          : pickLang(lang, 'Masuk ke Akun', 'Sign In');

  const headingSubtitle =
    authView === 'welcome'
      ? pickLang(
          lang,
          'Kelola penjualan, pantau stok barang, hingga cetak laporan usaha dalam satu genggaman.',
          'Manage sales, track inventory, and export business reports in one place.',
        )
      : authView === 'register'
        ? pickLang(
            lang,
            'Pilih jenis akun sesuai peran Anda di usaha toko.',
            'Choose an account type matching your role in the store.',
          )
        : authView === 'branch-select'
          ? branchViewMerchant
            ? branchSelectionMember?.role === 'owner'
              ? pickLang(
                  lang,
                  `Kelola usaha dan cabang di ${branchViewMerchant.name}.`,
                  `Manage business and branches at ${branchViewMerchant.name}.`,
                )
              : pickLang(
                  lang,
                  `Akses penempatan ${branchSelectionMember ? getRoleLabel(branchSelectionMember.role) : 'Staff'} di ${branchViewMerchant.name}.`,
                  `Access ${branchSelectionMember ? getRoleLabel(branchSelectionMember.role) : 'Staff'} assignment at ${branchViewMerchant.name}.`,
                )
            : pickLang(
                lang,
                'Menunggu penempatan Merchant dan cabang dari Owner atau Manager.',
                'Waiting for Merchant and branch assignment from Owner or Manager.',
              )
          : pickLang(
              lang,
              'Masukkan username dan kata sandi akun Anda untuk melanjutkan.',
              'Enter your username and password to continue.',
            );

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-canvas px-5 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink antialiased sm:px-8 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-accent/[0.10] via-accent/[0.03] to-transparent"
      />

      <motion.div
        key={authView}
        initial={{opacity: 0, y: 10}}
        animate={{opacity: 1, y: 0}}
        transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
        className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-between"
      >
        {/* Top / Center Branding + Header */}
        <div
          className={`flex flex-col items-center text-center ${
            isWelcomeScreen ? 'flex-1 justify-center pb-6' : 'pt-2 pb-5'
          }`}
        >
          <div
            className={`mb-3 flex items-center justify-center rounded-2xl border border-accent/35 bg-accent/15 text-accent ${
              isWelcomeScreen ? 'h-16 w-16' : 'h-12 w-12'
            }`}
          >
            <IoFlash
              className={isWelcomeScreen ? 'h-8 w-8' : 'h-6 w-6'}
              aria-hidden="true"
            />
          </div>
          <div
            className={`inline-flex items-center gap-1 font-black tracking-tight leading-none ${
              isWelcomeScreen ? 'text-3xl' : 'text-xl'
            }`}
          >
            <span>E</span>
            <span
              aria-hidden="true"
              className="inline-block h-[0.22rem] w-[0.22rem] shrink-0 rounded-full bg-ink"
            />
            <span>POS</span>
          </div>
          <h1
            className={`font-bold text-ink ${
              isWelcomeScreen ? 'mt-5 text-lg sm:text-xl' : 'mt-3 text-base'
            }`}
          >
            {headingTitle}
          </h1>
          <p
            className={`mt-1.5 leading-relaxed text-ink-muted ${
              isWelcomeScreen
                ? 'max-w-xs text-xs sm:max-w-sm sm:text-sm'
                : 'max-w-xs text-xs'
            }`}
          >
            {headingSubtitle}
          </p>
        </div>

        {/* Main Content & Bottom-Anchored Actions */}
        {authView === 'welcome' ? (
          <div className="mt-auto shrink-0 space-y-3 pt-4">
            {cloudPanel && <div className="mb-2">{cloudPanel}</div>}

            <button
              type="button"
              onClick={switchToRegisterView}
              className="min-h-[46px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {pickLang(lang, 'Buat Akun', 'Create Account')}
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="h-px flex-1 bg-line/15" />
              <span className="px-3 text-[11px] font-medium text-ink-muted">
                {pickLang(lang, 'atau', 'or')}
              </span>
              <div className="h-px flex-1 bg-line/15" />
            </div>

            <button
              type="button"
              onClick={switchToLoginView}
              className="min-h-[46px] w-full cursor-pointer rounded-xl border border-line/20 bg-surface/65 px-4 py-2.5 text-sm font-bold text-ink backdrop-blur-[10px] transition-colors hover:border-accent/55 hover:bg-accent/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {pickLang(lang, 'Masuk', 'Sign In')}
            </button>
          </div>
        ) : authView === 'register' ? (
          <form
            onSubmit={handleRegisterSubmit}
            noValidate
            className="flex flex-1 flex-col justify-between space-y-5"
          >
            <div className="space-y-3.5">
              {/* Tab Merchant (Usaha Toko) vs Employee (Pekerja) */}
              <div
                role="tablist"
                aria-label="Jenis Pendaftaran Akun"
                className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line/15 bg-surface/65 p-1 backdrop-blur-[10px]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={registerTab === 'merchant'}
                  onClick={() => {
                    setRegisterTab('merchant');
                    setRegError('');
                  }}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-left transition-colors ${
                    registerTab === 'merchant'
                      ? 'bg-accent text-on-accent shadow-sm'
                      : 'text-ink-2 hover:bg-line/[0.06]'
                  }`}
                >
                  <IoStorefrontOutline
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="leading-tight">
                    <p className="text-xs font-bold">Merchant</p>
                    <p
                      className={`text-[10px] ${
                        registerTab === 'merchant'
                          ? 'text-on-accent/80'
                          : 'text-ink-muted'
                      }`}
                    >
                      Usaha Toko
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={registerTab === 'employee'}
                  onClick={() => {
                    setRegisterTab('employee');
                    setRegError('');
                  }}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-left transition-colors ${
                    registerTab === 'employee'
                      ? 'bg-accent text-on-accent shadow-sm'
                      : 'text-ink-2 hover:bg-line/[0.06]'
                  }`}
                >
                  <IoPeopleOutline
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="leading-tight">
                    <p className="text-xs font-bold">Employee</p>
                    <p
                      className={`text-[10px] ${
                        registerTab === 'employee'
                          ? 'text-on-accent/80'
                          : 'text-ink-muted'
                      }`}
                    >
                      Pekerja / Staff
                    </p>
                  </div>
                </button>
              </div>

              {registerTab === 'merchant' && (
                <div>
                  <label
                    htmlFor="register-business-name"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Nama Usaha / Toko
                  </label>
                  <input
                    id="register-business-name"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => {
                      setBusinessName(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder="Contoh: Toko Maju Jaya"
                    className="h-11 w-full rounded-xl border border-line/15 bg-surface/65 px-3.5 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="register-username"
                  className="mb-1.5 block text-xs font-medium text-ink-3"
                >
                  Username
                </label>
                <input
                  id="register-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={regUsername}
                  onChange={(e) => {
                    setRegUsername(e.target.value);
                    if (regError) setRegError('');
                  }}
                  placeholder="Masukkan username"
                  className="h-11 w-full rounded-xl border border-line/15 bg-surface/65 px-3.5 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="register-phone"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Nomor Telepon
                  </label>
                  <input
                    id="register-phone"
                    type="tel"
                    autoComplete="tel"
                    value={regPhone}
                    onChange={(e) => {
                      setRegPhone(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder="0812-3456-7890"
                    className="h-11 w-full rounded-xl border border-line/15 bg-surface/65 px-3.5 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="register-email"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Email
                  </label>
                  <input
                    id="register-email"
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => {
                      setRegEmail(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder="contoh@email.com"
                    className="h-11 w-full rounded-xl border border-line/15 bg-surface/65 px-3.5 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="register-password"
                  className="mb-1.5 block text-xs font-medium text-ink-3"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="register-password"
                    type={showRegPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={regPassword}
                    onChange={(e) => {
                      setRegPassword(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder="Buat kata sandi"
                    className="h-11 w-full rounded-xl border border-line/15 bg-surface/65 pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((prev) => !prev)}
                    aria-label={
                      showRegPassword
                        ? 'Sembunyikan kata sandi'
                        : 'Tampilkan kata sandi'
                    }
                    className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted transition-colors hover:text-ink"
                  >
                    {showRegPassword ? (
                      <IoEyeOffOutline className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <IoEyeOutline className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="mt-2 rounded-xl border border-line/10 bg-surface/55 px-3 py-2.5">
                  <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    {[
                      {
                        ok: regPasswordRules.minLength,
                        label: 'Min. 8 karakter',
                      },
                      {
                        ok: regPasswordRules.hasUppercase,
                        label: 'Huruf Kapital',
                      },
                      {
                        ok: regPasswordRules.hasLowercase,
                        label: 'Huruf kecil',
                      },
                      {
                        ok: regPasswordRules.hasNumber,
                        label: 'Angka (0–9)',
                      },
                      {
                        ok: regPasswordRules.hasSymbol,
                        label: 'Symbol (!@#$%)',
                      },
                    ].map((rule) => (
                      <li
                        key={rule.label}
                        className={`flex items-center gap-1.5 transition-colors ${
                          rule.ok
                            ? 'font-medium text-emerald-600 dark:text-emerald-400'
                            : 'text-ink-muted'
                        }`}
                      >
                        {rule.ok ? (
                          <IoCheckmarkCircle
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <IoEllipseOutline
                            className="h-3.5 w-3.5 shrink-0 opacity-60"
                            aria-hidden="true"
                          />
                        )}
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div>
                <label
                  htmlFor="register-confirm-password"
                  className="mb-1.5 block text-xs font-medium text-ink-3"
                >
                  Konfirmasi Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="register-confirm-password"
                    type={showRegConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={regConfirmPassword}
                    onChange={(e) => {
                      setRegConfirmPassword(e.target.value);
                      if (regError) setRegError('');
                    }}
                    placeholder="Ulangi kata sandi"
                    className={`h-11 w-full rounded-xl border bg-surface/65 pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:outline-none ${
                      isRegConfirmMismatch
                        ? 'border-rose-500/60 focus:border-rose-500'
                        : 'border-line/15 focus:border-accent'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                    aria-label={
                      showRegConfirmPassword
                        ? 'Sembunyikan konfirmasi kata sandi'
                        : 'Tampilkan konfirmasi kata sandi'
                    }
                    className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted transition-colors hover:text-ink"
                  >
                    {showRegConfirmPassword ? (
                      <IoEyeOffOutline className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <IoEyeOutline className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {isRegConfirmMismatch && (
                  <p className="mt-1 text-xs font-medium text-rose-500">
                    Konfirmasi kata sandi belum cocok.
                  </p>
                )}
                {isRegConfirmMatch && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <IoCheckmarkCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Konfirmasi kata sandi cocok.</span>
                  </p>
                )}
              </div>

              {regError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {regError}
                </p>
              )}
            </div>

            <div className="mt-auto space-y-3 pt-4">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={switchToWelcomeView}
                  className="desktop-back-only inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line/15 bg-surface/65 px-3.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-line/[0.06]"
                >
                  <IoArrowBack className="h-4 w-4" aria-hidden="true" />
                  <span>Kembali</span>
                </button>
                <button
                  type="submit"
                  className="min-h-[46px] flex-1 cursor-pointer rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
                >
                  {registerTab === 'merchant'
                    ? 'Buat Akun Merchant'
                    : 'Buat Akun Employee'}
                </button>
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="h-px flex-1 bg-line/15" />
                <span className="px-3 text-[11px] font-medium text-ink-muted">
                  atau
                </span>
                <div className="h-px flex-1 bg-line/15" />
              </div>

              <div className="flex items-center justify-center gap-1.5 text-xs">
                <span className="text-ink-muted">Sudah punya akun?</span>
                <button
                  type="button"
                  onClick={switchToLoginView}
                  className="cursor-pointer font-bold text-accent transition-colors hover:text-accent-hover focus:outline-none focus-visible:underline"
                >
                  Masuk
                </button>
              </div>
            </div>
          </form>
        ) : authView === 'branch-select' && branchSelectionMember ? (
          <div className="flex flex-1 flex-col justify-between space-y-5">
            {branchViewMerchant ? (
              <div className="space-y-3">
                {/* Merchant & Role info card */}
                <div className="rounded-2xl border border-accent/30 bg-accent/[0.07] p-4 backdrop-blur-[10px]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-ink-muted">
                        {branchSelectionMember.role === 'owner'
                          ? 'Usaha Milik Anda'
                          : 'Merchant Tempat Bekerja'}
                      </p>
                      <p className="truncate text-sm font-bold text-ink">
                        {branchViewMerchant.name}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                      {branchViewMerchant.code}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/10 pt-2.5 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <IoShieldCheckmarkOutline
                        className="h-4 w-4 text-accent"
                        aria-hidden="true"
                      />
                      <span>Bagian Anda:</span>
                    </span>
                    <span className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-bold text-on-accent">
                      {getRoleLabel(branchSelectionMember.role)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-ink-3">
                    Pilih Cabang / Toko
                  </p>
                  {branchSelectionMember.role !== 'owner' &&
                    branchViewMerchant.isActive === false && (
                      <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
                        Toko "{branchViewMerchant.name}" sedang dinonaktifkan
                        oleh Owner.
                      </div>
                    )}

                  {branchSelectionMember.role === 'owner' &&
                    branchViewMerchant.branches.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onLoginStaff(branchSelectionMember, '', rememberMe)
                        }
                        className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-accent/40 bg-accent/[0.08] p-3.5 text-left backdrop-blur-[10px] transition-colors hover:bg-accent/15"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent/15 text-accent">
                          <IoShieldCheckmarkOutline
                            className="h-5 w-5"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">
                            Semua Cabang (Kontrol Penuh Owner)
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            Pantau & aktifkan seluruh cabang toko
                          </p>
                        </div>
                        <IoChevronForward
                          className="h-4 w-4 shrink-0 text-accent transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    )}

                  {branchViewMerchant.branches.map((branch) => {
                    const isOwnerMember =
                      branchSelectionMember.role === 'owner';
                    const hasFixedBranch = Boolean(
                      !isOwnerMember && branchSelectionMember.assignedBranchId,
                    );
                    const isBranchActive = branch.isActive !== false;
                    const isStoreActive = branchViewMerchant.isActive !== false;
                    const isAllowed =
                      isOwnerMember ||
                      (isStoreActive &&
                        isBranchActive &&
                        (!hasFixedBranch ||
                          branchSelectionMember.assignedBranchId === branch.id));

                    return (
                      <button
                        key={branch.id}
                        type="button"
                        disabled={!isAllowed}
                        onClick={() =>
                          onLoginStaff(
                            branchSelectionMember,
                            branch.id,
                            rememberMe,
                          )
                        }
                        className={`group flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left backdrop-blur-[10px] transition-colors ${
                          isAllowed
                            ? 'cursor-pointer border-line/15 bg-surface/65 hover:border-accent/55 hover:bg-accent/[0.08]'
                            : 'cursor-not-allowed border-line/10 bg-surface/35 opacity-55'
                        }`}
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
                          <IoLocationOutline
                            className="h-5 w-5"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">
                            {branch.name}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {isOwnerMember
                              ? isBranchActive
                                ? 'Masuk sebagai Owner (Akses Penuh)'
                                : 'Masuk sebagai Owner (Cabang Nonaktif)'
                              : !isStoreActive
                                ? 'Toko sedang dinonaktifkan oleh Owner'
                                : !isBranchActive
                                  ? 'Cabang sedang dinonaktifkan oleh Owner'
                                  : isAllowed
                                    ? hasFixedBranch
                                      ? `Penempatan ${getRoleLabel(branchSelectionMember.role)} (diatur Owner/Manager)`
                                      : `Masuk sebagai ${getRoleLabel(branchSelectionMember.role)}`
                                    : 'Di luar akses cabang penempatan Anda'}
                          </p>
                        </div>
                        {isAllowed ? (
                          <IoChevronForward
                            className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                            aria-hidden="true"
                          />
                        ) : (
                          <IoLockClosedOutline
                            className="h-4 w-4 shrink-0 text-ink-muted"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 backdrop-blur-[10px]">
                  <p className="text-sm font-bold text-ink">
                    Belum Ditempatkan di Merchant
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                    Akun Employee Anda sudah aktif, namun Username, email, atau
                    nomor telepon Anda belum ditambahkan di Staff Management
                    oleh Owner atau Manager.
                  </p>
                  <div className="mt-3 space-y-1 rounded-xl border border-line/15 bg-surface/65 p-3 text-xs">
                    <p className="font-semibold text-ink">
                      Username: {branchSelectionMember.name}
                    </p>
                    {branchSelectionMember.email && (
                      <p className="text-ink-muted">
                        Email: {branchSelectionMember.email}
                      </p>
                    )}
                    {branchSelectionMember.phone && (
                      <p className="text-ink-muted">
                        No. Telepon: {branchSelectionMember.phone}
                      </p>
                    )}
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
                    Setelah Owner atau Manager menambahkan data Anda di
                    Staff Management serta mengatur cabang & posisi (Admin /
                    Kasir), lokasi Merchant tempat Anda bekerja akan muncul di
                    sini.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={switchToLoginView}
                  className="min-h-[46px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
                >
                  Ke Layar Masuk
                </button>
              </div>
            )}

            <div className="desktop-back-only mt-auto flex pt-4">
              <button
                type="button"
                onClick={switchToWelcomeView}
                className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line/15 bg-surface/65 px-4 py-2.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-line/[0.06]"
              >
                <IoArrowBack className="h-4 w-4" aria-hidden="true" />
                <span>Kembali</span>
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmitLogin}
            noValidate
            className="flex flex-1 flex-col justify-between space-y-5"
          >
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="login-username-input"
                  className="mb-1.5 block text-xs font-medium text-ink-3"
                >
                  Username
                </label>
                <input
                  id="login-username-input"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  required
                  value={loginUsername}
                  onChange={(e) => {
                    setLoginUsername(e.target.value);
                    if (loginError) setLoginError('');
                  }}
                  placeholder="Masukkan username"
                  className="h-12 w-full rounded-xl border border-line/15 bg-surface/65 px-4 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password-input"
                  className="mb-1.5 block text-xs font-medium text-ink-3"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="login-password-input"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (loginError) setLoginError('');
                    }}
                    placeholder="Masukkan kata sandi"
                    className="h-12 w-full rounded-xl border border-line/15 bg-surface/65 pl-4 pr-11 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={
                      showLoginPassword
                        ? 'Sembunyikan kata sandi'
                        : 'Tampilkan kata sandi'
                    }
                    className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted transition-colors hover:text-ink"
                  >
                    {showLoginPassword ? (
                      <IoEyeOffOutline className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <IoEyeOutline className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <label className="inline-flex cursor-pointer select-none items-center gap-2.5 py-0.5 text-xs font-medium text-ink-2">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-4.5 w-4.5 items-center justify-center rounded-md border transition-colors ${
                    rememberMe
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-line/30 bg-surface/65 text-transparent hover:border-line/50'
                  }`}
                >
                  <IoCheckmark className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>Ingat saya di perangkat ini</span>
              </label>

              {loginError && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {loginError}
                </p>
              )}
            </div>

            <div className="mt-auto space-y-3 pt-4">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={switchToWelcomeView}
                  className="desktop-back-only inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line/15 bg-surface/65 px-3.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-line/[0.06]"
                >
                  <IoArrowBack className="h-4 w-4" aria-hidden="true" />
                  <span>Kembali</span>
                </button>
                <button
                  type="submit"
                  className="min-h-[46px] flex-1 cursor-pointer rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
                >
                  Masuk
                </button>
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="h-px flex-1 bg-line/15" />
                <span className="px-3 text-[11px] font-medium text-ink-muted">
                  atau
                </span>
                <div className="h-px flex-1 bg-line/15" />
              </div>

              <div className="flex items-center justify-center gap-1.5 text-xs">
                <span className="text-ink-muted">Belum punya akun?</span>
                <button
                  type="button"
                  onClick={switchToRegisterView}
                  className="cursor-pointer font-bold text-accent transition-colors hover:text-accent-hover focus:outline-none focus-visible:underline"
                >
                  Buat Akun
                </button>
              </div>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
