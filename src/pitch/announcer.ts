import { AccessibilityInfo } from 'react-native';

// Speaks through VoiceOver and records when it is talking, so the detector can
// ignore what the mic picks up meanwhile.

// Used if iOS never reports the end, which it doesn't with VoiceOver off.
const MAX_SPEECH_MS = 2500;
// Lets the sound die away in the room.
const TAIL_MS = 150;

let quietAfter = 0;
let listening = false;

export function announce(message: string): void {
  if (!listening) {
    listening = true;
    AccessibilityInfo.addEventListener('announcementFinished', () => {
      quietAfter = Math.min(quietAfter, Date.now() + TAIL_MS);
    });
  }
  quietAfter = Date.now() + MAX_SPEECH_MS;
  // The very start of an announcement was being clipped ("G" lost its front),
  // so lead with a pause that can be lost instead.
  AccessibilityInfo.announceForAccessibility(`, ${message}`);
}

export function isAnnouncing(): boolean {
  return Date.now() < quietAfter;
}
