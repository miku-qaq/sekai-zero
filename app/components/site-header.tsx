"use client";

import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { usePathname } from "next/navigation";
import { siteConfig } from "@/content/site";
import { sitePath } from "@/lib/site-path";
import { CharacterMark } from "./character-mark";

const menuPrints = {
  "--menu-miku-print": `url("${sitePath("/artwork/clubroom/study.webp")}")`,
  "--menu-elaina-print": `url("${sitePath("/artwork/clubroom/screen.webp")}")`,
  "--menu-bocchi-print": `url("${sitePath("/artwork/clubroom/play.webp")}")`,
} as CSSProperties;

const THEME_STORAGE_KEY = "sekai-theme";
const THEME_CHANGE_EVENT = "sekai-theme-change";
type Theme = "light" | "dark";

function clientThemeSnapshot(): Theme {
  const explicitTheme = document.documentElement.dataset.theme;
  if (explicitTheme === "light" || explicitTheme === "dark") {
    return explicitTheme;
  }

  // The site is designed to open like a bright anime magazine. Dark mode is
  // still available as an explicit, persisted choice, but the operating
  // system theme no longer turns the first visit into a near-black page.
  return "light";
}

function serverThemeSnapshot(): Theme {
  return "light";
}

function subscribeToTheme(onStoreChange: () => void) {
  const notify = () => onStoreChange();
  window.addEventListener(THEME_CHANGE_EVENT, notify);

  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, notify);
  };
}

function navigationPath(pathname: string) {
  const base = sitePath("/").replace(/\/$/, "");
  const path =
    base && (pathname === base || pathname.startsWith(base + "/"))
      ? pathname.slice(base.length)
      : pathname;
  return (
    path
      .replace(/\/index\.html$/, "/")
      .replace(/\.html$/, "")
      .replace(/\/+$/, "") || "/"
  );
}

function isCurrentNavigationPath(currentPath: string, href: string) {
  const targetPath = href.replace(/\/+$/, "") || "/";
  if (currentPath === targetPath) return true;
  if (href === "/") return false;

  // Old public bookmarks stay readable, but their matching canonical channel
  // remains highlighted so visitors never feel that they left the museum.
  if (href === "/collections/" && /\/(?:anime|games)$/.test(currentPath)) {
    return true;
  }
  if (href === "/logs/" && /\/projects$/.test(currentPath)) return true;

  return currentPath.startsWith(`${targetPath}/`);
}

/**
 * The only stateful global navigation surface.
 * Theme preference is deliberately device-local and never requires an account.
 */
export function SiteHeader() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    clientThemeSnapshot,
    serverThemeSnapshot,
  );
  const currentPath = navigationPath(usePathname() ?? "/");
  const inMuseum =
    isCurrentNavigationPath(currentPath, "/collections/models/") ||
    currentPath === "/collections/devices/astral-miku";
  const themeChange = useRef<{ target: Theme; transition?: ViewTransition } | null>(
    null,
  );
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const menuButtonRef = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeWithEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && menuRef.current?.open) {
        closeMenu();
        menuButtonRef.current?.focus();
      }
    }

    // This is a disclosure navigation, not a modal: leaving it closes the panel
    // without trapping focus or interrupting the visitor's next action.
    function closeOutsideHeader(event: Event) {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        closeMenu();
      }
    }

    const mobileViewport = window.matchMedia("(max-width: 1040px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (!event.matches) closeMenu();
    }

    window.addEventListener("keydown", closeWithEscape);
    document.addEventListener("pointerdown", closeOutsideHeader);
    document.addEventListener("focusin", closeOutsideHeader);
    mobileViewport.addEventListener("change", closeOnDesktop);
    return () => {
      window.removeEventListener("keydown", closeWithEscape);
      document.removeEventListener("pointerdown", closeOutsideHeader);
      document.removeEventListener("focusin", closeOutsideHeader);
      mobileViewport.removeEventListener("change", closeOnDesktop);
    };
  }, []);

  function toggleTheme(event: ReactMouseEvent<HTMLButtonElement>) {
    const root = document.documentElement;
    const previous = themeChange.current;
    const target =
      (previous?.target ?? clientThemeSnapshot()) === "dark" ? "light" : "dark";
    previous?.transition?.skipTransition();
    const change: { target: Theme; transition?: ViewTransition } = { target };
    themeChange.current = change;

    function apply() {
      if (themeChange.current !== change) return;
      root.dataset.theme = target;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, target);
      } catch {
        // Keep theme switching available when storage is disabled.
      }
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    }
    function finish() {
      if (themeChange.current !== change) return;
      themeChange.current = null;
      delete root.dataset.themeReveal;
      root.style.removeProperty("--theme-x");
      root.style.removeProperty("--theme-y");
    }

    if (
      !document.startViewTransition ||
      root.dataset.motion === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      apply();
      finish();
      return;
    }
    const button = event.currentTarget.getBoundingClientRect();
    root.style.setProperty("--theme-x", `${button.left + button.width / 2}px`);
    root.style.setProperty("--theme-y", `${button.top + button.height / 2}px`);
    root.dataset.themeReveal = "true";
    const transition = document.startViewTransition(apply);
    change.transition = transition;
    void transition.ready.catch(() => {});
    void transition.finished.then(finish, finish);
  }

  function closeMenu() {
    if (menuRef.current?.open) menuRef.current.open = false;
  }

  return (
    <header className="site-header" ref={headerRef}>
      <div className="header-inner">
        <a
          className="brand"
          href={sitePath("/")}
          onClick={closeMenu}
          aria-label={`${siteConfig.name} · 返回首页`}
        >
          <CharacterMark />
          <span>{siteConfig.name}</span>
        </a>

        <nav id="primary-navigation" className="desktop-navigation" aria-label="主导航">
          {siteConfig.navigation.map((item) => (
            <a
              key={item.href}
              href={sitePath(item.href)}
              aria-current={
                isCurrentNavigationPath(currentPath, item.href) ? "page" : undefined
              }
            >
              {item.label}
            </a>
          ))}
          <a
            href={sitePath("/infra/")}
            aria-current={
              isCurrentNavigationPath(currentPath, "/infra/") ? "page" : undefined
            }
          >
            AI Infra Lab
          </a>
        </nav>

        <div className="header-actions">
          <a
            className="header-cta"
            href={sitePath("/collections/models/")}
            aria-current={inMuseum ? "location" : undefined}
            onClick={closeMenu}
          >
            3D 展厅
          </a>
          <button
            className="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
            aria-pressed={theme === "dark"}
            title={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
            suppressHydrationWarning
          >
            <svg className="sun-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
            </svg>
            <svg className="moon-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.9 13.1A9 9 0 0 1 10.9 3.1a9 9 0 1 0 10 10Z" />
            </svg>
          </button>
          <details className="mobile-menu" ref={menuRef} suppressHydrationWarning>
            <summary
              ref={menuButtonRef}
              className="menu-toggle"
              role="button"
              aria-controls="mobile-navigation"
            >
              <span className="sr-only menu-open-label">打开导航菜单</span>
              <span className="sr-only menu-close-label">关闭导航菜单</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path className="menu-open-label" d="M4 7h16M4 12h16M4 17h16" />
                <path className="menu-close-label" d="M6 6l12 12M6 18 18 6" />
              </svg>
            </summary>
            <nav
              id="mobile-navigation"
              className="mobile-navigation"
              aria-label="移动端导航"
              style={menuPrints}
            >
              <span className="menu-illustration" aria-hidden="true" />
              <div className="menu-destinations">
                {siteConfig.navigation.map((item) => (
                  <a
                    key={item.href}
                    href={sitePath(item.href)}
                    onClick={closeMenu}
                    aria-current={
                      isCurrentNavigationPath(currentPath, item.href)
                        ? "page"
                        : undefined
                    }
                  >
                    {item.label}
                  </a>
                ))}
                <a
                  className="mobile-lab-link"
                  href={sitePath("/infra/")}
                  onClick={closeMenu}
                  aria-current={
                    isCurrentNavigationPath(currentPath, "/infra/") ? "page" : undefined
                  }
                >
                  <strong>MIKU AI Infra Lab</strong>
                </a>
              </div>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
