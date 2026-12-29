export const clockPreferenceKey = (userId: string) => "ft-clock-auto:" + userId;

// Se ejecuta en cada pestaña que recibe el cambio de sesión. Nunca se
// elimina la única copia de cambios sin sincronizar si caduca el acceso.
export function clearDeviceData(userId: string) {
  const key = "fittrack-v1:" + userId;
  try {
    for (const item of [
      "ft-steps:" + userId,
      "ft-push:" + userId,
      "ft-push:" + userId + ":test",
      "fittrack-rest:" + userId,
      clockPreferenceKey(userId),
      "fittrack:home:" + userId,
    ])
      localStorage.removeItem(item);

    const saved = localStorage.getItem(key);
    if (!saved || !JSON.parse(saved).queue?.length)
      localStorage.removeItem(key);
  } catch {
    // El bloqueo del almacenamiento nunca debe impedir cerrar la sesión.
  }
}
