// What the main screen remembers between launches.
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { REFERENCE_A_CHOICES, REFERENCE_A_ORDER, ReferenceA, TUNINGS, Tuning } from '../tunings/tunings';
import { TONE_LENGTHS, TONE_STYLE_IDS, ToneLength, ToneStyleId } from '../tones/toneStyles';
import { stepToneSet } from '../tones/tuningNotes';
import { clampChoice, nextChoice, validChoice } from './choices';
import { PANS, Pan, SPEEDS, SPEED_ORDER, SpeedChoice, VOICES, VoiceChoice } from '../speech/speechSettings';

// null is "Chromatic": the nearest note of any kind, no narrowing to an instrument.
export const TUNING_CHOICES: (Tuning | null)[] = [...TUNINGS, null];

const TUNING_KEY = 'tune2me.tuningId';
const SPEAK_KEY = 'tune2me.speakReadings';
const MODE_KEY = 'tune2me.mode';
const TONE_STYLE_KEY = 'tune2me.toneStyle';
const VOICE_KEY = 'tune2me.voice';
const SPEED_KEY = 'tune2me.speechSpeed';
const TUNING_NOTES_KEY = 'tune2me.tuningNotes';
const LENGTH_KEY = 'tune2me.toneLength';
const REFERENCE_KEY = 'tune2me.referenceA';
const BACKGROUND_KEY = 'tune2me.keepInBackground';
const HAPTICS_KEY = 'tune2me.haptics';
const ROOM_KEY = 'tune2me.roomNoise';
const PAN_KEY = 'tune2me.pan';
const CHROMATIC_ID = 'chromatic';

/** How noisy the room is, quietest first. Louder rooms need a louder pluck to count. */
export const ROOM_NOISES = ['quiet', 'loud', 'veryLoud'] as const;
export type RoomNoise = (typeof ROOM_NOISES)[number];
export const ROOM_NOISE_NAMES: Record<RoomNoise, string> = { quiet: 'Quiet', loud: 'Loud', veryLoud: 'Very loud' };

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
  const [tuningNotes, setTuningNotes] = useState(false);
  const [toneLength, setToneLength] = useState<ToneLength>('timed');
  const [referenceA, setReference] = useState<ReferenceA>('440');
  const [speakReadings, setSpeakReadings] = useState(true);
  const [mode, setMode] = useState<Mode>('listen');
  const [keepInBackground, setKeep] = useState(false);
  const [haptics, setHaptics] = useState(true);
  const [roomNoise, setRoom] = useState<RoomNoise>('quiet');
  const [toneStyle, setToneStyle] = useState<ToneStyleId>('warm');
  const [voice, setVoice] = useState<VoiceChoice>('app');
  const [speed, setSpeed] = useState<SpeedChoice>('normal');

  const [pan, setPan] = useState<Pan>('center');

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(TUNING_KEY),
      AsyncStorage.getItem(SPEAK_KEY),
      AsyncStorage.getItem(MODE_KEY),
      AsyncStorage.getItem(TONE_STYLE_KEY),
      AsyncStorage.getItem(VOICE_KEY),
      AsyncStorage.getItem(SPEED_KEY),
      AsyncStorage.getItem(TUNING_NOTES_KEY),
      AsyncStorage.getItem(LENGTH_KEY),
      AsyncStorage.getItem(REFERENCE_KEY),
      AsyncStorage.getItem(BACKGROUND_KEY),
      AsyncStorage.getItem(PAN_KEY),
      AsyncStorage.getItem(HAPTICS_KEY),
      AsyncStorage.getItem(ROOM_KEY),
    ])
      .then(([tuningId, speak, savedMode, savedToneStyle, savedVoice, savedSpeed, savedNotes, savedLength, savedReference, savedKeep, savedPan, savedHaptics, savedRoom]) => {
        setRoom(validChoice(ROOM_NOISES, savedRoom));
        setHaptics(savedHaptics !== 'off');
        setKeep(savedKeep === 'on');
        setPan(savedPan === 'left' || savedPan === 'right' ? savedPan : 'center');
        setTuningNotes(savedNotes === 'on');
        setToneLength(validChoice(TONE_LENGTHS, savedLength));
        setReference(validChoice(REFERENCE_A_CHOICES, savedReference));
        setTuningIndex(tuningIndexFor(tuningId));
        setSpeakReadings(speak !== 'off');
        setMode(validChoice(MODES, savedMode));
        setToneStyle(validChoice(TONE_STYLE_IDS, savedToneStyle));
        setVoice(validChoice(VOICES, savedVoice));
        setSpeed(validChoice(SPEEDS, savedSpeed));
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

  // In Reference tones the Instrument control also offers "Tuning notes".
  const stepToneInstrument = useCallback(
    (step: number) => {
      const next = stepToneSet({ index: tuningIndex, notes: tuningNotes }, step);
      setTuningIndex(next.index);
      setTuningNotes(next.notes);
      AsyncStorage.setItem(TUNING_KEY, tuningIdAt(next.index)).catch(() => {});
      AsyncStorage.setItem(TUNING_NOTES_KEY, next.notes ? 'on' : 'off').catch(() => {});
    },
    [tuningIndex, tuningNotes],
  );

  // Up is "until stopped", down is timed.
  const setLength = useCallback((next: ToneLength) => {
    setToneLength(next);
    AsyncStorage.setItem(LENGTH_KEY, next).catch(() => {});
  }, []);

  // Swiping stops at the ends; a tap goes round.
  const stepReferenceA = useCallback((step: number, wrap = false) => {
    setReference((current) => {
      const next = (wrap ? nextChoice : clampChoice)(REFERENCE_A_ORDER, current, step);
      AsyncStorage.setItem(REFERENCE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  // Up is right, down is left, stopping at the ends; a tap goes round.
  const stepPan = useCallback((step: number, wrap = false) => {
    setPan((current) => {
      const next = (wrap ? nextChoice : clampChoice)(PANS, current, step);
      AsyncStorage.setItem(PAN_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const setSpeaking = useCallback((on: boolean) => {
    setSpeakReadings(on);
    AsyncStorage.setItem(SPEAK_KEY, on ? 'on' : 'off').catch(() => {});
  }, []);

  const setKeepInBackground = useCallback((on: boolean) => {
    setKeep(on);
    AsyncStorage.setItem(BACKGROUND_KEY, on ? 'on' : 'off').catch(() => {});
  }, []);

  const stepRoomNoise = useCallback((step: number, wrap = false) => {
    setRoom((current) => {
      const next = (wrap ? nextChoice : clampChoice)(ROOM_NOISES, current, step);
      AsyncStorage.setItem(ROOM_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const setHapticsOn = useCallback((on: boolean) => {
    setHaptics(on);
    AsyncStorage.setItem(HAPTICS_KEY, on ? 'on' : 'off').catch(() => {});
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

  const stepVoice = useCallback((step: number) => {
    setVoice((current) => {
      const next = nextChoice(VOICES, current, step);
      AsyncStorage.setItem(VOICE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const stepSpeed = useCallback((step: number, wrap = false) => {
    setSpeed((current) => {
      const next = (wrap ? nextChoice : clampChoice)(SPEED_ORDER, current, step);
      AsyncStorage.setItem(SPEED_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  return {
    loaded,
    tuning: TUNING_CHOICES[tuningIndex],
    stepTuning,
    tuningNotes,
    stepToneInstrument,
    toneLength,
    setLength,
    referenceA,
    stepReferenceA,
    speakReadings,
    setSpeaking,
    keepInBackground,
    setKeepInBackground,
    haptics,
    setHapticsOn,
    roomNoise,
    stepRoomNoise,
    mode,
    stepMode,
    toneStyle,
    stepToneStyle,
    voice,
    stepVoice,
    speed,
    stepSpeed,
    pan,
    stepPan,
  };
}
