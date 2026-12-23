import { nameInputs } from './inputNames';

const input = (uid: string, extra: object = {}) => ({
  uid,
  name: 'iPhone Microphone',
  portType: 'MicrophoneBuiltIn',
  isBuiltIn: true,
  isActive: false,
  ...extra,
});
const names = (...inputs: ReturnType<typeof input>[]) => nameInputs(inputs).map((each) => each.name);

describe('nameInputs', () => {
  it('names the built-in mic choices and tags the ones with a use', () => {
    expect(
      names(
        input('a', { automatic: true }),
        input('b', { mic: 'Bottom' }),
        input('c', { mic: 'Back' }),
        input('d', { mic: 'Back', directional: true }),
      ),
    ).toEqual([
      'Built-in mic, automatic',
      'Built-in mic, bottom, for pointing at the instrument',
      'Built-in mic, back',
      'Built-in mic, back, directional, for phone on the instrument',
    ]);
  });
  it('tags the plain back mic when there is no directional one', () => {
    expect(names(input('c', { mic: 'Back' }))).toEqual(['Built-in mic, back, for phone on the instrument']);
  });
  it('leaves a lone or plugged-in input as iOS names it', () => {
    expect(names(input('a'))).toEqual(['iPhone Microphone']);
  });
});
