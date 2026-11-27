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
    const wide = window.matchMedia("(min-width: 1150px)");
    function adapt() {
      if (details.current) details.current.open = wide.matches;
    }
    adapt();
    wide.addEventListener("change", adapt);
    return () => wide.removeEventListener("change", adapt);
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
