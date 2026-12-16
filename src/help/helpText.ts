// The words on the Help and privacy screen. PRIVACY.md says the same things
// about privacy; change both together.

export type HelpSection = { heading: string; paragraphs: string[] };

export const HELP_SECTIONS: HelpSection[] = [
  {
    heading: 'Getting around',
    paragraphs: [
      'Controls such as Mode and Instrument change when you swipe up or down on them with VoiceOver. Without VoiceOver, tap them.',
      'A two finger double tap starts or stops whatever the current mode does: listening, a reference tone, or Tune to me.',
      'The app remembers your instrument, mode and settings.',
    ],
  },
  {
    heading: 'Tune by listening',
    paragraphs: [
      'Start listening, then play one string at a time. The app says which string it hears and how many cents flat or sharp it is. Double tap the large shape to hear the reading again.',
      'The screen turns green when you are in tune and maroon when you are not.',
      'A note that is far from every string gets no reading. If a string is badly out, for example a new one you are winding up, set Instrument to Chromatic and the app will name whatever note it hears.',
    ],
  },
  {
    heading: 'Reference tones',
    paragraphs: [
      'Tap a string to hear it, and tune by ear. Tone length can be 8 seconds, or until you stop it.',
      'Swipe the Instrument control to Tuning notes for Concert A, B flat, F and C.',
    ],
  },
  {
    heading: 'Tune to me',
    paragraphs: [
      'The app plays a string, then listens while you match it. Wait for the tone to finish before you play. When you are in tune you hear a short pluck, and it moves to the next string.',
      'Double tap the large shape to hear the tone again. Use the String control to jump to another string.',
    ],
  },
  {
    heading: 'Tips',
    paragraphs: [
      'In a loud room, hold the phone against the body of your guitar or other instrument so it picks up the vibration.',
      'If the start of spoken notes gets cut off, change the Voice setting. Try App voice first, or VoiceOver if you like it better.',
      'App voice has its own Speech speed setting.',
      'To use a pickup, interface or headset microphone, choose it with the Input control. The phone microphone is used unless you pick something else.',
      'Reference A is normally 440 hertz. Change it only if the people you play with tune to something else.',
    ],
  },
  {
    heading: 'Privacy',
    paragraphs: [
      'Tune2Me does not collect any information about you. There are no accounts, no ads, no tracking and no analytics.',
      'The microphone is only used while you have the app listening. The sound is analyzed on your phone to find the pitch. It is never recorded, saved or sent anywhere.',
      'Your settings are saved on your phone. If you back up your phone, Apple may include them in that backup.',
      'The app does not connect to the internet.',
    ],
  },
];
