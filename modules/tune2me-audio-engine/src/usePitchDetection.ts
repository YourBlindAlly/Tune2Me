import { useCallback, useEffect, useRef, useState } from 'react';
import Tune2MeAudioEngine, { PitchDetectedEvent } from './Tune2MeAudioEngineModule';
import { subscribeToListeningFailure, subscribeToPitch, subscribeToRouteChange } from './pitchEventBus';
import { createPitchStabilizer } from './pitchStabilizer';
import { correctOctaveDrop } from './octaveGuard';
import { requireMicrophonePermission } from './microphonePermission';
import { isAnnouncing } from '../../../src/pitch/announcer';

/** `stringFrequencies` are the open strings being tuned, or empty for chromatic. */
export function usePitchDetection(stringFrequencies: number[] = []) {
  const strings = useRef(stringFrequencies);
  strings.current = stringFrequencies;
  const lastStable = useRef<PitchDetectedEvent | null>(null);
  const [latestPitch, setLatestPitch] = useState<PitchDetectedEvent | null>(null);
  const [inputPortName, setInputPortName] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const stabilizer = useRef(createPitchStabilizer<PitchDetectedEvent>()).current;

  const clearReading = useCallback(() => {
    stabilizer.reset();
    lastStable.current = null;
    setLatestPitch(null);
  }, [stabilizer]);

  useEffect(() => {
    const unsubscribePitch = subscribeToPitch((event) => {
      // Don't read our own announcement back as a note.
      if (isAnnouncing()) {
        stabilizer.reset();
        return;
      }
      const frequencyHz = correctOctaveDrop(event, lastStable.current, strings.current);
      const stable = stabilizer.push({ ...event, frequencyHz });
      if (stable) {
        lastStable.current = stable;
        setLatestPitch(stable);
      }
    });
    const unsubscribeFailure = subscribeToListeningFailure((event) => {
      setIsListening(false);
      setLastError(event.message);
    });
    const unsubscribeRoute = subscribeToRouteChange((event) => setInputPortName(event.portName));
    return () => {
      unsubscribePitch();
      unsubscribeRoute();
      unsubscribeFailure();
    };
  }, [stabilizer]);

  // Caught explicitly rather than left to reject unhandled — a native
  // AsyncFunction rejection reaching a bare `await` in an onPress handler
  // is exactly the kind of thing that can surface as a hard-to-diagnose
  // crash-like failure in a Release build (no error UI, per AGENTS.md).
  const start = useCallback(async () => {
    try {
      await requireMicrophonePermission();
      await Tune2MeAudioEngine.startListening();
      setIsListening(true);
      setInputPortName(Tune2MeAudioEngine.getCurrentInputPortName());
      setLastError(null);
    } catch (error) {
      setLastError(error instanceof Error ? error.message : String(error));
    }
  }, []);

  // Clearing inputPortName/latestPitch here matters — without it, the
  // debug screen kept showing the last-known mic name and pitch reading
  // after stopping, which read as "the app still thinks it's listening"
  // (a real report from on-device testing 2026-09-14) even though it had
  // actually stopped — this was a stale-UI bug, not an engine bug.
  const stop = useCallback(async () => {
    try {
      await Tune2MeAudioEngine.stopListening();
    } catch (error) {
      setLastError(error instanceof Error ? error.message : String(error));
    }
    setIsListening(false);
    setInputPortName(null);
    clearReading();
  }, [clearReading]);

  return { latestPitch, inputPortName, isListening, lastError, start, stop, clearReading };
}
