import {useEffect, useState} from 'react';

export type AppLanguage = 'id' | 'en';

const APP_LANGUAGE_STORAGE_KEY = 'epos_system_language';
const listeners = new Set<() => void>();

function normalizeAppLanguage(raw: unknown): AppLanguage {
  return raw === 'en' ? 'en' : 'id';
}

export function getAppLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'id';
  try {
    return normalizeAppLanguage(localStorage.getItem(APP_LANGUAGE_STORAGE_KEY));
  } catch {
    return 'id';
  }
}

export function setAppLanguage(next: AppLanguage): void {
  const normalized = normalizeAppLanguage(next);
  try {
    localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage quota errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized;
  }
  for (const listener of listeners) {
    listener();
  }
}

export function toggleAppLanguage(): AppLanguage {
  const next: AppLanguage = getAppLanguage() === 'id' ? 'en' : 'id';
  setAppLanguage(next);
  return next;
}

export function subscribeAppLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAppLanguage(): [AppLanguage, (next: AppLanguage) => void] {
  const [lang, setLang] = useState<AppLanguage>(getAppLanguage);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
    return subscribeAppLanguage(() => {
      setLang(getAppLanguage());
    });
  }, [lang]);

  return [lang, setAppLanguage];
}

export function pickLang<T>(lang: AppLanguage, idText: T, enText: T): T {
  return lang === 'en' ? enText : idText;
}
