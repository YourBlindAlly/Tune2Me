import { AccessibilityInfo } from 'react-native';
import * as Speech from 'expo-speech';
import Tune2MeAudioEngine from '../../modules/tune2me-audio-engine/src/Tune2MeAudioEngineModule';
import { AvailableVoice, PAN_VALUES, Pan, SPEED_RATES, SpeedChoice, VoiceChoice, bestVoice } from '../speech/speechSettings';

// Says things aloud, and records when it is talking so the detector can ignore
// what the mic picks up meanwhile.
//
// Two voices. "VoiceOver" asks VoiceOver to speak, so it follows its voice and
// speed, but on some phones VoiceOver clips the start of announcements. "App
// voice" is the app's own speech through its own audio, which does not.

// Used if iOS never reports the end, which it doesn't with VoiceOver off.
const MAX_SPEECH_MS = 2500;
// The app's own voice reports when it finishes; this only guards against it never doing so.
const MAX_APP_SPEECH_MS = 6000;
// Lets the sound die away in the room.
const TAIL_MS = 150;

let quietAfter = 0;
// Kept apart so the end of an announcement can't cut a tone's quiet time short.
let toneQuietAfter = 0;
let listening = false;

let voice: VoiceChoice = 'app';
let rate = 1;
let voiceId: string | null = null;
let panned = false;
// Only the newest line's ending counts.
let line = 0;

export function configureSpeech(settings: { voice: VoiceChoice; speed: SpeedChoice; pan: Pan }): void {
  voice = settings.voice;
  rate = SPEED_RATES[settings.speed];
  panned = settings.pan !== 'center';
  Tune2MeAudioEngine.setPan(PAN_VALUES[settings.pan]);
}

export function usesAppVoice(): boolean {
  return voice === 'app';
}

/** Looks for a better installed voice than the system's default one. */
export async function chooseBestVoice(locale: string): Promise<void> {
  try {
    const installed = (await Speech.getAvailableVoicesAsync()) as AvailableVoice[];
    voiceId = bestVoice(installed, locale);
  } catch {
    voiceId = null;
  }
}

function finished(): void {
  quietAfter = Math.min(quietAfter, Date.now() + TAIL_MS);
}

export function announce(message: string): void {
  if (voice === 'app') {
    quietAfter = Date.now() + MAX_APP_SPEECH_MS;
    const current = ++line;
    const ended = () => {
      if (current === line) finished();
    };
    const centred = () =>
      Speech.speak(message, {
        rate,
        voice: voiceId ?? undefined,
        useApplicationAudioSession: true,
        onDone: ended,
        onStopped: ended,
        onError: ended,
      });
    // A voice that can't be panned is still heard, in the centre.
    if (panned) Tune2MeAudioEngine.speakPanned(message, voiceId, rate).then(ended, centred);
    else centred();
    return;
  }
  if (!listening) {
    listening = true;
    AccessibilityInfo.addEventListener('announcementFinished', finished);
  }
  quietAfter = Date.now() + MAX_SPEECH_MS;
  // The very start of an announcement was being clipped ("G" lost its front),
  // so lead with a pause that can be lost instead.
  AccessibilityInfo.announceForAccessibility(`, ${message}`);
}

/** The app is about to play a sound the mic would hear: ignore pitches for a while. */
export function holdQuiet(ms: number): void {
  toneQuietAfter = Math.max(toneQuietAfter, Date.now() + ms);
}

export function isAnnouncing(): boolean {
  return Date.now() < Math.max(quietAfter, toneQuietAfter);
}
