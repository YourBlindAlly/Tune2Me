import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Tune2MeAudioEngine from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import PentagonFrame from './PentagonFrame';
import { stringName, noteName } from '../pitch/noteReading';
import { TONE_SECONDS, ToneStyleId } from '../tones/toneStyles';
import { MAX_FONT_SCALE, colors, fonts } from '../theme/theme';
import { Tuning, midiToHz } from '../tunings/tunings';

type Props = {
  tuning: Tuning;
  toneStyle: ToneStyleId;
  /** Lets the screen stop the sound from outside (the two-finger double tap). */
  registerStop: (stop: () => void) => void;
  onError: (message: string | null) => void;
};

const HIT_SLOP = { top: 10, bottom: 10, left: 14, right: 14 };

// One button per string. Tap to hear it; tap it again, or another string, to change.
export default function ReferenceTones({ tuning, toneStyle, registerStop, onError }: Props) {
  const [playing, setPlaying] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    Tune2MeAudioEngine.stopTone();
    setPlaying(null);
  }, []);

  useEffect(() => {
    registerStop(stop);
    return stop;
  }, [registerStop, stop]);

  // A different instrument or sound means the old tone no longer fits.
  useEffect(() => stop, [tuning, toneStyle, stop]);

  const toggle = async (midi: number) => {
    if (playing === midi) {
      stop();
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    try {
      await Tune2MeAudioEngine.playTone(midiToHz(midi), TONE_SECONDS, toneStyle);
      onError(null);
      setPlaying(midi);
      timer.current = setTimeout(() => {
        timer.current = null;
        setPlaying(null);
      }, TONE_SECONDS * 1000);
    } catch (error) {
      onError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <View style={styles.list}>
      {tuning.notes.map((midi, index) => {
        const isPlaying = playing === midi;
        const octave = Math.floor(midi / 12) - 1;
        return (
          <Pressable
            key={`${midi}-${index}`}
            onPress={() => toggle(midi)}
            accessibilityRole="button"
            accessibilityLabel={`${stringName(midi, tuning.notes)} ${octave}`}
            accessibilityValue={isPlaying ? { text: 'Playing' } : undefined}
            accessibilityHint={isPlaying ? 'Double tap to stop' : 'Double tap to hear it'}
            accessibilityState={{ selected: isPlaying }}
            hitSlop={HIT_SLOP}
          >
            <PentagonFrame fill={isPlaying ? colors.burntOrange : colors.teal} stroke={colors.cream} style={styles.frame}>
              <Text style={styles.name} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {stringName(midi, tuning.notes)}
                <Text style={styles.octave}> {octave}</Text>
              </Text>
              <Text style={styles.hint} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {isPlaying ? 'Playing. Tap to stop' : `${noteName(midi)} · ${midiToHz(midi).toFixed(1)} Hz`}
              </Text>
            </PentagonFrame>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  frame: { minHeight: 84 },
  name: { color: colors.cream, fontFamily: fonts.display, fontSize: 34 },
  octave: { fontFamily: fonts.body, fontSize: 20 },
  hint: { color: colors.cream, fontFamily: fonts.body, fontSize: 15 },
});
