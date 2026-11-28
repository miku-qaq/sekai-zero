"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ReaderNav({
  title,
  className,
  children,
}: {
  title: string;
  className: string;
  children: ReactNode;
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
  return (
    <nav aria-label={title} className={className}>
      <details ref={details} open>
        <summary>{title}</summary>
        {children}
      </details>
    </nav>
  );
}
