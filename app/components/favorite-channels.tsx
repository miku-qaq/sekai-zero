"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { favoriteChannels } from "@/content/site";
import {
  clientChannelSnapshot,
  serverChannelSnapshot,
  setClientChannel,
  subscribeToChannel,
  type ChannelId,
} from "@/lib/character-channel";
import { sitePath } from "@/lib/site-path";
import styles from "./favorite-channels.module.css";
import { CharacterAlbum } from "./character-album";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
type ChannelTransition = {
  from: ChannelId;
  to: ChannelId;
  direction: "next" | "previous";
  ready: boolean;
};

function canAnimate() {
  return (
    document.documentElement.dataset.motion !== "off" &&
    !window.matchMedia(REDUCED_MOTION).matches
  );
}

/** The selected character pairs a dedicated fan illustration with the site theme. */
export function FavoriteChannels() {
  const [albumChannel, setAlbumChannel] = useState<ChannelId | null>(null);
  const [transition, setTransition] = useState<ChannelTransition | null>(null);
  const transitionRef = useRef<ChannelTransition | null>(null);
  const departureTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeChannel = useSyncExternalStore(
    subscribeToChannel,
    clientChannelSnapshot,
    serverChannelSnapshot,
  );

  const finishTransition = useCallback(() => {
    if (departureTimer.current) clearTimeout(departureTimer.current);
    departureTimer.current = null;
    transitionRef.current = null;
    setTransition(null);
  }, []);

  useEffect(() => {
    const preference = window.matchMedia(REDUCED_MOTION);
    function settleMotion() {
      if (!canAnimate() && transitionRef.current?.ready) finishTransition();
    }
    const observer = new MutationObserver(settleMotion);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    preference.addEventListener("change", settleMotion);
    window.addEventListener("sekai-motion-change", settleMotion);
    return () => {
      if (departureTimer.current) clearTimeout(departureTimer.current);
      observer.disconnect();
      preference.removeEventListener("change", settleMotion);
      window.removeEventListener("sekai-motion-change", settleMotion);
    };
  }, [finishTransition]);

  function selectChannel(channel: ChannelId) {
    const current = clientChannelSnapshot();
    if (current === channel) return;
    if (departureTimer.current) clearTimeout(departureTimer.current);
    // Keep the last visible portrait when several choices arrive before an image loads.
    const from =
      transitionRef.current && !transitionRef.current.ready
        ? transitionRef.current.from
        : current;
    if (from !== channel) {
      const next: ChannelTransition = {
        from,
        to: channel,
        direction:
          favoriteChannels.findIndex((entry) => entry.id === channel) >
          favoriteChannels.findIndex((entry) => entry.id === from)
            ? "next"
            : "previous",
        ready: false,
      };
      transitionRef.current = next;
      setTransition(next);
    } else finishTransition();
    setClientChannel(channel);
  }

  function revealPortrait(channel: ChannelId) {
    const pending = transitionRef.current;
    if (!pending || pending.to !== channel || pending.ready) return;
    if (!canAnimate()) {
      finishTransition();
      return;
    }
    const ready = { ...pending, ready: true };
    transitionRef.current = ready;
    setTransition(ready);
    departureTimer.current = setTimeout(finishTransition, 440);
  }

  function recoverPortrait(channel: ChannelId) {
    const pending = transitionRef.current;
    if (!pending || pending.to !== channel) return;
    finishTransition();
    setClientChannel(pending.from);
  }

  const active = favoriteChannels.find((channel) => channel.id === activeChannel)!;
  const previous = favoriteChannels.find((channel) => channel.id === transition?.from);

  return (
    <div className={styles.gallery}>
      <div className={styles.spotlight} data-direction={transition?.direction}>
        <a
          className={styles.artwork}
          href={sitePath(active.image)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`打开${active.name}角色画册`}
          aria-haspopup="dialog"
          onClick={(event) => {
            if (
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey ||
              event.button !== 0
            )
              return;
            if (!("HTMLDialogElement" in window)) return;
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
            setAlbumChannel(active.id);
          }}
          data-turning={transition?.ready || undefined}
        >
          <Image
            key={active.id}
            className={`${styles.portrait} ${styles.currentPortrait}`}
            data-loading={Boolean(transition && !transition.ready) || undefined}
            src={sitePath(active.image)}
            alt={active.imageAlt}
            width={1024}
            height={1536}
            sizes="(max-width: 600px) 58vw, (max-width: 1100px) 45vw, 370px"
            onLoad={() => revealPortrait(active.id)}
            onError={() => recoverPortrait(active.id)}
          />
          {previous ? (
            <span
              className={styles.previousPortrait}
              aria-hidden="true"
              key={previous.id}
            >
              <Image
                className={styles.portrait}
                src={sitePath(previous.image)}
                alt=""
                width={1024}
                height={1536}
                sizes="(max-width: 600px) 58vw, (max-width: 1100px) 45vw, 370px"
              />
            </span>
          ) : null}
        </a>
        <div className={styles.side}>
          <div className={styles.options} role="group" aria-label="切换喜爱角色主题">
            {favoriteChannels.map((channel) => {
              const selected = channel.id === activeChannel;
              return (
                <button
                  className={styles.option}
                  type="button"
                  key={channel.id}
                  aria-pressed={selected}
                  onClick={() => selectChannel(channel.id)}
                >
                  <Image
                    className={styles.thumbnail}
                    src={sitePath(channel.image)}
                    alt=""
                    width={1024}
                    height={1536}
                    sizes="52px"
                  />
                  <span className={styles.optionName}>
                    <strong>{channel.name}</strong>
                    <span className={styles.selected} aria-hidden="true">
                      {selected ? "✓" : ""}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <a
            className={styles.program}
            href={sitePath(active.program.href)}
            key={active.id}
          >
            {active.program.action}
          </a>
        </div>
      </div>
      {albumChannel ? (
        <CharacterAlbum
          initialChannel={albumChannel}
          selectedChannel={activeChannel}
          onSelectTheme={selectChannel}
          onClose={() => setAlbumChannel(null)}
        />
      ) : null}
    </div>
  );
}
