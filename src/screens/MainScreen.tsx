import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Speech from 'expo-speech';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Tune2MeAudioEngine from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import { usePitchDetection } from '../../modules/tune2me-audio-engine/src/usePitchDetection';
import { useAudioInputs } from '../../modules/tune2me-audio-engine/src/useAudioInputs';
import { isInTune, phrase, readNote } from '../pitch/noteReading';
import { useSpokenReadings } from '../pitch/useSpokenReadings';
import { announce } from '../pitch/announcer';
import CycleControl from '../components/CycleControl';
import { useSavedSettings } from '../settings/savedSettings';
import { detectionRange, midiToHz } from '../tunings/tunings';

// How long the green or red screen stays after the last note was heard.
const INDICATOR_HOLD_MS = 4000;
// Lets VoiceOver finish repeating the button's name before the reading.
const SPEAK_DELAY_MS = 600;
const HIT_SLOP = { top: 14, bottom: 14, left: 14, right: 14 };

type Props = { onOpenTestTools: () => void };

export default function MainScreen({ onOpenTestTools }: Props) {
  const { loaded, tuning, stepTuning, speakReadings, toggleSpeakReadings } = useSavedSettings();
  const { inputs, activeInput, chooseInput, inputError } = useAudioInputs();
  const { latestPitch, isListening, lastError, start, stop, clearReading } = usePitchDetection(
    tuning?.notes.map(midiToHz) ?? [],
  );
  const reading = latestPitch ? readNote(latestPitch.frequencyHz, tuning) : null;
  useSpokenReadings(latestPitch?.frequencyHz ?? null, latestPitch?.timestamp ?? null, tuning, speakReadings);

  useEffect(() => {
    const { minHz, maxHz } = detectionRange(tuning);
    Tune2MeAudioEngine.setPitchRange(minHz, maxHz);
    clearReading();
  }, [tuning, clearReading]);

  const [isFresh, setIsFresh] = useState(false);
  useEffect(() => {
    if (!latestPitch) {
      setIsFresh(false);
      return;
    }
    setIsFresh(true);
    const timer = setTimeout(() => setIsFresh(false), INDICATOR_HOLD_MS);
    return () => clearTimeout(timer);
  }, [latestPitch]);

  // Both hands are on the instrument, so don't let the phone lock mid-tune.
  useEffect(() => {
    if (!isListening) return;
    activateKeepAwakeAsync('listening').catch(() => {});
    return () => {
      deactivateKeepAwake('listening').catch(() => {});
    };
  }, [isListening]);

  const toggleListening = () => (isListening ? stop() : start());

  const stepInput = (step: number) => {
    if (inputs.length === 0) return;
    const current = inputs.findIndex((input) => input.uid === activeInput?.uid);
    chooseInput(inputs[(current + step + inputs.length) % inputs.length]);
    clearReading();
  };

  const speakReading = async () => {
    const message = reading ? phrase(reading) : 'No note yet';
    if (await AccessibilityInfo.isScreenReaderEnabled()) {
      setTimeout(() => announce(message), SPEAK_DELAY_MS);
    } else {
      Speech.speak(message, { useApplicationAudioSession: false });
    }
  };

  const openTestTools = async () => {
    await stop();
    onOpenTestTools();
  };

  // The saved instrument appears first time, rather than a default that changes.
  if (!loaded) return null;

  const shown = reading && isFresh ? reading : null;
  const background = !shown ? '#fff' : isInTune(shown) ? '#146c2e' : '#a3121f';
  const ink = shown ? '#fff' : '#111';
  const symbol = !shown ? '' : isInTune(shown) ? '✓' : shown.cents < 0 ? '▲' : '▼';
  const error = lastError ?? inputError;

  return (
    // VoiceOver's two-finger double tap starts and stops listening from anywhere.
    <View style={styles.screen} onMagicTap={toggleListening}>
    <SafeAreaView style={[styles.screen, { backgroundColor: background }]} edges={['top', 'bottom']}>
      <StatusBar style={shown ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={styles.container}>
        <CycleControl label="Instrument" value={tuning?.name ?? 'Chromatic'} onStep={stepTuning} />

        <Pressable
          onPress={toggleListening}
          onAccessibilityAction={(event) => {
            const action = event.nativeEvent.actionName;
            if (action === 'increment' || action === 'decrement') toggleListening();
          }}
          style={styles.listenButton}
          accessibilityRole="adjustable"
          accessibilityLabel="Listening"
          accessibilityValue={{ text: isListening ? 'On' : 'Off' }}
          accessibilityHint="Swipe up or down to toggle, or double tap"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          hitSlop={HIT_SLOP}
        >
          <Text style={styles.listenText}>{isListening ? 'Stop Listening' : 'Start Listening'}</Text>
        </Pressable>

        {/* The label stays fixed so VoiceOver doesn't re-read every change. */}
        <Pressable
          onPress={speakReading}
          style={styles.reading}
          accessibilityRole="button"
          accessibilityLabel="Speak reading"
        >
          <Text style={[styles.symbol, { color: ink }]}>{symbol}</Text>
          <Text style={[styles.note, { color: ink }]}>{reading?.note ?? 'No note yet'}</Text>
          <Text style={[styles.detail, { color: ink }]}>{reading ? phrase(reading).replace(`${reading.note}, `, '') : ''}</Text>
        </Pressable>

        {error && (
          <Text style={styles.errorText} accessibilityLiveRegion="polite">
            Error: {error}
          </Text>
        )}

        <CycleControl label="Speak readings" value={speakReadings ? 'On' : 'Off'} onStep={toggleSpeakReadings} />
        <CycleControl label="Input" value={activeInput?.name ?? 'Unknown'} onStep={stepInput} />

        <View style={styles.spacer} />
        <Pressable onPress={openTestTools} style={styles.plainButton} accessibilityRole="button" hitSlop={HIT_SLOP}>
          <Text style={styles.plainText}>Test tools</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { flexGrow: 1, padding: 20, gap: 14 },
  listenButton: {
    backgroundColor: '#1a4fd6',
    borderColor: '#fff',
    borderWidth: 2,
    borderRadius: 10,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenText: { color: '#fff', fontSize: 22, fontWeight: '700' },
  reading: { minHeight: 260, alignItems: 'center', justifyContent: 'center' },
  symbol: { fontSize: 72, fontWeight: '700' },
  note: { fontSize: 56, fontWeight: '800', textAlign: 'center' },
  detail: { fontSize: 28, fontWeight: '600', textAlign: 'center' },
  errorText: { backgroundColor: '#fff', color: '#b00020', fontSize: 15, fontWeight: '600', padding: 10 },
  spacer: { flexGrow: 1 },
  plainButton: { backgroundColor: '#fff', borderRadius: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  plainText: { color: '#1a4fd6', fontSize: 16, fontWeight: '600' },
});
