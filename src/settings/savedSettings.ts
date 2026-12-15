// What the main screen remembers between launches.
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TUNINGS, Tuning } from '../tunings/tunings';
import { TONE_STYLE_IDS, ToneStyleId } from '../tones/toneStyles';
import { nextChoice, validChoice } from './choices';

// null is "Chromatic": the nearest note of any kind, no narrowing to an instrument.
export const TUNING_CHOICES: (Tuning | null)[] = [...TUNINGS, null];

const TUNING_KEY = 'tune2me.tuningId';
const SPEAK_KEY = 'tune2me.speakReadings';
const MODE_KEY = 'tune2me.mode';
const TONE_STYLE_KEY = 'tune2me.toneStyle';
const CHROMATIC_ID = 'chromatic';

export const MODES = ['listen', 'tones', 'guided'] as const;
export type Mode = (typeof MODES)[number];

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
  const [mode, setMode] = useState<Mode>('listen');
  const [toneStyle, setToneStyle] = useState<ToneStyleId>('warm');

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(TUNING_KEY),
      AsyncStorage.getItem(SPEAK_KEY),
      AsyncStorage.getItem(MODE_KEY),
      AsyncStorage.getItem(TONE_STYLE_KEY),
    ])
      .then(([tuningId, speak, savedMode, savedToneStyle]) => {
        setTuningIndex(tuningIndexFor(tuningId));
        setSpeakReadings(speak !== 'off');
        setMode(validChoice(MODES, savedMode));
        setToneStyle(validChoice(TONE_STYLE_IDS, savedToneStyle));
      })
      // Unreadable settings must not stop the app opening.
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // Reference tones need real strings, so they can skip "Chromatic".
  const stepTuning = useCallback((step: number, skipChromatic = false) => {
    setTuningIndex((index) => {
      let next = (index + step + TUNING_CHOICES.length) % TUNING_CHOICES.length;
      if (skipChromatic && TUNING_CHOICES[next] === null) {
        next = (next + step + TUNING_CHOICES.length) % TUNING_CHOICES.length;
      }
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

  const stepMode = useCallback((step: number) => {
    setMode((current) => {
      const next = nextChoice(MODES, current, step);
      AsyncStorage.setItem(MODE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const stepToneStyle = useCallback((step: number) => {
    setToneStyle((current) => {
      const next = nextChoice(TONE_STYLE_IDS, current, step);
      AsyncStorage.setItem(TONE_STYLE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  return {
    loaded,
    tuning: TUNING_CHOICES[tuningIndex],
    stepTuning,
    speakReadings,
    toggleSpeakReadings,
    mode,
    stepMode,
    toneStyle,
    stepToneStyle,
  };
}
