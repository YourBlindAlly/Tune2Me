// The voice that says the readings.

export const VOICES = ['app', 'voiceover'] as const;
export type VoiceChoice = (typeof VOICES)[number];
export const VOICE_NAMES: Record<VoiceChoice, string> = { app: 'App voice', voiceover: 'VoiceOver' };

export const SPEEDS = ['normal', 'fast', 'faster', 'slow'] as const;
export type SpeedChoice = (typeof SPEEDS)[number];
/** Slowest first, for swiping up to go faster. */
export const SPEED_ORDER: readonly SpeedChoice[] = ['slow', 'normal', 'fast', 'faster'];
export const SPEED_NAMES: Record<SpeedChoice, string> = { normal: 'Normal', fast: 'Fast', faster: 'Faster', slow: 'Slow' };
export const SPEED_RATES: Record<SpeedChoice, number> = { normal: 1.0, fast: 1.25, faster: 1.5, slow: 0.85 };

export const PANS = ['left', 'center', 'right'] as const;
export type Pan = (typeof PANS)[number];
export const PAN_NAMES: Record<Pan, string> = { left: 'Left', center: 'Center', right: 'Right' };
export const PAN_VALUES: Record<Pan, number> = { left: -1, center: 0, right: 1 };

export type AvailableVoice = { identifier: string; quality: string; language: string };

/**
 * The best installed voice for the device's language: a downloaded Enhanced or
 * Premium one if there is one, preferring the same region. Null leaves the
 * choice to the system.
 */
export function bestVoice(voices: AvailableVoice[], locale: string): string | null {
  const wanted = locale.replace('_', '-').toLowerCase();
  const language = wanted.split('-')[0];
  const rank = (voice: AvailableVoice) => {
    const tag = voice.language.replace('_', '-').toLowerCase();
    const quality = voice.quality === 'Premium' ? 2 : voice.quality === 'Enhanced' ? 1 : 0;
    const place = tag === wanted ? 2 : tag.split('-')[0] === language ? 1 : 0;
    return { quality, place };
  };
  const candidates = voices
    .map((voice) => ({ voice, ...rank(voice) }))
    .filter((entry) => entry.quality > 0 && entry.place > 0)
    .sort((a, b) => b.quality - a.quality || b.place - a.place);
  return candidates[0]?.voice.identifier ?? null;
}
