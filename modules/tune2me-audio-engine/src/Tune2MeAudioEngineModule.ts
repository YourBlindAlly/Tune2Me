import { NativeModule, requireNativeModule } from 'expo';

export type PitchDetectedEvent = {
  frequencyHz: number;
  confidence: number;
  rmsLevel: number;
  timestamp: number;
};

export type InputRouteChangedEvent = {
  portType: string;
  portName: string;
};

export type AudioInput = {
  uid: string;
  name: string;
  portType: string;
  isBuiltIn: boolean;
  /** The input listening will use: the chosen one if plugged in, else the built-in mic. */
  isActive: boolean;
  /** One of the phone's own mics, such as "Back"; absent for the automatic choice. */
  mic?: string;
  /** That mic set to favor one direction. */
  directional?: boolean;
  /** The built-in mic with iOS picking, listed beside the individual mics. */
  automatic?: boolean;
};

export type ListeningFailedEvent = { message: string };

export type Tune2MeAudioEngineEvents = {
  onListeningFailed: (event: ListeningFailedEvent) => void;
  onPitchDetected: (event: PitchDetectedEvent) => void;
  onInputRouteChanged: (event: InputRouteChangedEvent) => void;
  /** VoiceOver's two-finger double tap, from anywhere in the app. */
  onMagicTap: () => void;
};

declare class Tune2MeAudioEngineModule extends NativeModule<Tune2MeAudioEngineEvents> {
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  listInputs(): Promise<AudioInput[]>;
  /** null selects the built-in mic. */
  setInput(uid: string | null): Promise<void>;
  /** Only pitches between these are reported. */
  setPitchRange(minHz: number, maxHz: number): void;
  /** 0 quiet room, 1 loud room, 2 very loud room: how much louder than the room a pluck must be. */
  setRoomNoise(level: number): void;
  /** timbre: "warm", "pure", "plucked" or "ping". */
  playTone(frequencyHz: number, durationSeconds: number, timbre: string): Promise<void>;
  stopTone(): void;
  /** -1 left, 0 centre, 1 right. Applies to tones and panned speech. */
  setPan(pan: number): void;
  /** Speaks through the engine on the panned side. Resolves when finished or cut off. */
  speakPanned(text: string, voice: string | null, rate: number): Promise<void>;
}

export default requireNativeModule<Tune2MeAudioEngineModule>('Tune2MeAudioEngine');
