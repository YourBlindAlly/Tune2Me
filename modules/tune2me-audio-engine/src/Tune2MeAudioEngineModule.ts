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
};

export type ListeningFailedEvent = { message: string };

export type Tune2MeAudioEngineEvents = {
  onListeningFailed: (event: ListeningFailedEvent) => void;
  onPitchDetected: (event: PitchDetectedEvent) => void;
  onInputRouteChanged: (event: InputRouteChangedEvent) => void;
};

declare class Tune2MeAudioEngineModule extends NativeModule<Tune2MeAudioEngineEvents> {
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  listInputs(): Promise<AudioInput[]>;
  /** null selects the built-in mic. */
  setInput(uid: string | null): Promise<void>;
  /** Only pitches between these are reported. */
  setPitchRange(minHz: number, maxHz: number): void;
  /** timbre: "warm", "pure" or "plucked". */
  playTone(frequencyHz: number, durationSeconds: number, timbre: string): Promise<void>;
  stopTone(): void;
  /** Experiment: an inaudible noise that keeps the audio hardware from switching off. */
  setKeepAwakeNoise(enabled: boolean): void;
  /** Experiment: the length of the device's audio steps, in seconds. */
  setIOBufferDuration(seconds: number): void;
  getCurrentInputPortName(): string | null;
  /** Mode 3's "drone" experiment: plays frequencyHz continuously while listening, using voice processing (echo cancellation) to stay loud. */
  startDroneListening(frequencyHz: number): Promise<void>;
  stopDroneListening(): Promise<void>;
}

export default requireNativeModule<Tune2MeAudioEngineModule>('Tune2MeAudioEngine');
