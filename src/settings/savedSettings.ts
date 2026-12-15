// What the main screen remembers between launches.
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TUNINGS, Tuning } from '../tunings/tunings';

// null is "Chromatic": the nearest note of any kind, no narrowing to an instrument.
export const TUNING_CHOICES: (Tuning | null)[] = [...TUNINGS, null];

const TUNING_KEY = 'tune2me.tuningId';
const SPEAK_KEY = 'tune2me.speakReadings';
const CHROMATIC_ID = 'chromatic';

export function tuningIdAt(index: number): string {
  return TUNING_CHOICES[index]?.id ?? CHROMATIC_ID;
}

/** Falls back to the first instrument if nothing, or something unknown, was saved. */
export function tuningIndexFor(id: string | null): number {
  const index = TUNING_CHOICES.findIndex((tuning) => (tuning?.id ?? CHROMATIC_ID) === id);
  return index < 0 ? 0 : index;
}

export function useSavedSettings() {
  const [loaded, setLoaded] = useState(false);
  const [tuningIndex, setTuningIndex] = useState(0);
  const [speakReadings, setSpeakReadings] = useState(true);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(TUNING_KEY), AsyncStorage.getItem(SPEAK_KEY)])
      .then(([tuningId, speak]) => {
        setTuningIndex(tuningIndexFor(tuningId));
        setSpeakReadings(speak !== 'off');
      })
      // Unreadable settings must not stop the app opening.
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const stepTuning = useCallback((step: number) => {
    setTuningIndex((index) => {
      const next = (index + step + TUNING_CHOICES.length) % TUNING_CHOICES.length;
      AsyncStorage.setItem(TUNING_KEY, tuningIdAt(next)).catch(() => {});
      return next;
    });
  }, []);

  const toggleSpeakReadings = useCallback(() => {
    setSpeakReadings((on) => {
      AsyncStorage.setItem(SPEAK_KEY, on ? 'off' : 'on').catch(() => {});
      return !on;
    });
  }, []);

  return { loaded, tuning: TUNING_CHOICES[tuningIndex], stepTuning, speakReadings, toggleSpeakReadings };
}
