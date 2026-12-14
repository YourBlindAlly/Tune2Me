import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Tune2MeAudioEngine, { AudioInput } from './Tune2MeAudioEngineModule';
import { subscribeToRouteChange } from './pitchEventBus';
import { inputChangeMessage } from './inputChangeMessage';

const STORAGE_KEY = 'tune2me.inputUid';

// The inputs iOS reports, and the user's remembered choice between them.
export function useAudioInputs() {
  const [inputs, setInputs] = useState<AudioInput[]>([]);
  const [inputError, setInputError] = useState<string | null>(null);
  const inputsRef = useRef<AudioInput[]>([]);
  // Only the newest refresh may apply its result.
  const requestId = useRef(0);

  const refresh = useCallback(async (announce: boolean) => {
    const id = ++requestId.current;
    try {
      const next = await Tune2MeAudioEngine.listInputs();
      if (id !== requestId.current) return;
      const message = announce ? inputChangeMessage(inputsRef.current, next) : null;
      inputsRef.current = next;
      setInputs(next);
      setInputError(null);
      if (message) AccessibilityInfo.announceForAccessibility(message);
    } catch (error) {
      setInputError(error instanceof Error ? error.message : String(error));
    }
  }, []);

  useEffect(() => {
    const restore = async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        await Tune2MeAudioEngine.setInput(saved);
      } catch (error) {
        setInputError(error instanceof Error ? error.message : String(error));
      }
      await refresh(false);
    };
    restore();
    return subscribeToRouteChange(() => {
      refresh(true);
    });
  }, [refresh]);

  const chooseInput = useCallback(
    async (input: AudioInput) => {
      const uid = input.isBuiltIn ? null : input.uid;
      try {
        await Tune2MeAudioEngine.setInput(uid);
        if (uid) await AsyncStorage.setItem(STORAGE_KEY, uid);
        else await AsyncStorage.removeItem(STORAGE_KEY);
      } catch (error) {
        setInputError(error instanceof Error ? error.message : String(error));
      }
      await refresh(false);
    },
    [refresh],
  );

  const activeInput = inputs.find((input) => input.isActive) ?? null;

  return { inputs, activeInput, chooseInput, inputError };
}
