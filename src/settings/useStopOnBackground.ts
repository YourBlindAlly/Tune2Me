import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Calls `stop` when the app is left or the screen locked, unless told to keep
 * going, and `resume` (if given) each time the app comes back.
 */
export function useStopOnBackground(keepGoing: boolean, stop: () => void, resume?: () => void): void {
  const latest = useRef({ keepGoing, stop, resume });
  latest.current = { keepGoing, stop, resume };
  useEffect(() => {
    // Not "inactive": pulling down Control Centre or a call banner isn't leaving.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !latest.current.keepGoing) latest.current.stop();
      if (state === 'active') latest.current.resume?.();
    });
    return () => subscription.remove();
  }, []);
}
