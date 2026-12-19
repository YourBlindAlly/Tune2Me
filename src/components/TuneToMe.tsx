import { Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Tune2MeAudioEngine, { PitchDetectedEvent } from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import CycleControl from './CycleControl';
import PentagonFrame from './PentagonFrame';
import RegularPentagon from './RegularPentagon';
import { announce, holdQuiet } from '../pitch/announcer';
import { bigBump, smallBump } from '../haptics/haptics';
import { IN_TUNE_CENTS, spokenName } from '../pitch/noteReading';
import { GuideStep, cents, createHoldDetector, guideSteps } from '../guided/guidedSteps';
import { TONE_SECONDS, ToneStyleId } from '../tones/toneStyles';
import { MAX_FONT_SCALE, colors, fonts } from '../theme/theme';
import { useStopOnBackground } from '../settings/useStopOnBackground';
import { Tuning, midiToHz } from '../tunings/tunings';

// Tune to Me: plays a string's note, listens for the string to match it, plays
// a short confirming pluck at that exact pitch, then moves on to the next string.
// Nothing is spoken while it listens, so VoiceOver never talks over the mic.

type Phase = 'idle' | 'announcing' | 'tone' | 'listening' | 'confirmed' | 'done';
export type Indicator = 'none' | 'good' | 'off';

const ANNOUNCE_MS = 1500;
// Longer than the tone, so the mic never hears the end of it.
const TONE_TAIL_MS = 400;
// If the string hasn't been matched by now, the tone plays again.
const LISTEN_MS = 12000;
// A short high ping, not the note again, so it can't be mistaken for the tone.
const CONFIRM_SECONDS = 0.6;
const AFTER_CONFIRM_MS = 1300;
// Two octaves up, or one when that would be shrill on a small speaker.
const PING_MAX_HZ = 2200;
const READING_FRESH_MS = 2000;

const STATUS: Record<Phase, string> = {
  idle: 'Not started',
  announcing: 'Get ready',
  tone: 'Listen to the tone',
  listening: 'Play the string',
  confirmed: 'In tune',
  done: 'All in tune',
};

type Props = {
  tuning: Tuning;
  toneStyle: ToneStyleId;
  keepInBackground: boolean;
  latestPitch: PitchDetectedEvent | null;
  isListening: boolean;
  startListening: () => Promise<void>;
  stopListening: () => Promise<void>;
  /** Lets the screen start or stop from outside (the two-finger double tap). */
  registerAction: (toggle: () => void) => void;
  onIndicator: (indicator: Indicator) => void;
  onError: (message: string | null) => void;
  /** Lets the screen move VoiceOver focus to the Tune to me control. */
  focusRef?: Ref<View>;
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export default function TuneToMe(props: Props) {
  const { tuning, toneStyle, latestPitch, startListening, stopListening, registerAction, onIndicator, onError } = props;
  const steps = useMemo(() => guideSteps(tuning), [tuning]);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [stepIndex, setStepIndex] = useState(0);
  const [offBy, setOffBy] = useState<number | null>(null);

  const run = useRef(0);
  const hold = useRef(createHoldDetector()).current;
  const waiter = useRef<{ step: GuideStep; finish: (ok: boolean) => void } | null>(null);
  const isListeningRef = useRef(props.isListening);
  isListeningRef.current = props.isListening;
  const toneStyleRef = useRef(toneStyle);
  toneStyleRef.current = toneStyle;

  // Each new reading, while waiting for a string, is checked against the step.
  useEffect(() => {
    const current = waiter.current;
    if (!latestPitch || !current) return;
    const off = cents(latestPitch.frequencyHz, current.step);
    setOffBy(off);
    if (hold.push(off, Date.now())) current.finish(true);
  }, [latestPitch, hold]);

  // The last reading is forgotten after a moment, so the colour doesn't linger.
  useEffect(() => {
    if (offBy === null) return;
    const timer = setTimeout(() => setOffBy(null), READING_FRESH_MS);
    return () => clearTimeout(timer);
  }, [offBy]);

  const waitForMatch = (step: GuideStep) =>
    new Promise<boolean>((resolve) => {
      hold.reset();
      const timer = setTimeout(() => {
        waiter.current = null;
        resolve(false);
      }, LISTEN_MS);
      waiter.current = {
        step,
        finish: (ok) => {
          clearTimeout(timer);
          waiter.current = null;
          resolve(ok);
        },
      };
    });

  const playTone = async (midi: number, seconds: number, style: string) => {
    holdQuiet(seconds * 1000 + TONE_TAIL_MS);
    await Tune2MeAudioEngine.playTone(midiToHz(midi), seconds, style);
  };

  const begin = async (from: number, announceFirst: boolean) => {
    const token = ++run.current;
    const alive = () => token === run.current;
    waiter.current?.finish(false);
    setRunning(true);
    smallBump();
    onError(null);
    try {
      if (!isListeningRef.current) await startListening();
      for (let index = from; index < steps.length; index++) {
        if (!alive()) return;
        const step = steps[index];
        setStepIndex(index);
        if (announceFirst || index !== from) {
          setPhase('announcing');
          announce(spokenName(step.label));
          await wait(ANNOUNCE_MS);
        }
        let matched = false;
        while (!matched) {
          if (!alive()) return;
          setPhase('tone');
          await playTone(step.midis[0], TONE_SECONDS / 2, toneStyleRef.current);
          await wait((TONE_SECONDS / 2) * 1000 + TONE_TAIL_MS);
          if (!alive()) return;
          setPhase('listening');
          matched = await waitForMatch(step);
        }
        if (!alive()) return;
        setPhase('confirmed');
        bigBump();
        const noteHz = midiToHz(step.midis[0]);
        const pingHz = noteHz * 4 > PING_MAX_HZ ? noteHz * 2 : noteHz * 4;
        holdQuiet(CONFIRM_SECONDS * 1000 + TONE_TAIL_MS);
        await Tune2MeAudioEngine.playTone(pingHz, CONFIRM_SECONDS, 'ping');
        await wait(AFTER_CONFIRM_MS);
      }
      if (!alive()) return;
      setPhase('done');
      announce('All strings in tune');
      await stopListening();
      setRunning(false);
    } catch (error) {
      if (!alive()) return;
      onError(error instanceof Error ? error.message : String(error));
      setRunning(false);
      setPhase('idle');
    }
  };

  const halt = useCallback(async () => {
    run.current++;
    waiter.current?.finish(false);
    Tune2MeAudioEngine.stopTone();
    setRunning(false);
    setPhase('idle');
    setOffBy(null);
    await stopListening();
  }, [stopListening]);

  useStopOnBackground(props.keepInBackground, () => {
    if (running) halt();
  });

  const toggle = () => {
    if (running) halt();
    else begin(phase === 'done' ? 0 : stepIndex, true);
  };
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  useEffect(() => registerAction(() => toggleRef.current()), [registerAction]);

  // Leaving the mode, or changing instrument, stops everything.
  const haltRef = useRef(halt);
  haltRef.current = halt;
  useEffect(() => () => void haltRef.current(), []);
  useEffect(() => {
    setStepIndex(0);
    if (run.current > 0) haltRef.current();
  }, [tuning]);

  const pickString = (step: number) => {
    const next = (stepIndex + step + steps.length) % steps.length;
    setStepIndex(next);
    if (running) begin(next, true);
  };

  const step = steps[Math.min(stepIndex, steps.length - 1)];
  const inTune = phase === 'confirmed' || phase === 'done' || (offBy !== null && Math.abs(offBy) <= IN_TUNE_CENTS);
  const symbol =
    phase === 'confirmed' || phase === 'done' ? '✓' : phase !== 'listening' || offBy === null ? '' : inTune ? '✓' : offBy < 0 ? '▲' : '▼';

  const indicator: Indicator =
    phase === 'confirmed' || phase === 'done' ? 'good' : phase === 'listening' && offBy !== null ? (inTune ? 'good' : 'off') : 'none';
  useEffect(() => onIndicator(indicator), [indicator, onIndicator]);

  return (
    <>
      <Pressable
        ref={props.focusRef}
        onPress={toggle}
        onAccessibilityAction={(event) => {
          const action = event.nativeEvent.actionName;
          // Swipe up starts, swipe down stops.
          if ((action === 'increment' && !running) || (action === 'decrement' && running)) toggle();
        }}
        accessibilityRole="adjustable"
        accessibilityLabel="Tune to me"
        accessibilityValue={{ text: running ? 'On' : 'Off' }}
        accessibilityHint="Swipe up to start, down to stop, or double tap"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <PentagonFrame fill={colors.burntOrange} stroke={colors.cream} style={styles.startFrame}>
          <Text style={styles.startText} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            {running ? 'Stop' : phase === 'done' ? 'Start Again' : 'Start Tune to Me'}
          </Text>
        </PentagonFrame>
      </Pressable>

      {/* Fixed label, so VoiceOver doesn't re-read every change; double tap plays the tone again. */}
      <Pressable
        onPress={() => running && begin(stepIndex, false)}
        accessibilityRole="button"
        accessibilityLabel="Play the tone again"
        accessibilityState={{ disabled: !running }}
      >
        <RegularPentagon>
          <Text style={styles.symbol} maxFontSizeMultiplier={MAX_FONT_SCALE}>{symbol}</Text>
          <Text style={styles.note} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            {step?.label ?? ''}
          </Text>
          <Text style={styles.detail} adjustsFontSizeToFit numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            {STATUS[phase]}
          </Text>
        </RegularPentagon>
      </Pressable>

      <CycleControl label="String" value={`${stepIndex + 1} of ${steps.length}, ${step?.label ?? ''}`} onStep={pickString} />
    </>
  );
}

const styles = StyleSheet.create({
  startFrame: { minHeight: 76 },
  startText: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 24 },
  symbol: { color: colors.cream, fontFamily: fonts.display, fontSize: 44, lineHeight: 50 },
  note: { color: colors.cream, fontFamily: fonts.display, fontSize: 60, textAlign: 'center', maxWidth: '70%' },
  detail: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 24, textAlign: 'center', maxWidth: '60%' },
});
