import { inputChangeMessage } from './inputChangeMessage';

const input = (uid: string, name: string, isActive = false) => ({
  uid,
  name,
  portType: uid,
  isBuiltIn: uid === 'mic',
  isActive,
});

const builtIn = input('mic', 'iPhone Microphone', true);

test('a new input is announced without switching to it', () => {
  expect(inputChangeMessage([builtIn], [builtIn, input('usb', 'Interface')])).toBe(
    'Interface connected. Still using iPhone Microphone',
  );
});

test('a remembered input coming back is announced as in use', () => {
  expect(inputChangeMessage([builtIn], [input('mic', 'iPhone Microphone'), input('usb', 'Interface', true)])).toBe(
    'Using Interface',
  );
});

test('unplugging the input in use announces the fallback', () => {
  expect(inputChangeMessage([input('mic', 'iPhone Microphone'), input('usb', 'Interface', true)], [builtIn])).toBe(
    'Using iPhone Microphone',
  );
});

test('says nothing when nothing relevant changed', () => {
  expect(inputChangeMessage([builtIn], [builtIn])).toBeNull();
});
