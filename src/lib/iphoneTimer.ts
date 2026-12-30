import { isNativeIOS } from "./ios";
import { clockPreferenceKey } from "./deviceData";

export const shortcutName = "FitTrack Descanso";
export const isIPhone = () => /iPhone|iPod/.test(navigator.userAgent);

export function timerLink(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  return (
    "shortcuts://run-shortcut?name=" +
    encodeURIComponent(shortcutName) +
    "&input=text&text=" +
    Math.ceil(seconds)
  );
}

export function autoClockEnabled(userId: string) {
  try {
    return (
      isIPhone() && localStorage.getItem(clockPreferenceKey(userId)) === "1"
    );
  } catch {
    return false;
  }
}

export function setAutoClock(userId: string, enabled: boolean) {
  if (enabled) localStorage.setItem(clockPreferenceKey(userId), "1");
  else localStorage.removeItem(clockPreferenceKey(userId));
}

// Solo desde el toque en ✓, después del guardado local y antes de perder
// la activación del usuario. Recargar o sincronizar nunca abre Atajos.
export function requestClockForSet(userId: string, restUntil: number) {
  if (isNativeIOS() || !restUntil || !autoClockEnabled(userId)) return;
  const url = timerLink((restUntil - Date.now()) / 1000);
  if (!url) return;
  try {
    location.assign(url);
  } catch {
    // Si iOS bloquea el enlace, sigue el descanso local y queda el botón manual.
  }
}
