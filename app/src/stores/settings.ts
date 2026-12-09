// Настройки S: тот же объект и тот же JSON в localStorage mafS2, что и в старом site/index.html.
// Чтение: Object.assign(defaults, saved), ne сбрасывается; неизвестные поля сохраняются как есть.
// srcv — версия фильтра источников: без неё сохранённое 'all' — это старое «imafia + fiim».
import { create } from 'zustand';
import { DEFAULT_SETTINGS, type Settings } from '../lib/types';

const KEY = 'mafS2';

export function loadSettings(): Settings {
  const S: Settings = { ...DEFAULT_SETTINGS, fpick: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    Object.assign(S, saved);
    S.ne = null;
    // до emotion «Всё» значило imafia + fiim: сохранённое тогда 'all' остаётся imafia + fiim (emotion по умолчанию выключен)
    if (saved && typeof saved === 'object' && !saved.srcv && S.src === 'all') S.src = 'if';
    S.srcv = 1;
  } catch {
    /* битый JSON — значения по умолчанию */
  }
  return S;
}

export function saveSettings(S: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {
    /* переполнение/приватный режим */
  }
}

interface SettingsStore {
  S: Settings;
  /** Поменять поля S (и записать в mafS2). */
  set: (patch: Partial<Settings>) => void;
}

export const useSettings = create<SettingsStore>()((set) => ({
  S: loadSettings(),
  set: (patch) => set((st) => ({ S: { ...st.S, ...patch } })),
}));

useSettings.subscribe((st, prev) => {
  if (st.S !== prev.S) saveSettings(st.S);
});

/** Поле настроек как хук: const src = useS('src'). */
export const useS = <K extends keyof Settings>(k: K): Settings[K] => useSettings((st) => st.S[k]);
export const setS = (patch: Partial<Settings>) => useSettings.getState().set(patch);
