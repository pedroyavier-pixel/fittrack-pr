// El puente existe exclusivamente en la copia local incluida en la app firmada.
export type IOSStatus = {
  island: boolean;
  restAlerts: boolean;
  reminders: boolean;
  blocked: boolean;
};
export type IOSRequest =
  | { op: "rest"; id: string; until: number }
  | { op: "stop" | "logout" | "status" | "settings" | "ready" }
  | { op: "takeSignIn" }
  | { op: "challenge"; verifier: string }
  | { op: "plan"; items: { at: number; kind: string }[] }
  | { op: "notifications"; scope: "rest" | "workout"; enabled: boolean }
  | { op: "share"; file: string; text: string };

type NativeWindow = Window & {
  webkit?: {
    messageHandlers?: {
      fittrack?: { postMessage: (req: IOSRequest) => Promise<unknown> };
    };
  };
  fitTrackOpen?: (kind: string) => boolean;
};

export const nativeWindow = () => window as NativeWindow;
export function isNativeIOS() {
  return (
    typeof window !== "undefined" &&
    window.location.protocol === "fittrack:" &&
    window.location.hostname === "app" &&
    typeof nativeWindow().webkit?.messageHandlers?.fittrack?.postMessage ===
      "function"
  );
}
export async function iosRequest<T = unknown>(request: IOSRequest): Promise<T> {
  if (!isNativeIOS()) throw Error("Abre la app de iPhone.");
  return (await nativeWindow().webkit!.messageHandlers!.fittrack!.postMessage(
    request,
  )) as T;
}

// En algunos orígenes locales de WebKit se permite getRandomValues pero no randomUUID.
export function prepareIOS() {
  if (!isNativeIOS() || typeof crypto.randomUUID === "function") return;
  Object.defineProperty(crypto, "randomUUID", {
    value: () => {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const hex = Array.from(bytes, (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20),
      ].join("-");
    },
  });
}
