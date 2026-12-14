import { requestRecordingPermissionsAsync } from 'expo-audio';

// Asked for up front: until iOS has permission the input reports no format,
// so listening cannot start.
export async function requireMicrophonePermission(): Promise<void> {
  const { granted } = await requestRecordingPermissionsAsync();
  if (!granted) {
    throw new Error('Microphone access is off. Turn it on in Settings, under Tune2Me.');
  }
}
