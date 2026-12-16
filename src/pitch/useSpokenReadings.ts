import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { Tuning } from '../tunings/tunings';
import { createAnnouncementPolicy } from './announcementPolicy';
import { announce, isAnnouncing } from './announcer';
import { phrase, readNote } from './noteReading';

export function useSpokenReadings(frequencyHz: number | null, timestamp: number | null, tuning: Tuning | null, enabled: boolean) {
  const policy = useRef(createAnnouncementPolicy()).current;

  useEffect(() => {
    policy.reset();
  }, [tuning, enabled, policy]);

  useEffect(() => {
    if (!enabled || frequencyHz === null) return;
    AccessibilityInfo.isScreenReaderEnabled().then((isOn) => {
      if (!isOn) return;
      // Never talk over the last one: a new announcement cuts the old one off with a click.
      if (isAnnouncing()) return;
      const reading = readNote(frequencyHz, tuning);
      if (!reading) return;
      const announcement = policy.shouldSpeak(reading, Date.now());
      if (announcement) announce(phrase(reading, announcement.includeNote));
    });
    // A new reading is what triggers speech; a change of tuning clears it.
  }, [timestamp]);
}
