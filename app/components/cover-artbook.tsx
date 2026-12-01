"use client";

import {
  useEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import styles from "../home.module.css";

const coverSelector = 'input[name="home-cover"]';

function step(figure: HTMLElement, offset: number, moveFocus: boolean) {
  const radios = Array.from(figure.querySelectorAll<HTMLInputElement>(coverSelector));
  const selected = radios.findIndex((radio) => radio.checked);
  if (selected < 0) return;
  const next = radios[(selected + offset + radios.length) % radios.length];
  if (moveFocus) next.focus();
  next.click();
}

export function CoverRadio({ value }: { value: string }) {
  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const figure = event.currentTarget.closest("figure");
    if (!figure) return;
    event.preventDefault();
    step(figure, event.key === "ArrowRight" ? 1 : -1, true);
  }
  return (
    <input
      id={`home-cover-${value}`}
      type="radio"
      name="home-cover"
      value={value}
      defaultChecked={value === "group"}
      onKeyDown={navigate}
    />
  );
}

function clearTurn(figure: HTMLElement) {
  delete figure.dataset.turn;
  const underlay = figure.querySelector<HTMLElement>("[data-leaving]");
  if (underlay) {
    delete underlay.dataset.leaving;
    underlay.inert = false;
  }
}

/** Touch swipes select the same native radios that also work before hydration. */
export function CoverArtbook({ children }: { children: ReactNode }) {
  const artbook = useRef<HTMLElement>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const previous = useRef("group");

  useEffect(() => {
    const figure = artbook.current;
    if (!figure) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reset = () => clearTurn(figure);
    function syncStorage(event: StorageEvent) {
      if (event.key === "sekai-motion") reset();
    }
    const restoreChoice = () => {
      previous.current =
        figure.querySelector<HTMLInputElement>(`${coverSelector}:checked`)?.value ??
        "group";
      reset();
    };
    restoreChoice();
    window.addEventListener("pageshow", restoreChoice);
    window.addEventListener("sekai-motion-change", reset);
    window.addEventListener("storage", syncStorage);
    motion.addEventListener("change", reset);
    return () => {
      window.removeEventListener("pageshow", restoreChoice);
      window.removeEventListener("sekai-motion-change", reset);
      window.removeEventListener("storage", syncStorage);
      motion.removeEventListener("change", reset);
    };
  }, []);

  function turn(event: FormEvent<HTMLElement>) {
    const radio = event.target;
    if (!(radio instanceof HTMLInputElement) || radio.name !== "home-cover") return;
    const figure = event.currentTarget;
    const from = previous.current;
    previous.current = radio.value;
    clearTurn(figure);
    if (
      from === radio.value ||
      document.documentElement.dataset.motion === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const radios = Array.from(figure.querySelectorAll<HTMLInputElement>(coverSelector));
    const distance =
      radios.indexOf(radio) - radios.findIndex((item) => item.value === from);
    const last = radios.length - 1;
    figure.dataset.turn =
      distance === -last || (distance > 0 && distance < last) ? "next" : "previous";

    const underlay = figure.querySelector<HTMLElement>(`[data-sheet="${from}"]`);
    if (underlay) {
      underlay.dataset.leaving = "";
      underlay.inert = true;
    }
  }

  function begin(event: PointerEvent<HTMLElement>) {
    if (
      event.pointerType !== "touch" ||
      !event.isPrimary ||
      !(event.target instanceof Element) ||
      !event.target.closest(`.${styles.sheets}`)
    )
      return;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function finish(event: PointerEvent<HTMLElement>) {
    const point = start.current;
    if (!point || point.id !== event.pointerId) return;
    start.current = null;
    const dx = event.clientX - point.x;
    if (Math.abs(dx) < 35 || Math.abs(dx) < 1.5 * Math.abs(event.clientY - point.y))
      return;
    step(event.currentTarget, dx < 0 ? 1 : -1, false);
  }

  return (
    <figure
      ref={artbook}
      className={styles.artbook}
      onChange={turn}
      onAnimationEnd={(event) => {
        if (
          event.target instanceof HTMLElement &&
          event.target.matches("[data-sheet]:not([data-leaving])")
        )
          clearTurn(event.currentTarget);
      }}
      onPointerDown={begin}
      onPointerUp={finish}
      onPointerCancel={() => {
        start.current = null;
      }}
    >
      {children}
    </figure>
  );
}
