"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Cartridge } from "@/content/cartridges";
import { createCartridgeDraw, type DrawResult } from "@/lib/cartridge-draw";
import { GameCard } from "./cartridge";
import { reducedMotion } from "./card-light";
import styles from "./cartridge-draw.module.css";

type DrawProps = {
  cards: Cartridge[];
  scope: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  take: (card: Cartridge) => void;
};

function Dice() {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="7.7" cy="7.7" r="1.65" />
      <circle cx="12" cy="12" r="1.65" />
      <circle cx="16.3" cy="16.3" r="1.65" />
      <circle cx="7.7" cy="16.3" r="1.65" />
      <circle cx="16.3" cy="7.7" r="1.65" />
    </svg>
  );
}

function MysteryCard() {
  return (
    <span className={styles.mystery}>
      <span>
        <svg viewBox="0 0 15 17" fill="currentColor">
          <path d="M4 1h7v1h2v2h1v4h-2v2h-2v2H6V9h2V8h2V5H5v2H1V4h1V2h2zM6 14h4v3H6z" />
        </svg>
      </span>
    </span>
  );
}

function DrawDialog({
  cards,
  scope,
  setOpen,
  take,
  pick,
}: DrawProps & { pick: ReturnType<typeof createCartridgeDraw> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<DrawResult | null>(null);
  const pending = useRef(true);

  useEffect(() => {
    const box = dialog.current!;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    box.setAttribute("closedby", "any");
    box.showModal();
    return () => {
      box.close();
      document.documentElement.style.overflow = previous;
    };
  }, []);

  // Cancelling a shuffle before the reveal doesn't consume a game.
  const reveal = useCallback(() => {
    if (!pending.current || !dialog.current?.open) return;
    pending.current = false;
    setResult(pick(cards));
  }, [pick, cards]);

  useEffect(() => {
    if (result) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function preferenceChanged() {
      if (reducedMotion()) reveal();
    }
    const timer = window.setTimeout(
      reveal,
      reducedMotion() || cards.length === 1 ? 0 : 980,
    );
    motion.addEventListener("change", preferenceChanged);
    window.addEventListener("sekai-motion-change", preferenceChanged);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", preferenceChanged);
      window.removeEventListener("sekai-motion-change", preferenceChanged);
    };
  }, [cards.length, reveal, result]);

  function again() {
    if (!result || pending.current) return;
    pending.current = true;
    setResult(null);
  }
  const count = cards.length;
  return (
    <dialog
      className={styles.dialog}
      ref={dialog}
      aria-label="随机抽卡"
      onCancel={(event) => {
        event.preventDefault();
        setOpen(false);
      }}
      onClose={(event) => {
        if (event.currentTarget.isConnected && !event.currentTarget.open)
          setOpen(false);
      }}
    >
      <div className={styles.panel} data-revealed={!!result}>
        <div className={styles.top}>
          <span>
            {scope} · {count} 枚
          </span>
          <button type="button" aria-label="关闭抽卡" onClick={() => setOpen(false)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="m5 5 10 10M15 5 5 15"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <p className={styles.question}>今天玩什么？</p>
        <div className={styles.scene} aria-hidden="true">
          <div className={styles.ring} />
          <div className={styles.platform} />
          <div className={styles.sparks}>
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ "--angle": i * 30 + 15 + "deg" } as CSSProperties} />
            ))}
          </div>
          {result ? (
            <div className={styles.winner}>
              <GameCard card={result.card} />
            </div>
          ) : (
            <div className={styles.shuffle}>
              <MysteryCard />
              <MysteryCard />
              <MysteryCard />
            </div>
          )}
        </div>
        <div
          className={styles.info}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {result ? (
            <>
              <h2>{result.card.title}</h2>
              <div className={styles.progress}>
                <span aria-hidden="true">
                  {Array.from({ length: count }, (_, i) => (
                    <i key={i} data-seen={i < count - result.remaining} />
                  ))}
                </span>
                {result.remaining
                  ? "本轮还剩 " + result.remaining + " 枚"
                  : "本轮已抽完"}
              </div>
            </>
          ) : (
            <p>正在洗牌…</p>
          )}
        </div>
        <div className={styles.actions}>
          {result ? (
            <>
              {count > 1 && (
                <button type="button" className={styles.again} onClick={again}>
                  <Dice />
                  再抽一次
                </button>
              )}
              <button
                type="button"
                className={styles.accept}
                onClick={() => take(result.card)}
              >
                就玩这款
              </button>
            </>
          ) : (
            <button type="button" className={styles.skip} onClick={reveal}>
              直接揭晓
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function CartridgeDraw(props: DrawProps) {
  const [pick] = useState(createCartridgeDraw);
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="dialog"
        disabled={!props.cards.length}
        onClick={() => props.setOpen(true)}
      >
        <Dice />
        随机抽卡
      </button>
      {props.open &&
        props.cards.length > 0 &&
        createPortal(<DrawDialog {...props} pick={pick} />, document.body)}
    </>
  );
}
