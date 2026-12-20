import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Application from 'expo-application';
import CycleControl from '../components/CycleControl';
import MeanderBorder from '../components/MeanderBorder';
import PentagonFrame from '../components/PentagonFrame';
import { ROOM_NOISE_NAMES, useSavedSettings } from '../settings/savedSettings';
import { PAN_NAMES, SPEED_NAMES, VOICE_NAMES } from '../speech/speechSettings';
import { TONE_LENGTHS, TONE_LENGTH_NAMES, toneStyleName } from '../tones/toneStyles';
import { MAX_FONT_SCALE, colors, fonts } from '../theme/theme';

type Props = {
  /** The main screen's own settings, so a change is in place on the way back. */
  settings: ReturnType<typeof useSavedSettings>;
  inputName: string;
  onStepInput: (step: number) => void;
  onClose: () => void;
};

// Things set once and left alone.
export default function SettingsScreen({ settings, inputName, onStepInput, onClose }: Props) {
  const { speakReadings, setSpeaking, voice, stepVoice, speed, stepSpeed, toneStyle, stepToneStyle } = settings;
  const { toneLength, setLength, referenceA, stepReferenceA, keepInBackground, setKeepInBackground, haptics, setHapticsOn, roomNoise, stepRoomNoise } = settings;
  const { pan, stepPan } = settings;
  return (
    // VoiceOver's two-finger scrub goes back.
    <View style={styles.screen} onAccessibilityEscape={onClose} collapsable={false}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.container}>
          <Pressable onPress={onClose} accessibilityRole="button">
            <PentagonFrame fill={colors.burntOrange} stroke={colors.cream}>
              <Text style={styles.back} maxFontSizeMultiplier={MAX_FONT_SCALE}>Back</Text>
            </PentagonFrame>
          </Pressable>
          <Text style={styles.title} accessibilityRole="header">
            Settings
          </Text>
          <MeanderBorder />
          <CycleControl
            label="Speak readings"
            value={speakReadings ? 'On' : 'Off'}
            hint="Swipe up for on, down for off"
            onStep={(step) => setSpeaking(step > 0)}
            onTap={() => setSpeaking(!speakReadings)}
          />
          <CycleControl label="Voice" value={VOICE_NAMES[voice]} onStep={stepVoice} />
          <CycleControl
            label="Speech speed"
            value={SPEED_NAMES[speed]}
            hint="Swipe up for faster, down for slower"
            onStep={stepSpeed}
            onTap={() => stepSpeed(1, true)}
          />
          <CycleControl
            label="Pan app sound"
            value={PAN_NAMES[pan]}
            hint="Swipe up for right, down for left"
            onStep={stepPan}
            onTap={() => stepPan(1, true)}
          />
          <CycleControl label="Input" value={inputName} onStep={onStepInput} />
          <CycleControl label="Tone sound" value={toneStyleName(toneStyle)} onStep={stepToneStyle} />
          <CycleControl
            label="Tone length"
            value={TONE_LENGTH_NAMES[toneLength]}
            hint="Swipe up for longer, down for shorter"
            onStep={(step) => setLength(TONE_LENGTHS[Math.min(TONE_LENGTHS.length - 1, Math.max(0, TONE_LENGTHS.indexOf(toneLength) + step))])}
            onTap={() => setLength(TONE_LENGTHS[(TONE_LENGTHS.indexOf(toneLength) + 1) % TONE_LENGTHS.length])}
          />
          <CycleControl
            label="Reference A"
            value={`${referenceA} Hz`}
            hint="Swipe up for higher, down for lower"
            onStep={stepReferenceA}
            onTap={() => stepReferenceA(1, true)}
          />
          <CycleControl
            label="Keep going in background"
            value={keepInBackground ? 'On' : 'Off'}
            hint="Swipe up for on, down for off"
            onStep={(step) => setKeepInBackground(step > 0)}
            onTap={() => setKeepInBackground(!keepInBackground)}
          />
          <CycleControl
            label="Room noise"
            value={ROOM_NOISE_NAMES[roomNoise]}
            hint="Swipe up for a louder room, down for a quieter one"
            onStep={stepRoomNoise}
            onTap={() => stepRoomNoise(1, true)}
          />
          <CycleControl
            label="Haptics"
            value={haptics ? 'On' : 'Off'}
            hint="Swipe up for on, down for off"
            onStep={(step) => setHapticsOn(step > 0)}
            onTap={() => setHapticsOn(!haptics)}
          />
          <Text style={styles.version} maxFontSizeMultiplier={MAX_FONT_SCALE}>
            Version {Application.nativeApplicationVersion}, build {Application.nativeBuildVersion}
          </Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.walnut },
  container: { padding: 20, gap: 16 },
  back: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 22 },
  title: { color: colors.cream, fontFamily: fonts.display, fontSize: 34 },
  version: { color: colors.creamDim, fontFamily: fonts.body, fontSize: 14, textAlign: 'center' },
});
