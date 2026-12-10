"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ModelImage } from "../../model-image";
import { modelAsset, modelPoster } from "@/lib/model-asset";
import type { AstralControls, AstralSelection, AstralView } from "./astral-scene";
import type { TriggerLabels, TriggerSide, TriggerView } from "./controller-triggers";
import styles from "./astral-viewer.module.css";

const cardViews: { id: AstralView; label: string }[] = [
  { id: "studio", label: "斜前方" },
  { id: "front", label: "风扇面" },
  { id: "back", label: "双人背板" },
  { id: "rail", label: "灯带侧" },
  { id: "ports", label: "接口" },
];

const modelViews: typeof cardViews = [
  { id: "studio", label: "展台视角" },
  { id: "front", label: "正面" },
  { id: "back", label: "背面" },
  { id: "rail", label: "顶部" },
  { id: "ports", label: "侧面" },
];

type Props = {
  slug?: string;
  name?: string;
  angles?: readonly [number, number, number];
  portrait?: string;
};

function TriggerControls({
  labels,
  onFocus,
  onPress,
}: {
  labels: TriggerLabels;
  onFocus: (view: TriggerView) => void;
  onPress: (side: TriggerSide, down: boolean) => void;
}) {
  const [held, setHeld] = useState({ left: false, right: false });
  const [focus, setFocus] = useState<TriggerView>("pair");
  const hint = useId();
  return (
    <div className={styles.triggers} role="group" aria-label="扳机控制">
      <label className={styles.triggerPicker}>
        观察位置
        <select
          value={focus}
          onChange={(event) => {
            const next = event.target.value as TriggerView;
            onFocus(next);
            setFocus(next);
          }}
        >
          <option value="pair">双侧肩键与扳机</option>
          <option value="left">左侧近景</option>
          <option value="right">右侧近景</option>
        </select>
      </label>
      <div
        className={styles.triggerActions}
        aria-describedby={hint}
        role="group"
        aria-label="试按扳机"
      >
        {(["left", "right"] as const).map((side) => (
          <button
            key={side}
            type="button"
            aria-pressed={held[side]}
            onClick={() => {
              const down = !held[side];
              onPress(side, down);
              setHeld((prior) => ({ ...prior, [side]: down }));
            }}
          >
            {side === "left" ? "左扳机" : "右扳机"} <b>{labels[side]}</b>
          </button>
        ))}
      </div>
      <span className={styles.triggerHint} id={hint}>
        点一下按住，再点一下松开。
      </span>
    </div>
  );
}

export function AstralViewer({
  slug = "astral-miku",
  name = "ROG 夜神 RTX 5080",
  angles,
  portrait,
}: Props) {
  const isCard = slug === "astral-miku";
  const isCollectible = slug.startsWith("collectibles/");
  const views = isCard ? cardViews : modelViews;
  const initialView = isCard ? "back" : "studio";
  const canvas = useRef<HTMLCanvasElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const controls = useRef<AstralControls | null>(null);
  const helpId = useId();
  const [state, setState] = useState<"loading" | "ready" | "fallback">("loading");
  const [view, setView] = useState<AstralSelection>(initialView);
  const [spinning, setSpinning] = useState(false);
  const [fanCount, setFanCount] = useState(0);
  const [fanLabels, setFanLabels] = useState<string[]>([]);
  const [selectedFan, setSelectedFan] = useState("");
  const [slow, setSlow] = useState(false);
  const [fanView, setFanView] = useState(false);
  const [triggerLabels, setTriggerLabels] = useState<TriggerLabels>();
  const [triggerView, setTriggerView] = useState(false);
  const [artworkModel, setArtworkModel] = useState<string | null>(null);
  const [roji, setRoji] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const surface = canvas.current,
      shade = shadow.current;
    if (!surface || !shade) return;
    let alive = true;
    let mounted: AstralControls | null = null;
    async function mount() {
      try {
        const { mountAstralScene } = await import("./astral-scene");
        if (!alive || !surface || !shade) return;
        mounted = mountAstralScene(
          surface,
          shade,
          modelAsset(slug),
          ({ hasArtwork, fanCount, fanLabels, triggerLabels }) => {
            if (!alive) return;
            setArtworkModel(hasArtwork ? slug : null);
            setFanCount(fanCount);
            setFanLabels(fanLabels);
            setTriggerLabels(triggerLabels);
            setState("ready");
          },
          (value) => {
            if (alive) setSpinning(value);
          },
          () => {
            if (alive) setState("fallback");
          },
          (selection) => {
            if (!alive) return;
            setView(selection);
            if (selection !== "free") {
              setFanView(selection === "fans");
              setTriggerView(selection === "triggers");
              if (selection !== "fans") setSelectedFan("");
            }
          },
          isCard,
          angles,
        );
        controls.current = mounted;
      } catch {
        if (alive) setState("fallback");
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void mount();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(surface);
    return () => {
      alive = false;
      observer.disconnect();
      mounted?.dispose();
      controls.current = null;
    };
  }, [attempt, slug, isCard, angles]);

  const ready = state === "ready";
  return (
    <section
      className={styles.viewer}
      aria-label={name + "三维展柜"}
      data-astral-state={state}
      data-astral-view={view}
      data-fan-playback={
        ready && fanCount ? (spinning ? "playing" : "paused") : undefined
      }
    >
      <div className={styles.stage} data-astral-stage="">
        <div className={styles.shadow} aria-hidden="true" ref={shadow} />
        <ModelImage
          className={styles.poster}
          slug={slug}
          alt={name + (isCard ? "模型的 RO姬与初音未来双人背板" : "的三维展品预览")}
          fetchPriority="high"
          sizes="(max-width: 700px) calc(100vw - 40px), (max-width: 1330px) 92vw, 1200px"
          loading="eager"
        />
        <canvas
          key={attempt}
          className={styles.canvas}
          ref={canvas}
          tabIndex={ready ? 0 : -1}
          aria-label={"旋转与缩放" + name + "模型"}
          aria-describedby={helpId}
        />
      </div>
      <div className={styles.toolbar}>
        <div className={styles.presets} role="group" aria-label="观察角度">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!ready}
              aria-pressed={view === item.id}
              onClick={() => controls.current?.preset(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className={styles.adjust} role="group" aria-label="展柜控制">
          {ready && triggerLabels && (
            <button
              type="button"
              className={styles.triggerButton}
              aria-pressed={triggerView}
              onClick={() =>
                triggerView
                  ? controls.current?.preset(initialView)
                  : controls.current?.showTriggers()
              }
            >
              {triggerView ? "返回整机" : "查看扳机"}
            </button>
          )}
          {artworkModel === slug && (
            <button
              type="button"
              className={styles.fan}
              disabled={!ready}
              aria-pressed={view === "artwork"}
              onClick={() => controls.current?.showArtwork()}
            >
              {isCollectible ? "近看表情" : "近看联名图案"}
            </button>
          )}
          {slug === "miku-gs7" && (
            <button
              type="button"
              className={styles.fan}
              disabled={!ready}
              aria-pressed={roji}
              onClick={() => {
                const next = !roji;
                setRoji(next);
                controls.current?.lenticular(next);
              }}
            >
              RO姬光栅画
            </button>
          )}
          <span className={styles.zoom}>
            <button
              type="button"
              aria-label="缩小模型"
              disabled={!ready}
              onClick={() => controls.current?.zoom(1 / 1.2)}
            >
              −
            </button>
            <button
              type="button"
              aria-label="放大模型"
              disabled={!ready}
              onClick={() => controls.current?.zoom(1.2)}
            >
              ＋
            </button>
          </span>
          <a
            className={styles.hdLink}
            href={portrait ?? modelPoster(slug, true)}
            title={portrait ? "Blender 棚拍渲染 · 1600 × 2000" : undefined}
          >
            {isCollectible ? "高清模型图" : "查看高清整机图"}
          </a>
        </div>
      </div>
      {ready && triggerView && triggerLabels && (
        <TriggerControls
          labels={triggerLabels}
          onFocus={(side) => controls.current?.showTriggers(side)}
          onPress={(side, down) => controls.current?.pressTrigger(side, down)}
        />
      )}
      {ready && fanCount > 0 && (
        <div className={styles.cooling} role="group" aria-label="风扇控制">
          <span className={styles.fanCount}>{fanCount} 枚风扇</span>
          <div className={styles.coolingActions}>
            <button
              type="button"
              onClick={() =>
                fanView
                  ? controls.current?.preset(initialView)
                  : controls.current?.showFans()
              }
            >
              {fanView ? "返回整机" : "查看风扇"}
            </button>
            <button
              type="button"
              aria-pressed={slow}
              onClick={() => {
                const next = !slow;
                setSlow(next);
                controls.current?.slowFans(next);
              }}
            >
              慢动作
            </button>
            <button
              type="button"
              className={styles.playback}
              onClick={() => controls.current?.fans(!spinning)}
            >
              <span aria-hidden="true">{spinning ? "Ⅱ" : "▷"}</span>
              {spinning ? "暂停风扇" : "启动风扇"}
            </button>
          </div>
          {fanView && fanLabels.length > 1 && (
            <label className={styles.fanPicker}>
              观察位置
              <select
                value={selectedFan}
                onChange={(event) => {
                  const label = event.target.value;
                  setSelectedFan(label);
                  controls.current?.showFans(label);
                }}
              >
                <option value="">整组风扇</option>
                {fanLabels.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <div className={styles.help} id={helpId}>
        {state === "ready" && (
          <span>拖动旋转，滚轮或双指缩放。用键盘时，方向键旋转，Home 复位。</span>
        )}
        {state === "loading" && (
          <>
            <span role="status" className={styles.loading}>
              三维模型加载中…
            </span>
            <noscript> 可查看展品预览图，启用 JavaScript 后可旋转模型。</noscript>
          </>
        )}
        {state === "fallback" && (
          <>
            <span role="status">当前显示模型预览图。</span>{" "}
            <button
              type="button"
              onClick={() => {
                setState("loading");
                setView(initialView);
                setRoji(false);
                setSpinning(false);
                setFanView(false);
                setTriggerView(false);
                setTriggerLabels(undefined);
                setFanCount(0);
                setSelectedFan("");
                setFanLabels([]);
                setSlow(false);
                setAttempt((value) => value + 1);
              }}
            >
              重新加载三维视图
            </button>
          </>
        )}
      </div>
    </section>
  );
}
