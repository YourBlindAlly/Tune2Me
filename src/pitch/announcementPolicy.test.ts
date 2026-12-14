import { createAnnouncementPolicy } from './announcementPolicy';

const flat = (cents: number, note = 'A') => ({ note, cents: -cents });

test('speaks the first reading, then stays quiet while it holds', () => {
  const policy = createAnnouncementPolicy();
  expect(policy.shouldSpeak(flat(20), 10000)).toBe(true);
  expect(policy.shouldSpeak(flat(21), 12000)).toBe(false);
});

test('speaks again once the reading has moved, but not too soon', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(12), 11200)).toBe(false);
  expect(policy.shouldSpeak(flat(12), 11600)).toBe(true);
});

test('speaks a new note and reaching in tune promptly', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(20, 'D'), 11100)).toBe(true);
  expect(policy.shouldSpeak(flat(2, 'D'), 12200)).toBe(true);
});

test('repeats after silence', () => {
  const policy = createAnnouncementPolicy();
  policy.shouldSpeak(flat(20), 10000);
  expect(policy.shouldSpeak(flat(20), 15000)).toBe(true);
});
