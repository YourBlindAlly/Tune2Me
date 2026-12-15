import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import Tune2MeAudioEngine from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import CycleControl from './CycleControl';
import { announce } from '../pitch/announcer';
import { nextChoice } from '../settings/choices';

// An experiment for tracking down clipped speech. It says ten note names the
// way the tuner does, with the audio settings the listener picks, so each can
// be tried and compared by ear.

const VOICES = ['VoiceOver announcement', 'App voice, app audio', 'App voice, system audio'] as const;
const BUFFERS = [
  { name: 'Normal', seconds: null },
  { name: 'Short, 5 milliseconds', seconds: 0.005 },
  { name: 'Long, 40 milliseconds', seconds: 0.04 },
] as const;
const LETTERS = ['B', 'C', 'D', 'E', 'G'];
const PHRASES = 10;
const GAP_MS = 3000;

export default function SpeechTest() {
  const [voice, setVoice] = useState<(typeof VOICES)[number]>(VOICES[0]);
  const [noise, setNoise] = useState(false);
  const [bufferName, setBufferName] = useState<string>(BUFFERS[0].name);
  const [running, setRunning] = useState(false);
  const run = useRef(0);

  const stepNoise = () => {
    Tune2MeAudioEngine.setKeepAwakeNoise(!noise);
    setNoise(!noise);
  };

  const stepBuffer = (step: number) => {
    const names = BUFFERS.map((buffer) => buffer.name);
    const next = BUFFERS.find((buffer) => buffer.name === nextChoice(names, bufferName, step))!;
    if (next.seconds !== null) Tune2MeAudioEngine.setIOBufferDuration(next.seconds);
    setBufferName(next.name);
  };

  const stop = () => {
    run.current++;
    setRunning(false);
  };
  useEffect(() => stop, []);

  const say = (text: string) => {
    if (voice === VOICES[0]) announce(text);
    else Speech.speak(text, { useApplicationAudioSession: voice === VOICES[1] });
  };

  const start = async () => {
    const token = ++run.current;
    setRunning(true);
    for (let i = 0; i < PHRASES; i++) {
      if (token !== run.current) return;
      const letter = LETTERS[Math.floor(Math.random() * LETTERS.length)];
      say(`${letter}, ${1 + Math.floor(Math.random() * 30)} cents flat`);
      await new Promise((resolve) => setTimeout(resolve, GAP_MS));
    }
    if (token === run.current) setRunning(false);
  };

  return (
    <View style={styles.box}>
      <Text style={styles.heading}>Speech test</Text>
      <CycleControl label="Voice" value={voice} onStep={(step) => setVoice((v) => nextChoice(VOICES, v, step))} />
      <CycleControl label="Keep-awake noise" value={noise ? 'On' : 'Off'} onStep={stepNoise} />
      <CycleControl label="Audio step length" value={bufferName} onStep={stepBuffer} />
      <Pressable
        onPress={running ? stop : start}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={running ? 'Stop speech test' : 'Run speech test'}
        accessibilityHint="Says ten note readings, one every three seconds"
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <Text style={styles.buttonText}>{running ? 'Stop speech test' : 'Run speech test'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  heading: { fontSize: 18, fontWeight: '600', marginTop: 8 },
  button: {
    backgroundColor: '#B3470F',
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  buttonText: { color: '#F3E6CC', fontSize: 16, fontWeight: '600' },
});
