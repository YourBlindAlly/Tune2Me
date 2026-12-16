import { inputToOffer } from './inputOffer';

const mic = { uid: 'mic', name: 'iPhone Microphone', portType: 'MicrophoneBuiltIn', isBuiltIn: true, isActive: true };
const usb = { uid: 'usb', name: 'USB interface', portType: 'USBAudio', isBuiltIn: false, isActive: false };

test('offers something newly plugged in', () => {
  expect(inputToOffer([mic, usb], {})).toBe(usb);
});

test('does not ask twice, or about what is already in use', () => {
  expect(inputToOffer([mic, usb], { usb: false })).toBeNull();
  expect(inputToOffer([mic, { ...usb, isActive: true }], {})).toBeNull();
  expect(inputToOffer([mic], {})).toBeNull();
});
