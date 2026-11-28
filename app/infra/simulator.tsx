"use client";

import { lazy, Suspense, useEffect, useId, useMemo, useState } from "react";
import { predictionFor } from "@/lib/infra-prediction";
import { defaults } from "@/lib/infra-simulation-model";
import type { Diagram, Frame, Simulation } from "@/lib/infra-simulation-model";
import type { SimulationFamily } from "@/lib/infra-simulation";
import { sitePath } from "@/lib/site-path";
import styles from "./simulator.module.css";

function StateDiagram({ diagram }: { diagram: Diagram }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption>{diagram.title}</caption>
        <thead>
          <tr>
            <td aria-hidden="true" />
            {diagram.columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {diagram.rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {row.cells.map((entry, i) => {
                const data = typeof entry === "object" ? entry : { text: entry };
                return (
                  <td data-current={data.active || undefined} key={i}>
                    {data.active && <span className="sr-only">本步选中，</span>}
                    {data.text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RooflinePlot({ plot }: { plot: NonNullable<Frame["plot"]> }) {
  const { intensities, ceilings, active, peak } = plot;
  const x = (i: number) => 52 + i * 38;
  const y = (v: number) => 139 - ((Math.log2(v) + 3) * 118) / (Math.log2(peak) + 3);
  return (
    <svg
      className={styles.plot}
      viewBox="0 0 390 180"
      role="img"
      aria-label={
        "理论 Roofline 上界，当前算术强度 " +
        intensities[active] +
        " FLOP/B，上界 " +
        ceilings[active] +
        " TFLOP/s。数值见下表。"
      }
    >
      <text x="10" y="14">
        TFLOP/s
      </text>
      {[0.25, 1, 4, 8, 16, 32]
        .filter((v) => v <= peak)
        .map((v) => (
          <g key={v}>
            <line x1="49" y1={y(v)} x2="357" y2={y(v)} />
            <text x="44" y={y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
      <path className={styles.axis} d="M52 20 V139 H357" />
      {intensities.map(
        (v, i) =>
          i % 2 === 0 && (
            <text key={v} x={x(i)} y="155" textAnchor="middle">
              {v}
            </text>
          ),
      )}
      <text x="357" y="174" textAnchor="end">
        I · FLOP/B
      </text>
      <polyline points={ceilings.map((v, i) => x(i) + "," + y(v)).join(" ")} />
      <circle cx={x(active)} cy={y(ceilings[active])} r="5" />
    </svg>
  );
}

function Prediction({
  target,
}: {
  target: NonNullable<ReturnType<typeof predictionFor>>;
}) {
  const [guess, setGuess] = useState("");
  const [checked, setChecked] = useState(false);
  return (
    <form
      className={styles.predictBox}
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
      }}
    >
      <label>
        先预测最终的{target.label}
        <input
          type="number"
          step="any"
          value={guess}
          required
          onChange={(event) => {
            setGuess(event.target.value);
            setChecked(false);
          }}
        />
      </label>
      <button type="submit">核对预测</button>
      {checked && (
        <p role="status">
          {Number(guess) === target.value ? "预测正确。" : "再沿数据流核对一次。"}{" "}
          当前参数的结果为 {target.value}。{target.formula}
        </p>
      )}
    </form>
  );
}

function Player({
  kind,
  model,
  standalone,
}: {
  kind: string;
  model: Simulation;
  standalone?: boolean;
}) {
  const headingId = useId();
  const [parameters, setParameters] = useState(() => defaults(model));
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const frames = useMemo(() => model.frames(parameters), [model, parameters]);
  const last = frames.length - 1;
  const playing = running && step < last;
  const frame = frames[step];
  const prediction = predictionFor(kind, frames);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(
      () => setStep((current) => Math.min(last, current + 1)),
      1300,
    );
    return () => window.clearTimeout(timer);
  }, [playing, step, last]);

  function seek(to: number) {
    setRunning(false);
    setStep(to);
  }

  return (
    <section className={styles.simulator} aria-labelledby={headingId}>
      <header className={styles.header}>
        <h3 id={headingId} className={standalone ? "sr-only" : undefined}>
          {model.title}
        </h3>
        <p>{model.prompt}</p>
      </header>
      <div className={styles.parameters}>
        {model.knobs.map((k) => (
          <label key={k.key}>
            <span>{k.label}</span>
            <select
              value={parameters[k.key]}
              onChange={(e) => {
                setParameters({ ...parameters, [k.key]: Number(e.target.value) });
                seek(0);
              }}
            >
              {k.values.map((value) => (
                <option key={value} value={value}>
                  {value}
                  {k.unit ? " " + k.unit : ""}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {prediction && (
        <Prediction key={JSON.stringify(parameters)} target={prediction} />
      )}
      <div className={styles.stage}>
        <div
          className={styles.stepTitle}
          aria-live={playing ? "off" : "polite"}
          aria-atomic="true"
        >
          <span>
            {step + 1} / {frames.length}
          </span>
          <strong>{frame.title}</strong>
        </div>
        {frame.plot && <RooflinePlot plot={frame.plot} />}
        <div className={styles.diagrams}>
          {frame.diagrams.map((diagram) => (
            <StateDiagram key={diagram.title} diagram={diagram} />
          ))}
        </div>
        <div className={styles.legend}>
          <i aria-hidden="true" />
          本步关注的数据
        </div>
        <p>{frame.explanation}</p>
        <div className={styles.formula}>{frame.formula}</div>
        <dl className={styles.metrics}>
          {frame.metrics.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.primary}
          onClick={() => {
            if (step === last) setStep(0);
            setRunning(!playing);
          }}
        >
          {playing ? "暂停" : step === last ? "重新播放" : "播放"}
        </button>
        <button type="button" onClick={() => seek(step - 1)} disabled={step === 0}>
          上一步
        </button>
        <button type="button" onClick={() => seek(step + 1)} disabled={step === last}>
          单步执行
        </button>
        <button type="button" onClick={() => seek(0)}>
          回到起点
        </button>
      </div>
      <details className={styles.notes}>
        <summary>教学模型的假设与来源</summary>
        <p>{model.assumptions}</p>
        <a href={model.source[1]}>{model.source[0]}</a>
      </details>
    </section>
  );
}

type PlayerProps = { kind: string; standalone?: boolean };
function loadPlayer(load: () => Promise<Record<string, Simulation>>) {
  return lazy(async () => {
    const models = await load();
    return {
      default: function Loaded({ kind, standalone }: PlayerProps) {
        return (
          <Player key={kind} kind={kind} model={models[kind]} standalone={standalone} />
        );
      },
    };
  });
}
const players = {
  systems: loadPlayer(() =>
    import("@/lib/infra-simulation-systems").then((m) => m.systemsSimulations),
  ),
  gpu: loadPlayer(() =>
    import("@/lib/infra-simulation-gpu").then((m) => m.gpuSimulations),
  ),
  kernels: loadPlayer(() =>
    import("@/lib/infra-simulation-kernels").then((m) => m.kernelSimulations),
  ),
  distributed: loadPlayer(() =>
    import("@/lib/infra-simulation-distributed").then((m) => m.distributedSimulations),
  ),
  training: loadPlayer(() =>
    import("@/lib/infra-simulation-training").then((m) => m.trainingSimulations),
  ),
  extraGpu: loadPlayer(() =>
    import("@/lib/infra-simulation-extra-gpu").then((m) => m.extraGpuSimulations),
  ),
  extraMoe: loadPlayer(() =>
    import("@/lib/infra-simulation-extra-moe").then((m) => m.extraMoeSimulations),
  ),
  workshop: loadPlayer(() =>
    import("@/lib/infra-simulation-workshop").then((m) => m.workshopSimulations),
  ),
  network: loadPlayer(() =>
    import("@/lib/infra-simulation-network").then((m) => m.networkSimulations),
  ),
} satisfies Record<SimulationFamily, ReturnType<typeof loadPlayer>>;
export default function Simulator({
  kind,
  family,
  standalone,
}: PlayerProps & { family: SimulationFamily }) {
  const Loaded = players[family];
  return (
    <Suspense fallback={<p role="status">正在载入交互实验…</p>}>
      <Loaded kind={kind} standalone={standalone} />
    </Suspense>
  );
}

export function LessonSimulator({
  options,
}: {
  options: { id: string; family: SimulationFamily; title: string; path: string }[];
}) {
  const [selected, setSelected] = useState(options[0].id);
  const current = options.find((a) => a.id === selected) ?? options[0];
  return (
    <>
      {options.length > 1 && (
        <label className={styles.choose}>
          选择实验
          <select value={current.id} onChange={(e) => setSelected(e.target.value)}>
            {options.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <Simulator kind={current.id} family={current.family} />
      <a className={styles.permalink} href={sitePath(current.path)}>
        打开此实验的独立页面
      </a>
    </>
  );
}
