import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, findNodeHandle, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Speech from 'expo-speech';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Tune2MeAudioEngine from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import { usePitchDetection } from '../../modules/tune2me-audio-engine/src/usePitchDetection';
import { subscribeToMagicTap } from '../../modules/tune2me-audio-engine/src/pitchEventBus';
import { useAudioInputs } from '../../modules/tune2me-audio-engine/src/useAudioInputs';
import { bigBump, setHapticsEnabled, smallBump } from '../haptics/haptics';
import { isInTune, phrase, readNote } from '../pitch/noteReading';
import { useSpokenReadings } from '../pitch/useSpokenReadings';
import { announce, chooseBestVoice, configureSpeech, usesAppVoice } from '../pitch/announcer';
import CycleControl from '../components/CycleControl';
import MeanderBorder from '../components/MeanderBorder';
import PentagonFrame from '../components/PentagonFrame';
import ReferenceTones from '../components/ReferenceTones';
import TuningBar from '../components/TuningBar';
import TuneToMe, { Indicator } from '../components/TuneToMe';
import RegularPentagon from '../components/RegularPentagon';
import SettingsScreen from './SettingsScreen';
import { MAX_FONT_SCALE, colors, fonts } from '../theme/theme';
import { ROOM_NOISES, useSavedSettings } from '../settings/savedSettings';
import { useStopOnBackground } from '../settings/useStopOnBackground';
import { detectionRange, midiToHz, setReferenceA } from '../tunings/tunings';

// How long the green or red screen stays after the last note was heard.
const INDICATOR_HOLD_MS = 4000;
// Lets VoiceOver finish repeating the button's name before the reading.
const SPEAK_DELAY_MS = 600;
const MODE_NAMES = { listen: 'Tune by listening', tones: 'Reference tones', guided: 'Tune to me' } as const;
const HIT_SLOP = { top: 14, bottom: 14, left: 14, right: 14 };

// resumeListening: Help was opened while listening, so listening picks up again on return.
type Props = { onOpenHelp: (wasListening: boolean) => void; resumeListening?: boolean };

export default function MainScreen({ onOpenHelp, resumeListening = false }: Props) {
  const settings = useSavedSettings();
  const { loaded, tuning, stepTuning, speakReadings, mode, stepMode, toneStyle, voice, speed, pan, tuningNotes, stepToneInstrument, toneLength, referenceA, keepInBackground } =
    settings;
  const [showSettings, setShowSettings] = useState(false);
  // Set while rendering, so every frequency worked out below already uses it.
  setReferenceA(referenceA);
  setHapticsEnabled(settings.haptics);
  useEffect(() => configureSpeech({ voice, speed, pan }), [voice, speed, pan]);
  // Changing the mode or instrument rebuilds the whole screen (see the key on the root view), as
  // opening Settings does, because VoiceOver keeps a stale list of swipe stops otherwise. The
  // rebuild drops VoiceOver's focus, so it goes back to the control that was just used; on
  // opening, it goes to Mode so the first swipe is not stuck in the status bar.
  const modeControl = useRef<View>(null);
  const instrumentControl = useRef<View>(null);
  // The on and off control of the current mode, when it has one.
  const actionControl = useRef<View>(null);
  const focusAfterRebuild = useRef<'mode' | 'instrument'>('mode');
  const screenKey = `${mode}-${tuning?.id ?? ''}-${tuningNotes}`;
  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => {
      const target = focusAfterRebuild.current === 'instrument' ? instrumentControl.current : modeControl.current;
      const handle = target ? findNodeHandle(target) : null;
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, 400);
    return () => clearTimeout(timer);
  }, [loaded, screenKey]);
  // Coming back from another app, iOS puts VoiceOver in the status bar, where the two finger
  // double tap can't reach the app. Move it to the on and off control, which reads out whether
  // it is on; Reference tones has none, so it goes to Mode.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const target = actionControl.current ?? modeControl.current;
        const handle = target ? findNodeHandle(target) : null;
        if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
      }, 600);
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  // Coming back from Settings, VoiceOver is left with nothing to speak, so it goes to the on and
  // off control, which reads out whether it is on.
  const [settingsClosed, setSettingsClosed] = useState(0);
  useEffect(() => {
    if (settingsClosed === 0) return;
    const timer = setTimeout(() => {
      const target = actionControl.current ?? modeControl.current;
      const handle = target ? findNodeHandle(target) : null;
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, 500);
    return () => clearTimeout(timer);
  }, [settingsClosed]);
  useEffect(() => {
    chooseBestVoice(Intl.DateTimeFormat().resolvedOptions().locale);
  }, []);
  const isTones = mode === 'tones';
  const isGuided = mode === 'guided';
  // What the two-finger double tap does in the modes that don't listen on their own.
  const modeAction = useRef<() => void>(() => {});
  const registerStop = useCallback((action: () => void) => {
    modeAction.current = action;
  }, []);
  const [indicator, setIndicator] = useState<Indicator>('none');
  const [toneError, setToneError] = useState<string | null>(null);
  const { inputs, activeInput, chooseInput, inputError, offer, acceptOffer, declineOffer } = useAudioInputs();
  const { latestPitch, isListening, lastError, start, stop, clearReading } = usePitchDetection(
    tuning?.notes.map(midiToHz) ?? [],
  );
  const reading = latestPitch ? readNote(latestPitch.frequencyHz, tuning) : null;
  useSpokenReadings(latestPitch?.frequencyHz ?? null, latestPitch?.timestamp ?? null, tuning, speakReadings && mode === 'listen');

  const roomLevel = ROOM_NOISES.indexOf(settings.roomNoise);
  useEffect(() => {
    Tune2MeAudioEngine.setRoomNoise(roomLevel);
  }, [roomLevel]);

  useEffect(() => {
    const { minHz, maxHz } = detectionRange(tuning);
    Tune2MeAudioEngine.setPitchRange(minHz, maxHz);
    clearReading();
  }, [tuning, referenceA, clearReading]);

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

  // One big bump each time a string comes into tune, not a buzz for as long as it stays there.
  const inTuneNow = mode === 'listen' && reading !== null && isFresh && isInTune(reading);
  const wasInTune = useRef(false);
  useEffect(() => {
    if (inTuneNow && !wasInTune.current) bigBump();
    wasInTune.current = inTuneNow;
  }, [inTuneNow]);
  // A small bump when listening starts, which the two finger double tap otherwise only says aloud.
  const wasListening = useRef(isListening);
  useEffect(() => {
    if (isListening && !wasListening.current) smallBump();
    wasListening.current = isListening;
  }, [isListening]);

  // Both hands are on the instrument, so don't let the phone lock mid-tune.
  useEffect(() => {
    if (!isListening) return;
    activateKeepAwakeAsync('listening').catch(() => {});
    return () => {
      deactivateKeepAwake('listening').catch(() => {});
    };
  }, [isListening]);

  // Tune to me and reference tones stop themselves; this covers plain listening,
  // which also picks up again on the way back.
  const pausedByLeaving = useRef(false);
  useStopOnBackground(
    keepInBackground,
    () => {
      if (mode !== 'listen' || !isListening) return;
      pausedByLeaving.current = true;
      stop();
    },
    () => {
      if (!pausedByLeaving.current) return;
      pausedByLeaving.current = false;
      start();
    },
  );

  // Coming back from Help, which replaced this whole screen.
  const resumedFromHelp = useRef(false);
  useEffect(() => {
    if (!loaded || !resumeListening || resumedFromHelp.current) return;
    resumedFromHelp.current = true;
    start();
  }, [loaded, resumeListening, start]);
  // Settings stops listening while it is open, and starts it again on the way out.
  const resumeAfterSettings = useRef(false);

  // Reference tones need an instrument with strings.
  useEffect(() => {
    if (loaded && mode !== 'listen' && tuning === null) stepTuning(1, true);
  }, [loaded, mode, tuning, stepTuning]);

  const toggleListening = () => (isListening ? stop() : start());
  // Swipe up starts and swipe down stops.
  const setListening = (on: boolean) => {
    if (on !== isListening) toggleListening();
  };
  // VoiceOver's two-finger double tap starts and stops listening, or stops the tone, from anywhere
  // (not while Settings is open). It arrives from the native module; see installMagicTapHandler.
  const magicTap = () => {
    if (showSettings) return;
    if (mode === 'listen') {
      // Say what happened, since nothing else tells you the two finger double tap worked.
      const turningOn = !isListening;
      toggleListening();
      announce(turningOn ? 'Listening on' : 'Listening off');
    } else modeAction.current();
  };
  const magicTapRef = useRef(magicTap);
  magicTapRef.current = magicTap;
  useEffect(() => subscribeToMagicTap(() => magicTapRef.current()), []);

  const changeMode = async (step: number) => {
    smallBump();
    if (mode === 'listen' && isListening) await stop();
    setIndicator('none');
    setToneError(null);
    focusAfterRebuild.current = 'mode';
    stepMode(step);
  };

  const stepInput = (step: number) => {
    if (inputs.length === 0) return;
    const current = inputs.findIndex((input) => input.uid === activeInput?.uid);
    chooseInput(inputs[(current + step + inputs.length) % inputs.length]);
    clearReading();
  };

  const speakReading = async () => {
    const message = reading ? phrase(reading) : 'No note yet';
    if (usesAppVoice()) {
      announce(message);
    } else if (await AccessibilityInfo.isScreenReaderEnabled()) {
      setTimeout(() => announce(message), SPEAK_DELAY_MS);
    } else {
      Speech.speak(message, { useApplicationAudioSession: false });
    }
  };

  const openHelp = async () => {
    const wasListening = mode === 'listen' && isListening;
    await stop();
    onOpenHelp(wasListening);
  };

  const openSettings = async () => {
    resumeAfterSettings.current = mode === 'listen' && isListening;
    await stop();
    setIndicator('none');
    setShowSettings(true);
  };

  // The saved instrument appears first time, rather than a default that changes.
  if (!loaded) return null;

  const shown = !isTones && reading && isFresh ? reading : null;
  const guidedBackground = indicator === 'good' ? colors.forest : indicator === 'off' ? colors.maroon : colors.walnut;
  const listenBackground = !shown ? colors.walnut : isInTune(shown) ? colors.forest : colors.maroon;
  const background = isGuided ? guidedBackground : listenBackground;
  const symbol = !shown ? '' : isInTune(shown) ? '✓' : shown.cents < 0 ? '▲' : '▼';
  const error = mode === 'listen' ? (lastError ?? inputError) : toneError;

  if (showSettings) {
    return (
      <SettingsScreen
        settings={settings}
        inputName={activeInput?.name ?? 'Unknown'}
        onStepInput={stepInput}
        onClose={async () => {
          setShowSettings(false);
          if (resumeAfterSettings.current) {
            resumeAfterSettings.current = false;
            await start();
          }
          setSettingsClosed((count) => count + 1);
        }}
      />
    );
  }

  const inputOffer = offer && !isTones && (
    <View style={styles.offer}>
      <Pressable onPress={acceptOffer} accessibilityRole="button" accessibilityLabel={`${offer.name} connected. Use it`}>
        <PentagonFrame fill={colors.burntOrange} stroke={colors.cream}>
          <Text style={styles.listenText} maxFontSizeMultiplier={MAX_FONT_SCALE}>Use {offer.name}</Text>
        </PentagonFrame>
      </Pressable>
      <Pressable onPress={declineOffer} style={styles.plainButton} accessibilityRole="button" hitSlop={HIT_SLOP}>
        <Text style={styles.plainText} maxFontSizeMultiplier={MAX_FONT_SCALE}>Not now</Text>
      </Pressable>
    </View>
  );

  return (
    <View key={screenKey} style={styles.screen} collapsable={false}>
    <SafeAreaView style={[styles.screen, { backgroundColor: background }]} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <MeanderBorder />
        {inputOffer}
        <CycleControl label="Mode" value={MODE_NAMES[mode]} onStep={changeMode} focusRef={modeControl} />
        <CycleControl
          focusRef={instrumentControl}
          label="Instrument"
          value={isTones && tuningNotes ? 'Tuning notes' : (tuning?.name ?? 'Chromatic')}
          onStep={(step) => {
            focusAfterRebuild.current = 'instrument';
            smallBump();
            if (isTones) stepToneInstrument(step);
            else stepTuning(step, mode !== 'listen');
          }}
        />

        {/* Each mode gets its own fresh group, so VoiceOver rebuilds its list when the mode changes. */}
        <View key={mode} collapsable={false}>
        {isTones ? (
          <>
            <MeanderBorder />
            {tuning && (
              <ReferenceTones
                // A new reference pitch starts fresh, so no tone is left at the old one.
                key={`${referenceA}-${tuning.id}-${tuningNotes}`}
                tuning={tuning}
                showTuningNotes={tuningNotes}
                toneStyle={toneStyle}
                toneLength={toneLength}
                keepInBackground={keepInBackground}
                registerStop={registerStop}
                onError={setToneError}
              />
            )}
            <MeanderBorder />
            {error && (
              <Text style={styles.errorText} accessibilityLiveRegion="polite">
                Error: {error}
              </Text>
            )}
          </>
        ) : isGuided ? (
          <>
            <MeanderBorder />
            {tuning && (
              <TuneToMe
                key={tuning.id}
                focusRef={actionControl}
                tuning={tuning}
                toneStyle={toneStyle}
                keepInBackground={keepInBackground}
                latestPitch={latestPitch}
                isListening={isListening}
                startListening={start}
                stopListening={stop}
                registerAction={registerStop}
                onIndicator={setIndicator}
                onError={setToneError}
              />
            )}
            <MeanderBorder />
            {error && (
              <Text style={styles.errorText} accessibilityLiveRegion="polite">
                Error: {error}
              </Text>
            )}
          </>
        ) : (
          <>
        <Pressable
          ref={actionControl}
          onPress={toggleListening}
          onAccessibilityAction={(event) => {
            const action = event.nativeEvent.actionName;
            if (action === 'increment') setListening(true);
            if (action === 'decrement') setListening(false);
          }}
          accessibilityRole="adjustable"
          accessibilityLabel="Listening"
          accessibilityValue={{ text: isListening ? 'On' : 'Off' }}
          accessibilityHint="Swipe up to start, down to stop, or double tap"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          hitSlop={HIT_SLOP}
        >
          <PentagonFrame fill={colors.burntOrange} stroke={colors.cream} style={styles.listenFrame}>
            <Text style={styles.listenText} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {isListening ? 'Stop Listening' : 'Start Listening'}
            </Text>
          </PentagonFrame>
        </Pressable>

        {/* The label stays fixed so VoiceOver doesn't re-read every change. */}
        <Pressable
          onPress={speakReading}
          // While readings are spoken anyway, VoiceOver skips this; it stays on screen.
          accessible={!speakReadings}
          accessibilityElementsHidden={speakReadings}
          accessibilityRole="button"
          accessibilityLabel="Speak reading"
        >
          <RegularPentagon>
            <Text style={styles.symbol} maxFontSizeMultiplier={MAX_FONT_SCALE}>{symbol}</Text>
            <Text style={styles.note} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {reading?.note ?? 'No note yet'}
            </Text>
            <Text style={styles.detail} adjustsFontSizeToFit numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {reading ? phrase(reading, false) : ''}
            </Text>
          </RegularPentagon>
        </Pressable>

        <TuningBar cents={shown ? shown.cents : null} />

        <MeanderBorder />

        {error && (
          <Text style={styles.errorText} accessibilityLiveRegion="polite">
            Error: {error}
          </Text>
        )}


          </>
        )}
        </View>

        <View style={styles.spacer} />
        <MeanderBorder />
        <Pressable onPress={openSettings} style={styles.plainButton} accessibilityRole="button" hitSlop={HIT_SLOP}>
          <Text style={styles.plainText} maxFontSizeMultiplier={MAX_FONT_SCALE}>Settings</Text>
        </Pressable>
        <Pressable onPress={openHelp} style={styles.plainButton} accessibilityRole="button" hitSlop={HIT_SLOP}>
          <Text style={styles.plainText} maxFontSizeMultiplier={MAX_FONT_SCALE}>Help and privacy</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { flexGrow: 1, padding: 20, gap: 16 },
  listenFrame: { minHeight: 76 },
  listenText: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 24 },
  symbol: { color: colors.cream, fontFamily: fonts.display, fontSize: 44, lineHeight: 50 },
  note: { color: colors.cream, fontFamily: fonts.display, fontSize: 60, textAlign: 'center', maxWidth: '70%' },
  detail: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 24, textAlign: 'center', maxWidth: '60%' },
  errorText: {
    backgroundColor: colors.errorBackground,
    color: colors.errorText,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    padding: 12,
  },
  spacer: { flexGrow: 1 },
  offer: { gap: 8 },
  plainButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  plainText: { color: colors.creamDim, fontFamily: fonts.body, fontSize: 16, textDecorationLine: 'underline' },
});
