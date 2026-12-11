"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cartridgeLink, cartridgePath, type Cartridge } from "@/content/cartridges";
import { sitePath } from "@/lib/site-path";
import styles from "./keepsake.module.css";

function Print({ card }: { card: Cartridge | null }) {
  const [image, setImage] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  const url = new URL(
    sitePath(card ? cartridgeLink(card) : cartridgePath),
    location.origin,
  );

  useEffect(() => {
    const controller = new AbortController();
    let preview = "";
    async function prepare() {
      const { renderPoster } = await import("./poster");
      if (controller.signal.aborted) return;
      const blob = await renderPoster(card, controller.signal);
      if (controller.signal.aborted) return;
      preview = URL.createObjectURL(blob);
      setImage(preview);
    }
    prepare().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [card, attempt]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url.href);
      setCopy("copied");
    } catch {
      setCopy("manual");
    }
  }

  return (
    <>
      <div className={styles.print} aria-live="polite">
        {image ? (
          <Image
            src={image}
            alt={card ? card.title + " · 卡带海报" : "Mirena 的 Switch 卡带全收藏海报"}
            width={1440}
            height={2040}
            unoptimized
            loading="eager"
          />
        ) : failed ? (
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            生成失败，点此重试
          </button>
        ) : (
          "正在生成海报…"
        )}
      </div>
      <div className={styles.actions}>
        <button type="button" onClick={copyLink} aria-live="polite">
          {copy === "copied" ? "链接已复制" : card ? "复制卡带链接" : "复制展柜链接"}
        </button>
        {image ? (
          <a href={image} download={`Mirena-Switch-${card?.id ?? "collection"}.png`}>
            保存图片
          </a>
        ) : (
          <button type="button" disabled>
            保存图片
          </button>
        )}
      </div>
      {copy === "manual" && (
        <label className={styles.manual}>
          请手动复制链接
          <input
            readOnly
            value={url.href}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </>
  );
}

function PosterDialog({ card, close }: { card: Cartridge; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    const box = dialog.current!;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    box.setAttribute("closedby", "any");
    box.showModal();
    return () => {
      document.documentElement.style.overflow = previous;
      box.close();
    };
  }, []);
  return (
    <dialog
      className={styles.dialog}
      ref={dialog}
      aria-label="收藏海报"
      onClose={(event) => {
        if (!event.currentTarget.open) close();
      }}
    >
      <header>
        <h2>收藏海报</h2>
        <div className={styles.choices} role="group" aria-label="海报内容">
          <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>
            单枚
          </button>
          <button type="button" aria-pressed={all} onClick={() => setAll(true)}>
            全收藏
          </button>
        </div>
        <button
          type="button"
          className={styles.close}
          aria-label="关闭海报"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </header>
      <Print key={all ? "all" : card.id} card={all ? null : card} />
    </dialog>
  );
}

export function Keepsake({ card }: { card: Cartridge }) {
  const [picked, setPicked] = useState<Cartridge | null>(null);
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-label="分享卡带海报"
        aria-haspopup="dialog"
        title="制作收藏海报"
        onClick={() => setPicked(card)}
      >
        <span aria-hidden="true" />
        海报
      </button>
      {picked &&
        createPortal(
          <PosterDialog card={picked} close={() => setPicked(null)} />,
          document.body,
        )}
    </>
  );
}
