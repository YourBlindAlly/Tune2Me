import type { AudioInput } from './Tune2MeAudioEngineModule';

/** Whether to use each plugged-in input, by its id, once the person has said. */
export type InputAnswers = Record<string, boolean>;

/** An extra input that isn't in use and hasn't been asked about, if there is one. */
export function inputToOffer(inputs: AudioInput[], answers: InputAnswers): AudioInput | null {
  return inputs.find((input) => !input.isBuiltIn && !input.isActive && !(input.uid in answers)) ?? null;
}
