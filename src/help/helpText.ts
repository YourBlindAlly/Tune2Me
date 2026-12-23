// The words on the Help and privacy screen. PRIVACY.md says the same things
// about privacy; change both together.

export type HelpSection = { heading: string; paragraphs: string[] };

export const HELP_SECTIONS: HelpSection[] = [
  {
    heading: 'Getting started',
    paragraphs: [
      'Choose a mode, choose an instrument, and start tuning.',
      '1. Mode: Tune by listening, Reference tones, or Tune to me.',
      '2. Instrument: guitar, bass, ukulele, vihuela, violin and more.',
      '3. Start: in Tune by listening, turn on Listening and play a string. In Reference tones, tap a string button to hear it. In Tune to me, turn on Tune to me.',
      'The app remembers your choices for next time.',
    ],
  },
  {
    heading: 'Tune by listening',
    paragraphs: [
      'Play one string at a time. The app says which string it hears and how many cents flat or sharp it is. The screen turns green when you are in tune and maroon when you are not.',
      'If you turn Speak readings off in Settings, tap the Speak reading button to hear the current reading.',
      'A note that is far from every string gets no reading. If a string is badly out, for example a new one you are winding up, set Instrument to Chromatic and the app will name whatever note it hears.',
      'In a loud room, hold the phone against the body of your guitar or other instrument so it picks up the vibration.',
    ],
  },
  {
    heading: 'Reference tones',
    paragraphs: [
      'Tap a string button to hear it, and tune by ear. Tap it again to stop. You can also swipe up on a button to play it and swipe down to stop it. A tone lasts 8 seconds. In Settings, Tone length can make it 15 seconds, or until you stop it.',
      'For band and orchestra tuning notes, set Instrument to Tuning notes. You will find buttons for Concert A, B flat, F and C.',
    ],
  },
  {
    heading: 'Tune to me',
    paragraphs: [
      'The app names a string, plays its note, then listens while you match it. Wait for the tone to finish before you play. When you are in tune you hear a short pluck, and it moves to the next string.',
      'Tap the Play the tone again button to hear the note once more. Use the String control to jump to another string.',
    ],
  },
  {
    heading: 'Getting around',
    paragraphs: [
      'With VoiceOver, swipe up or down on a control to change it. Up means on, start, faster or higher. Down means off, stop, slower or lower. Lists such as Mode and Instrument move forward and back. Without VoiceOver, tap.',
      'A two finger double tap starts or stops listening or Tune to me, and stops a reference tone.',
      'A two finger scrub goes back from Settings and Help. If you were listening when you opened them, listening starts again when you come back.',
    ],
  },
  {
    heading: 'Settings',
    paragraphs: [
      'The Settings link is near the bottom of the main screen.',
      'Speak readings: turns spoken readings on or off.',
      'Voice and Speech speed: App voice is the usual choice, with its own speed. If the start of spoken notes gets cut off, try the other voice.',
      'App voice uses the best voice downloaded on your device, so it may sound different from VoiceOver. To hear your VoiceOver voice, set Voice to VoiceOver. To get a better app voice, download an Enhanced or Premium voice in your device’s Accessibility settings, then close and reopen Tune2Me.',
      'Pan app sound: sends the app’s own voice and tones to the left or right, for example so only your monitor gets them. It needs a stereo output, and it does not move VoiceOver’s voice, so set Voice to App voice.',
      'Input: the phone microphone is used unless you pick something else, and it can be left on automatic or set to one of the phone’s own mics. Try the back mic with the phone resting on the instrument, or the bottom mic pointed at it. A directional choice, where the phone has one, favors one side. When you plug in a pickup, interface or headset microphone, the app offers to use it.',
      'Tone sound and Tone length: how reference tones sound and how long they last.',
      'Reference A: normally 440 hertz. Change it only if the people you play with tune to something else.',
      'Room noise: Quiet, Loud or Very loud. In a loud room, set it to Loud or Very loud, and hold the phone against the instrument if you can. The tuner then ignores sounds that are not clearly louder than the room, so it gives fewer wrong readings. The cost is that a quiet pluck may not register, so pluck firmly. Very loud is stricter than Loud.',
      'Haptics: normally on. A big bump when a string comes into tune, and a small bump when you start listening, start Tune to me, start a tone or change mode. Turn it off here if you don’t want them.',
      'Keep going in background: normally off, so listening and tones stop when you leave the app or lock the screen. Listening picks up again when you come back.',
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
