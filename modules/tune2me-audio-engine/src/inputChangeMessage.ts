import type { AudioInput } from './Tune2MeAudioEngineModule';

/** What to say after something was plugged in or unplugged, or null for nothing. */
export function inputChangeMessage(before: AudioInput[], after: AudioInput[]): string | null {
  const active = after.find((input) => input.isActive);
  if (!active) return null;
  if (before.find((input) => input.isActive)?.uid !== active.uid) return `Using ${active.name}`;
  const added = after.find((input) => !input.isBuiltIn && !before.some((old) => old.uid === input.uid));
  return added ? `${added.name} connected. Still using ${active.name}` : null;
}
