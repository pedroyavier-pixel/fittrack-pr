// El arrastre del modelo 3D usa Pointer Events. WebKit, además, envía
// eventos de gesto al separar los dedos, incluso fuera del visor.
export function installSingleTouch(doc: Document) {
  const controller = new AbortController();
  const options = { capture: true, passive: false, signal: controller.signal };
  let touching = false;
  let blocked = false;
  let unlockTimer = 0;

  function cancel(event: Event) {
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
  }

  function onPointer(event: PointerEvent) {
    // El segundo pointerdown llega antes de touchstart.
    if (event.pointerType !== "touch") return;
    if (event.type === "pointerdown" && event.isPrimary && unlockTimer) reset();
    if (!event.isPrimary || blocked) cancel(event);
  }

  function setBlocked(value: boolean) {
    if (blocked === value) return;
    blocked = value;
    // También frena el desplazamiento si ya se inició con el primer dedo.
    if (blocked) {
      doc.documentElement.classList.add("multi-touch");
      doc.addEventListener("touchmove", cancel, options);
      doc.addEventListener("pointermove", onPointer, options);
    } else {
      doc.removeEventListener("touchmove", cancel, true);
      doc.removeEventListener("pointermove", onPointer, true);
    }
  }

  function onTouch(event: TouchEvent) {
    if (event.type === "touchstart") {
      if (unlockTimer || (blocked && event.touches.length === 1)) reset();
      setBlocked(event.touches.length > 1);
    }
    touching = event.touches.length > 0;
    if (!blocked) return;
    cancel(event);
    // Conserva el bloqueo hasta soltar todos los dedos. El navegador todavía
    // puede aplicar la última parte de la inercia al procesar touchend.
    if (!touching) {
      setBlocked(false);
      unlockTimer = window.setTimeout(reset, 100);
    }
  }

  function onGesture(event: Event) {
    if (touching) cancel(event);
  }

  function reset() {
    window.clearTimeout(unlockTimer);
    unlockTimer = 0;
    touching = false;
    setBlocked(false);
    doc.documentElement.classList.remove("multi-touch");
  }

  doc.addEventListener("touchstart", onTouch, options);
  doc.addEventListener("touchend", onTouch, options);
  doc.addEventListener("touchcancel", onTouch, options);
  doc.addEventListener("pointerdown", onPointer, options);
  doc.addEventListener("gesturestart", onGesture, options);
  doc.addEventListener("gesturechange", onGesture, options);
  doc.addEventListener("visibilitychange", reset, options);
  return () => {
    reset();
    controller.abort();
  };
}
