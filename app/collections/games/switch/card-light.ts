import type { PointerEvent } from "react";

export function reducedMotion() {
  return (
    document.documentElement.dataset.motion === "off" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Measure the stationary hit area, never the tilting surface inside it. */
export function lightCard(event: PointerEvent<HTMLButtonElement>) {
  if (
    !event.isPrimary ||
    (event.type === "pointermove" &&
      (event.pointerType === "touch" || event.buttons)) ||
    reducedMotion()
  )
    return;
  const button = event.currentTarget;
  const bounds = button.getBoundingClientRect();
  setLight(
    button,
    (event.clientX - bounds.left) / bounds.width,
    (event.clientY - bounds.top) / bounds.height,
  );
}

export function setLight(button: HTMLElement, x: number, y: number) {
  const unit = (v: number) => Math.max(0, Math.min(1, v)).toFixed(3);
  button.style.setProperty("--px", unit(x));
  button.style.setProperty("--py", unit(y));
}

// Lift the existing physical slot. The rack retains its order and selection.
export function liftCard(button: HTMLButtonElement, held: boolean) {
  const from = getComputedStyle(button).transform;
  for (const animation of button.getAnimations()) animation.cancel();
  button.toggleAttribute("data-held", held);
  if (held) setLight(button, 0.38, 0.42);
  if (reducedMotion()) return;
  button.animate([{ transform: from, zIndex: 2100 }, { zIndex: 2100 }], {
    id: "lift-card",
    duration: held ? 330 : 260,
    easing: held ? "cubic-bezier(.2,.82,.28,1.12)" : "cubic-bezier(.2,.7,.25,1)",
  });
}
