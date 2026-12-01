import { useEffect, useState } from 'react';

import { KidsDifficultyLevel, KidsReturnEvent, TeacherQariId } from '@/quranai/types';

const STORAGE_KEY = 'quranai_kids_settings_v1';

export interface KidsSettingsState {
  selectedTeacherQari: TeacherQariId;
  difficultyLevel: KidsDifficultyLevel;
  ayahRepeatTarget: number;
  surahRepeatTarget: number;
  autoNextEnabled: boolean;
  repeatFromFirstMistakeOnly: boolean;
  lastPracticedSurah: number;
  lastPracticedAyah: number;
}

const DEFAULT_SETTINGS: KidsSettingsState = {
  selectedTeacherQari: 'husary_muallim',
  difficultyLevel: KidsDifficultyLevel.MEDIUM,
  ayahRepeatTarget: 1,
  surahRepeatTarget: 1,
  autoNextEnabled: true,
  repeatFromFirstMistakeOnly: true,
  lastPracticedSurah: 1,
  lastPracticedAyah: 1,
};

const listeners = new Set<() => void>();
let pendingReturnEvent: KidsReturnEvent | null = null;
const returnListeners = new Set<() => void>();
let returnSeq = 1;

function loadSettings(): KidsSettingsState {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<KidsSettingsState>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(next: KidsSettingsState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  listeners.forEach((cb) => cb());
}

export const kidsSettingsStore = {
  getState(): KidsSettingsState {
    return loadSettings();
  },

  update(patch: Partial<KidsSettingsState>): void {
    const curr = loadSettings();
    const next: KidsSettingsState = {
      ...curr,
      ...patch,
      ayahRepeatTarget: Math.max(1, Math.min(10, patch.ayahRepeatTarget ?? curr.ayahRepeatTarget)),
      surahRepeatTarget: Math.max(
        1,
        Math.min(10, patch.surahRepeatTarget ?? curr.surahRepeatTarget),
      ),
    };
    saveSettings(next);
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  publishReturnEvent(event: Omit<KidsReturnEvent, 'eventId' | 'timestampMs'>): void {
    pendingReturnEvent = {
      ...event,
      eventId: returnSeq,
      timestampMs: Date.now(),
    };
    returnSeq += 1;
    returnListeners.forEach((cb) => cb());
  },

  getPendingReturnEvent(): KidsReturnEvent | null {
    return pendingReturnEvent;
  },

  consumeReturnEvent(): void {
    pendingReturnEvent = null;
    returnListeners.forEach((cb) => cb());
  },

  subscribeReturnEvent(listener: () => void): () => void {
    returnListeners.add(listener);
    return () => returnListeners.delete(listener);
  },
};

export function useKidsSettings(): KidsSettingsState {
  const [state, setState] = useState<KidsSettingsState>(DEFAULT_SETTINGS);
  useEffect(() => {
    setState(kidsSettingsStore.getState());
    return kidsSettingsStore.subscribe(() => setState(kidsSettingsStore.getState()));
  }, []);
  return state;
}

export function useKidsReturnEvent(): KidsReturnEvent | null {
  const [event, setEvent] = useState<KidsReturnEvent | null>(null);
  useEffect(() => {
    setEvent(kidsSettingsStore.getPendingReturnEvent());
    return kidsSettingsStore.subscribeReturnEvent(() =>
      setEvent(kidsSettingsStore.getPendingReturnEvent()),
    );
  }, []);
  return event;
}
