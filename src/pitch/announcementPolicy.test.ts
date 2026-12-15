import { createAnnouncementPolicy } from './announcementPolicy';

const flat = (cents: number, note = 'A') => ({ note, cents: -cents });

test('speaks the first reading, then stays quiet while it holds', () => {
  const policy = createAnnouncementPolicy();
  expect(policy.shouldSpeak(flat(20), 10000)).toBeTruthy();
  expect(policy.shouldSpeak(flat(21), 12000)).toBeNull();
});

test('speaks again once the reading has moved, but not too soon', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(12), 11200)).toBeNull();
  expect(policy.shouldSpeak(flat(12), 11600)).toBeTruthy();
});

test('speaks a new note and reaching in tune promptly', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(20, 'D'), 11100)).toBeTruthy();
  expect(policy.shouldSpeak(flat(2, 'D'), 12200)).toBeTruthy();
});

test('repeats after silence', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(20), 15000)).toBeTruthy();
});

test('names the note the first time, then only how far off it is', () => {
  const policy = createAnnouncementPolicy();
  expect(policy.shouldSpeak(flat(20), 10000)).toEqual({ includeNote: true });
  expect(policy.shouldSpeak(flat(12), 11600)).toEqual({ includeNote: false });
  expect(policy.shouldSpeak(flat(2), 13200)).toEqual({ includeNote: false });
});

test('names the note again when the string changes', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(20, 'D'), 11100)).toEqual({ includeNote: true });
});

test('names the note again after a long quiet spell', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(20), 15000)).toEqual({ includeNote: false });
  expect(policy.shouldSpeak(flat(20), 40000)).toEqual({ includeNote: true });
});
