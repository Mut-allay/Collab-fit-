/** Live step counting: the phone's own pedometer in the Expo app, or its motion sensor in a browser. */
import { StepDetector } from "@/lib/runMath";

type NativeShell = { postMessage: (message: string) => void };
const shell = () => (window as { ReactNativeWebView?: NativeShell }).ReactNativeWebView;

type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

/** iPhones only show their motion prompt straight after a tap, so call this from the Start button. */
export async function askForMotion(): Promise<void> {
  if (shell() || typeof DeviceMotionEvent === "undefined") return;
  await (DeviceMotionEvent as MotionPermission).requestPermission?.().catch(() => "denied");
}

/** Calls `onSteps` with each batch of new steps. Returns a function that stops it. */
export function countSteps(onSteps: (added: number) => void): () => void {
  const native = shell();
  if (native) {
    // mobile/src/WebApp.tsx answers with "fitlit-steps" events.
    const listen = (e: Event) => onSteps(Number((e as CustomEvent<number>).detail) || 0);
    window.addEventListener("fitlit-steps", listen);
    native.postMessage(JSON.stringify({ pedometer: true }));
    return () => {
      native.postMessage(JSON.stringify({ pedometer: false }));
      window.removeEventListener("fitlit-steps", listen);
    };
  }
  const detector = new StepDetector();
  const listen = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (a?.x == null || a.y == null || a.z == null) return;
    const added = detector.push(Math.hypot(a.x, a.y, a.z), e.timeStamp);
    if (added) onSteps(added);
  };
  window.addEventListener("devicemotion", listen);
  return () => window.removeEventListener("devicemotion", listen);
}
