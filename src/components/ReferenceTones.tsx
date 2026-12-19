import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Tune2MeAudioEngine from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import { smallBump } from '../haptics/haptics';
import PentagonFrame from './PentagonFrame';
import { stringName, noteName } from '../pitch/noteReading';
import { TONE_LENGTH_SECONDS, ToneLength, ToneStyleId } from '../tones/toneStyles';
import { TUNING_NOTES } from '../tones/tuningNotes';
import { useStopOnBackground } from '../settings/useStopOnBackground';
import { MAX_FONT_SCALE, colors, fonts } from '../theme/theme';
import { Tuning, midiToHz } from '../tunings/tunings';

type Props = {
  tuning: Tuning;
  /** Show the tuning notes groups use instead of the instrument's strings. */
  showTuningNotes: boolean;
  toneStyle: ToneStyleId;
  /** How long a tone sounds before it stops by itself. */
  toneLength: ToneLength;
  keepInBackground: boolean;
  /** Lets the screen stop the sound from outside (the two-finger double tap). */
  registerStop: (stop: () => void) => void;
  onError: (message: string | null) => void;
};

type ToneButton = { midi: number; title: string; small: string; spoken: string; detail: string; players: string };

const HIT_SLOP = { top: 10, bottom: 10, left: 14, right: 14 };
const octaveOf = (midi: number) => Math.floor(midi / 12) - 1;

function buttons(tuning: Tuning, showTuningNotes: boolean): ToneButton[] {
  if (showTuningNotes) {
    return TUNING_NOTES.map(({ midi, name, players }) => ({
      midi,
      title: name,
      small: '',
      spoken: name,
      detail: `${midiToHz(midi).toFixed(1)} Hz`,
      players,
    }));
  }
  return tuning.notes.map((midi) => ({
    midi,
    title: stringName(midi, tuning.notes),
    small: ` ${octaveOf(midi)}`,
    spoken: `${stringName(midi, tuning.notes)} ${octaveOf(midi)}`,
    detail: `${noteName(midi)} · ${midiToHz(midi).toFixed(1)} Hz`,
    players: '',
  }));
}

// One button per note. Tap to hear it; tap it again, or another one, to change.
export default function ReferenceTones({ tuning, showTuningNotes, toneStyle, toneLength, keepInBackground, registerStop, onError }: Props) {
  const [playing, setPlaying] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    Tune2MeAudioEngine.stopTone();
    setPlaying(null);
  }, []);

  useStopOnBackground(keepInBackground, stop);

  useEffect(() => {
    registerStop(stop);
    return stop;
  }, [registerStop, stop]);

  // A different instrument, sound or length means the old tone no longer fits.
  useEffect(() => stop, [tuning, showTuningNotes, toneStyle, toneLength, stop]);

  // A held tone would be cut off by the phone locking.
  useEffect(() => {
    if (playing === null) return;
    activateKeepAwakeAsync('tone').catch(() => {});
    return () => {
      deactivateKeepAwake('tone').catch(() => {});
    };
  }, [playing]);

  const toggle = async (midi: number) => {
    if (playing === midi) {
      stop();
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const seconds = TONE_LENGTH_SECONDS[toneLength];
    // A plucked sound dies away, so a held one uses the steady sound.
    const style = toneLength === 'held' && toneStyle === 'plucked' ? 'warm' : toneStyle;
    try {
      await Tune2MeAudioEngine.playTone(midiToHz(midi), seconds, style);
      onError(null);
      smallBump();
      setPlaying(midi);
      timer.current = setTimeout(() => {
        timer.current = null;
        setPlaying(null);
      }, seconds * 1000);
    } catch (error) {
      onError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <View style={styles.list}>
      {buttons(tuning, showTuningNotes).map(({ midi, title, small, spoken, detail, players }, index) => {
        const isPlaying = playing === midi;
        // Nothing here changes while a tone plays (no "selected", no "Playing"
        // value, a fixed hint), so VoiceOver stays quiet and the tone is all
        // you hear. The orange fill and the words on screen still change.
        const action = 'Swipe up to play, down to stop, or double tap';
        return (
          <Pressable
            key={`${midi}-${index}`}
            onPress={() => toggle(midi)}
            onAccessibilityAction={(event) => {
              // Swipe up starts this note, swipe down stops it.
              const name = event.nativeEvent.actionName;
              if (name === 'increment' && !isPlaying) toggle(midi);
              if (name === 'decrement' && isPlaying) stop();
            }}
            accessibilityRole="adjustable"
            accessibilityLabel={spoken}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            accessibilityHint={players ? `${players} ${action}` : action}
            hitSlop={HIT_SLOP}
          >
            <PentagonFrame fill={isPlaying ? colors.burntOrange : colors.teal} stroke={colors.cream} style={styles.frame}>
              <Text style={styles.name} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {title}
                <Text style={styles.octave}>{small}</Text>
              </Text>
              <Text style={styles.hint} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {isPlaying ? 'Playing. Tap to stop' : detail}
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
