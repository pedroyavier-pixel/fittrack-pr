export const VAPID_PUBLIC_KEY =
  "BLeHv2_wvrmSJUQDaj04KD76eSgcAuO9WcnZqdd8TNmh6vFYUSZejog44lpLywOI_CNqS0dY6igchWWAuIT4RSo";
import { supabase } from "./client";
export const PUSH_TABLE = "fittrack_push_subscriptions";
export function pushSupport() {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  return {
    supported:
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window,
    ios,
    needsInstall: ios && !installed,
  };
}
export async function currentPush(userId: string) {
  if (!pushSupport().supported) return null;
  const reg = await navigator.serviceWorker.getRegistration(
    import.meta.env.BASE_URL,
  );
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return null;
  const { data, error } = await supabase
    .from(PUSH_TABLE)
    .select("id,enabled")
    .eq("user_id", userId)
    .eq("endpoint", sub.endpoint)
    .maybeSingle();
  if (error) throw error;
  return data?.enabled ? (data.id as string) : null;
}
export async function enablePush(userId: string) {
  // Call permission directly from the tap, before any network/worker awaits (iOS requirement).
  if (pushSupport().needsInstall || !pushSupport().supported)
    throw Error("Primero instala FitTrack en la pantalla de inicio.");
  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      "No se concedió el permiso. Puedes habilitarlo en Ajustes del iPhone → Notificaciones → FitTrack.",
    );
  const reg = await navigator.serviceWorker.getRegistration(
    import.meta.env.BASE_URL,
  );
  if (!reg?.active)
    throw Error("Espera a que se complete la instalación y vuelve a intentar.");
  const bytes = Uint8Array.from(
    atob(VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
  const previous = await reg.pushManager.getSubscription();
  const sub =
    previous ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: bytes,
    }));
  const { data, error } = await supabase
    .from(PUSH_TABLE)
    .upsert(
      {
        user_id: userId,
        endpoint: sub.endpoint,
        push_keys: sub.toJSON().keys,
        enabled: true,
      },
      { onConflict: "endpoint" },
    )
    .select("id")
    .single();
  if (error) {
    // A failed registration retry must not invalidate an existing subscription.
    if (!previous) await sub.unsubscribe();
    throw new Error(
      "No se pudo registrar este dispositivo. Comprueba la conexión y vuelve a intentarlo.",
    );
  }
  return data.id as string;
}
export async function disablePush(userId: string) {
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration(
    import.meta.env.BASE_URL,
  );
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  const { error } = await supabase
    .from(PUSH_TABLE)
    .update({ enabled: false })
    .eq("user_id", userId)
    .eq("endpoint", sub.endpoint);
  if (error) throw error;
  await sub.unsubscribe();
}
export async function testPush(subscriptionId: string) {
  const { data, error } = await supabase.functions.invoke("fittrack-push", {
    body: { subscriptionId },
  });
  if (error || data?.failed || !data?.sent)
    throw new Error(
      "No se pudo enviar la prueba. Espera un minuto y comprueba el registro.",
    );
}
