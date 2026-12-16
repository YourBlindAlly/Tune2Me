// Standard tunings (plus drop D) as MIDI note numbers, in string order, and
// the pitch range the detector should listen for with each one.

export type Tuning = {
  id: string;
  name: string;
  notes: number[];
  /**
   * The strings in the order Tune to Me works through them, when that differs
   * from `notes`. Each step lists the notes that count, the first being the one
   * played; a ukulele's G may be low or high.
   */
  guide?: number[][];
};

export type PitchRange = { minHz: number; maxHz: number };

export const TUNINGS: Tuning[] = [
  { id: 'guitar-standard', name: 'Guitar', notes: [40, 45, 50, 55, 59, 64] },
  { id: 'guitar-drop-d', name: 'Guitar, drop D', notes: [38, 45, 50, 55, 59, 64] },
  { id: 'bass-standard', name: 'Bass', notes: [28, 33, 38, 43] },
  // Either G is accepted, so one choice serves a low-G and a high-G ukulele.
  { id: 'ukulele-standard', name: 'Ukulele', notes: [55, 67, 60, 64, 69], guide: [[67, 55], [60], [64], [69]] },
  // The mariachi vihuela: A, D and G sit an octave above a guitar's.
  { id: 'vihuela-standard', name: 'Vihuela', notes: [57, 62, 67, 59, 64] },
  { id: 'violin-standard', name: 'Violin', notes: [55, 62, 69, 76] },
  { id: 'mandolin-standard', name: 'Mandolin', notes: [55, 62, 69, 76] },
  { id: 'mandola-standard', name: 'Mandola', notes: [48, 55, 62, 69] },
  { id: 'banjo-open-g', name: 'Banjo, open G', notes: [67, 50, 55, 59, 62] },
  { id: 'lute-renaissance-g', name: 'Lute, Renaissance in G', notes: [43, 48, 53, 57, 62, 67] },
  { id: 'cello-standard', name: 'Cello', notes: [36, 43, 50, 57] },
  { id: 'viola-standard', name: 'Viola', notes: [48, 55, 62, 69] },
];

/** Used when no instrument is chosen: wide enough for every tuning above. */
export const ANY_PITCH_RANGE: PitchRange = { minHz: 27, maxHz: 1400 };

// How far outside the tuning's lowest and highest strings to keep listening,
// so a badly out-of-tune or freshly fitted string is still heard.
export const RANGE_MARGIN_SEMITONES = 4;

// The pitch of the A above middle C that everything else is worked out from.
export const REFERENCE_A_CHOICES = ['440', '442', '432'] as const;
export type ReferenceA = (typeof REFERENCE_A_CHOICES)[number];
/** Lowest first, for swiping up to go higher. */
export const REFERENCE_A_ORDER: readonly ReferenceA[] = ['432', '440', '442'];

let referenceHz = 440;

export function setReferenceA(choice: ReferenceA): void {
  referenceHz = Number(choice);
}

export function midiToHz(note: number): number {
  return referenceHz * Math.pow(2, (note - 69) / 12);
}

export function detectionRange(tuning: Tuning | null): PitchRange {
  if (!tuning) return ANY_PITCH_RANGE;
  return {
    minHz: midiToHz(Math.min(...tuning.notes) - RANGE_MARGIN_SEMITONES),
    maxHz: midiToHz(Math.max(...tuning.notes) + RANGE_MARGIN_SEMITONES),
  };
}
