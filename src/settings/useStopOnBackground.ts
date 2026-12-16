import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** Calls `stop` when the app is left or the screen locked, unless told to keep going. */
export function useStopOnBackground(keepGoing: boolean, stop: () => void): void {
  const latest = useRef({ keepGoing, stop });
  latest.current = { keepGoing, stop };
  useEffect(() => {
    // Not "inactive": pulling down Control Centre or a call banner isn't leaving.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !latest.current.keepGoing) latest.current.stop();
    });
    return () => subscription.remove();
  }, []);
}
