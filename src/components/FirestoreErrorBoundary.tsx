import {Component, type ErrorInfo, type ReactNode} from 'react';
import {IoAlertCircleOutline, IoRefreshOutline} from 'react-icons/io5';

interface FirestoreErrorBoundaryProps {
  children: ReactNode;
}

interface FirestoreErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function formatReadableError(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string | null;
    };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('permission')) {
        return `Akses database ditolak (${parsed.operationType ?? 'read'} pada ${parsed.path ?? 'dokumen'}). Pastikan akun Google Anda terdaftar pada toko aktif atau muat ulang aplikasi.`;
      }
      if (parsed.error.toLowerCase().includes('quota')) {
        return 'Kuota harian Firestore tercapai. Silakan coba lagi setelah reset kuota harian.';
      }
      return parsed.error;
    }
  } catch {
    // Not a JSON FirestoreErrorInfo string
  }
  return raw || 'Terjadi gangguan saat menyinkronkan data.';
}

export default class FirestoreErrorBoundary extends Component<
  FirestoreErrorBoundaryProps,
  FirestoreErrorBoundaryState
> {
  state: FirestoreErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): FirestoreErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: formatReadableError(error.message),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Uncaught app/Firestore error:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-canvas p-5 text-ink">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-500/35 bg-surface p-6 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15 text-rose-500">
            <IoAlertCircleOutline className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-ink">
              Sinkronisasi Cloud Terganggu
            </h1>
            <p className="text-xs leading-relaxed text-ink-muted">
              {this.state.errorMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({hasError: false, errorMessage: ''});
              window.location.reload();
            }}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
          >
            <IoRefreshOutline className="h-4 w-4" aria-hidden="true" />
            <span>Muat Ulang Aplikasi</span>
          </button>
        </div>
      </div>
    );
  }
}
