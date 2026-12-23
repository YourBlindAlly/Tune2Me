import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Tune2MeAudioEngine, { AudioInput } from './Tune2MeAudioEngineModule';
import { subscribeToRouteChange } from './pitchEventBus';
import { nameInputs } from './inputNames';
import { inputChangeMessage } from './inputChangeMessage';
import { InputAnswers, inputToOffer } from './inputOffer';

const STORAGE_KEY = 'tune2me.inputUid';
const ANSWERS_KEY = 'tune2me.inputAnswers';

async function loadAnswers(): Promise<InputAnswers> {
  try {
    return JSON.parse((await AsyncStorage.getItem(ANSWERS_KEY)) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

// The inputs iOS reports, and the user's remembered choice between them.
export function useAudioInputs() {
  const [inputs, setInputs] = useState<AudioInput[]>([]);
  const [inputError, setInputError] = useState<string | null>(null);
  const inputsRef = useRef<AudioInput[]>([]);
  const [answers, setAnswers] = useState<InputAnswers | null>(null);
  const answersRef = useRef<InputAnswers>({});

  const remember = useCallback((uids: string[], use: boolean) => {
    const next = { ...answersRef.current };
    for (const uid of uids) next[uid] = use;
    answersRef.current = next;
    setAnswers(next);
    AsyncStorage.setItem(ANSWERS_KEY, JSON.stringify(next)).catch(() => {});
  }, []);
  // Only the newest refresh may apply its result.
  const requestId = useRef(0);

  const refresh = useCallback(async (announce: boolean) => {
    const id = ++requestId.current;
    try {
      const next = nameInputs(await Tune2MeAudioEngine.listInputs());
      if (id !== requestId.current) return;
      const offered = inputToOffer(next, answersRef.current);
      const changed = announce ? inputChangeMessage(inputsRef.current, next) : null;
      const message = changed && offered ? `${changed} To use ${offered.name}, choose it on the main screen.` : changed;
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
      answersRef.current = await loadAnswers();
      setAnswers(answersRef.current);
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
      // Only the automatic choice is remembered as nothing.
      const uid = input.isBuiltIn && !input.mic ? null : input.uid;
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
  // Something plugged in that hasn't been asked about yet.
  const offer = answers ? inputToOffer(inputs, answers) : null;

  const acceptOffer = () => {
    if (!offer) return;
    remember([offer.uid], true);
    chooseInput(offer);
  };
  const declineOffer = () => {
    if (offer) remember([offer.uid], false);
  };
  // Choosing by hand also answers the question for what is plugged in.
  const pickInput = (input: AudioInput) => {
    remember(
      inputs.filter((other) => !other.isBuiltIn).map((other) => other.uid),
      false,
    );
    if (!input.isBuiltIn) remember([input.uid], true);
    return chooseInput(input);
  };

  return { inputs, activeInput, chooseInput: pickInput, inputError, offer, acceptOffer, declineOffer };
}
