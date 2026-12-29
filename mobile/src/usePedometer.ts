import { useCallback, useEffect, useRef } from "react";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Pedometer } from "expo-sensors";

const RUN = "run";

/**
 * Counts steps with the phone's own pedometer while a run is going, and keeps
 * the screen on, because web pages stop when it locks.
 */
export function usePedometer(onSteps: (added: number) => void) {
  const stop = useRef<(() => void) | null>(null);

  const setRunning = useCallback(
    async (running: boolean) => {
      stop.current?.();
      stop.current = null;
      if (!running) return;

      let cancelled = false;
      let remove = () => {};
      stop.current = () => {
        cancelled = true;
        remove();
        void deactivateKeepAwake(RUN).catch(() => {});
      };
      void activateKeepAwakeAsync(RUN).catch(() => {});
      try {
        if (!(await Pedometer.isAvailableAsync())) return;
        const { granted } = await Pedometer.requestPermissionsAsync();
        if (!granted || cancelled) return;
        let last = 0; // The phone reports the total since we started watching.
        const watch = Pedometer.watchStepCount(({ steps }) => {
          if (steps > last) onSteps(steps - last);
          last = steps;
        });
        remove = () => watch.remove();
      } catch {
        // No counter: the web app estimates steps from distance instead.
      }
    },
    [onSteps]
  );

  useEffect(() => () => stop.current?.(), []);
  return setRunning;
}
