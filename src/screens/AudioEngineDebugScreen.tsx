import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Speech from 'expo-speech';
import Tune2MeAudioEngine from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import { usePitchDetection } from '../../modules/tune2me-audio-engine/src/usePitchDetection';
import { useAudioInputs } from '../../modules/tune2me-audio-engine/src/useAudioInputs';
import { requireMicrophonePermission } from '../../modules/tune2me-audio-engine/src/microphonePermission';
import { phrase, readNote } from '../pitch/noteReading';
import { useSpokenReadings } from '../pitch/useSpokenReadings';
import CycleControl from '../components/CycleControl';
import SpeechTest from '../components/SpeechTest';
import { TUNINGS, detectionRange, midiToHz } from '../tunings/tunings';

// null is "Chromatic": the nearest note of any kind, no narrowing to an instrument.
const TUNING_CHOICES = [...TUNINGS, null];

// Test screen for the native audio engine: raw readings, test tones and the
// play-while-listening experiment. Reached from the main screen.
export default function AudioEngineDebugScreen({ onClose }: { onClose: () => void }) {
  const { inputs, activeInput, chooseInput, inputError } = useAudioInputs();
  const [tuningIndex, setTuningIndex] = useState(0);
  const tuning = TUNING_CHOICES[tuningIndex];
  const { latestPitch, inputPortName, isListening, lastError, start, stop, clearReading } = usePitchDetection(
    tuning?.notes.map(midiToHz) ?? [],
  );
  const [speakReadings, setSpeakReadings] = useState(true);
  const reading = latestPitch ? readNote(latestPitch.frequencyHz, tuning) : null;
  const noteText = reading ? phrase(reading) : null;
  useSpokenReadings(latestPitch?.frequencyHz ?? null, latestPitch?.timestamp ?? null, tuning, speakReadings);

  useEffect(() => {
    const { minHz, maxHz } = detectionRange(tuning);
    Tune2MeAudioEngine.setPitchRange(minHz, maxHz);
    clearReading();
  }, [tuning, clearReading]);

  const stepTuning = (step: number) =>
    setTuningIndex((index) => (index + step + TUNING_CHOICES.length) % TUNING_CHOICES.length);

  const stepInput = (step: number) => {
    if (inputs.length === 0) return;
    const current = inputs.findIndex((input) => input.uid === activeInput?.uid);
    chooseInput(inputs[(current + step + inputs.length) % inputs.length]);
    clearReading();
  };
  const [toneFrequencyText, setToneFrequencyText] = useState('440');
  const [toneError, setToneError] = useState<string | null>(null);
  const [isDroneActive, setIsDroneActive] = useState(false);
  const [droneError, setDroneError] = useState<string | null>(null);

  // The pitch readout updates up to ~15 times a second. If this Text held
  // a content-tracking accessibilityLabel, VoiceOver would try to
  // re-announce it every update while focused — an unintelligible mess.
  // Instead the label stays fixed, and "Speak Current Reading" reads the
  // latest values once, on demand. See AGENTS.md.
  const speakCurrentReading = () => {
    const parts: string[] = [];
    parts.push(`Input: ${activeInput?.name ?? inputPortName ?? 'unknown'}`);
    if (latestPitch) {
      parts.push(noteText!);
      parts.push(`${latestPitch.frequencyHz.toFixed(1)} hertz`);
      parts.push(`confidence ${(latestPitch.confidence * 100).toFixed(0)} percent`);
      parts.push(`level ${latestPitch.rmsLevel.toFixed(3)}`);
    } else {
      parts.push('No pitch detected yet');
    }
    if (lastError) parts.push(`Last error: ${lastError}`);
    Speech.speak(parts.join(', '), { useApplicationAudioSession: false });
  };

  // Nothing keeps sounding or listening once this screen is gone.
  const close = async () => {
    await stop();
    if (isDroneActive) await Tune2MeAudioEngine.stopDroneListening();
    Tune2MeAudioEngine.stopTone();
    onClose();
  };

  const handleToggleListening = async () => {
    if (isListening) {
      await stop();
    } else {
      await start();
    }
  };

  const playTestTone = async (durationSeconds: number) => {
    const frequency = parseFloat(toneFrequencyText);
    if (!Number.isFinite(frequency) || frequency <= 0) return;
    try {
      await Tune2MeAudioEngine.playTone(frequency, durationSeconds, 'warm');
      setToneError(null);
    } catch (error) {
      setToneError(error instanceof Error ? error.message : String(error));
    }
  };

  // Mode 3's "drone" experiment — tone plays continuously WHILE listening,
  // using voice processing (echo cancellation) to try to stay loud. See
  // Tune2MeAudioEngineModule.swift's startDroneListening comment.
  const toggleDrone = async () => {
    if (isDroneActive) {
      await Tune2MeAudioEngine.stopDroneListening();
      setIsDroneActive(false);
      return;
    }
    const frequency = parseFloat(toneFrequencyText);
    if (!Number.isFinite(frequency) || frequency <= 0) return;
    try {
      await requireMicrophonePermission();
      await Tune2MeAudioEngine.startDroneListening(frequency);
      setIsDroneActive(true);
      setDroneError(null);
    } catch (error) {
      setDroneError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <View style={styles.screen} onAccessibilityEscape={close} collapsable={false}>
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Pressable onPress={close} style={styles.button} accessibilityRole="button" hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
        <Text style={styles.buttonText}>Back</Text>
      </Pressable>
      <Text style={styles.title}>Test Tools</Text>

      <CycleControl label="Input" value={activeInput?.name ?? 'Unknown'} onStep={stepInput} />
      <CycleControl label="Tuning" value={tuning?.name ?? 'Chromatic'} onStep={stepTuning} />
      <CycleControl label="Speak readings" value={speakReadings ? 'On' : 'Off'} onStep={() => setSpeakReadings((on) => !on)} />

      <SpeechTest />

      <View accessible accessibilityLabel="Live pitch reading — use Speak Current Reading for a spoken value">
        <Text style={styles.readout}>
          {latestPitch
            ? `${latestPitch.frequencyHz.toFixed(1)} Hz  |  confidence ${(latestPitch.confidence * 100).toFixed(0)}%  |  level ${latestPitch.rmsLevel.toFixed(3)}`
            : 'No pitch detected yet'}
        </Text>
      </View>

      <View accessible accessibilityLabel="Note reading">
        <Text style={styles.note}>{noteText ?? 'No note yet'}</Text>
      </View>

      {(lastError || inputError || toneError || droneError) && (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          Error: {lastError ?? inputError ?? toneError ?? droneError}
        </Text>
      )}

      {/* An adjustable-role swipe control, not a plain button. Rusty's own
          diagnosis: a double-tap-to-activate button is easy to miss under
          VoiceOver (an imprecise tap can silently not register), and this
          debug screen surfaced exactly that unreliability. VoiceOver's
          swipe-up/down-while-focused gesture (fired as onAccessibilityAction
          'increment'/'decrement') doesn't have that ambiguity, and it's the
          same mechanism the real Mode-switch toggle is planned to use — see
          AGENTS.md. Still tappable for sighted use, so it's never
          swipe-only. */}
      <Pressable
        onPress={handleToggleListening}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'increment' || event.nativeEvent.actionName === 'decrement') {
            handleToggleListening();
          }
        }}
        style={styles.button}
        accessibilityRole="adjustable"
        accessibilityLabel="Listening"
        accessibilityValue={{ text: isListening ? 'On' : 'Off' }}
        accessibilityHint="Swipe up or down to toggle, or double tap"
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <Text style={styles.buttonText}>{isListening ? 'Stop Listening' : 'Start Listening'}</Text>
      </Pressable>

      <Pressable
        onPress={speakCurrentReading}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Speak current reading"
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <Text style={styles.buttonText}>Speak Current Reading</Text>
      </Pressable>

      <View style={styles.divider} />

      <Text style={styles.sectionLabel}>Test Tone</Text>
      <TextInput
        style={styles.input}
        value={toneFrequencyText}
        onChangeText={setToneFrequencyText}
        keyboardType="decimal-pad"
        accessibilityLabel="Test tone frequency in hertz"
        placeholder="440"
      />
      <Pressable
        onPress={() => playTestTone(1.5)}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Play reference tone"
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <Text style={styles.buttonText}>Play Reference Tone</Text>
      </Pressable>
      <Pressable
        onPress={() => playTestTone(0.3)}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Play confirmation pluck"
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <Text style={styles.buttonText}>Play Confirmation Pluck</Text>
      </Pressable>
      <Pressable
        onPress={() => Tune2MeAudioEngine.stopTone()}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Stop tone"
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <Text style={styles.buttonText}>Stop Tone</Text>
      </Pressable>

      <View style={styles.divider} />

      <Text style={styles.sectionLabel}>Mode 3 Drone Test (simultaneous play + listen)</Text>
      <Pressable
        onPress={toggleDrone}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={isDroneActive ? 'Stop drone' : 'Start drone'}
        hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      >
        <Text style={styles.buttonText}>{isDroneActive ? 'Stop Drone' : 'Start Drone (Simultaneous)'}</Text>
      </Pressable>
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F3E6CC',
  },
  container: {
    padding: 20,
    paddingTop: 60,
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 8,
  },
  readout: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  note: {
    fontSize: 32,
    fontWeight: '700',
  },
  errorText: {
    fontSize: 15,
    color: '#6E1423',
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 8,
  },
  divider: {
    height: 1,
    backgroundColor: '#ccc',
    marginVertical: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#14736F',
    borderRadius: 6,
    padding: 10,
    fontSize: 16,
  },
  button: {
    backgroundColor: '#14736F',
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
