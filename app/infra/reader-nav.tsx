"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ReaderNav({
  title,
  className,
  children,
  trackSections = false,
}: {
  title: string;
  className: string;
  children: ReactNode;
  trackSections?: boolean;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const panel = details.current;
    if (!panel) return;
    const wide = window.matchMedia("(min-width: 1150px)");
    const adapt = () => {
      if (wide.matches) panel.removeAttribute("name");
      else panel.setAttribute("name", "lesson-navigation");
      panel.open = wide.matches;
    };
    const followSection = (event: MouseEvent) => {
      const link =
        event.target instanceof Element && event.target.closest('a[href^="#"]');
      if (
        !wide.matches &&
        link &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        !event.altKey
      )
        panel.open = false;
    };
    adapt();
    wide.addEventListener("change", adapt);
    panel.addEventListener("click", followSection);
    return () => {
      wide.removeEventListener("change", adapt);
      panel.removeEventListener("click", followSection);
    };
  }, []);
  useEffect(() => {
    const panel = details.current;
    if (!trackSections || !panel) return;
    const entries = Array.from(
      panel.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'),
    ).flatMap((link) => {
      const section = document.getElementById(link.hash.slice(1));
      return section ? [{ link, section }] : [];
    });
    let frame = 0;
    let current: HTMLAnchorElement | undefined;
    function update() {
      frame = 0;
      const readingLine = Math.max(100, window.innerHeight * 0.23);
      let next: HTMLAnchorElement | undefined;
      for (const { link, section } of entries) {
        if (section.getBoundingClientRect().top > readingLine) break;
        next = link;
      }
      if (next === current) return;
      current?.removeAttribute("aria-current");
      next?.setAttribute("aria-current", "location");
      current = next;
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.cancelAnimationFrame(frame);
      current?.removeAttribute("aria-current");
    };
  }, [trackSections]);
  return (
    <nav aria-label={title} className={className}>
      <details ref={details}>
        <summary>{title}</summary>
        {children}
      </details>
    </nav>
  );
}
