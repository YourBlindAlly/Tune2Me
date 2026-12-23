import type { AudioInput } from './Tune2MeAudioEngineModule';

/** What to call each input, with a note on what the built-in mic choices are for. */
export function nameInputs(inputs: AudioInput[]): AudioInput[] {
  const directionalBack = inputs.some((input) => input.mic === 'Back' && input.directional);
  return inputs.map((input) => {
    if (!input.mic) return input.automatic ? { ...input, name: 'Built-in mic, automatic' } : input;
    let name = `Built-in mic, ${input.mic.toLowerCase()}`;
    if (input.directional) name += ', directional';
    if (input.mic === 'Back' && (input.directional || !directionalBack)) name += ', for phone on the instrument';
    if (input.mic === 'Bottom' && !input.directional) name += ', for pointing at the instrument';
    return { ...input, name };
  });
}
