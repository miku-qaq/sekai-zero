"use client";

import { useState, useSyncExternalStore } from "react";
import { inspectThread, threadCases, tileSide } from "@/lib/infra-gemm-thread";
import styles from "./walk.module.css";

const phases = ["装入共享内存", "累加这一块", "转向下一块或写回"];
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function ThreadLab() {
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [which, setWhich] = useState(0);
  const [row, setRow] = useState(1),
    [col, setCol] = useState(1),
    [panel, setPanel] = useState(0);
  const [phase, setPhase] = useState(0);
  const [guess, setGuess] = useState(""),
    [checked, setChecked] = useState(false);
  const example = threadCases[which];
  const f = inspectThread(example, row, col, panel);
  function resetView() {
    setPhase(0);
    setGuess("");
    setChecked(false);
  }
  const interval = "k=" + f.base + "…" + (f.base + tileSide - 1);
  const viewPanels = [
    { name: "A", label: "left", cells: f.left },
    { name: "B", label: "right", cells: f.right },
  ];
  return (
    <section id="thread-lab" className={styles.lab} aria-labelledby="thread-heading">
      <h2 id="thread-heading">跟着一个线程走完 GEMM</h2>
      <p>
        每个块用 2×2 个线程算一小块
        C。选中一个输出位置，再看同一个线程在一轮里搬了什么、用了谁搬来的数。代码里的数组下标都从
        0 开始。
      </p>
      <fieldset
        disabled={!ready}
        className={styles.controls}
        aria-labelledby="thread-heading"
      >
        <label className={styles.control}>
          矩阵形状
          <select
            value={which}
            onChange={(e) => {
              setWhich(Number(e.target.value));
              setRow(1);
              setCol(1);
              setPanel(0);
              resetView();
            }}
          >
            {threadCases.map((c, i) => (
              <option value={i} key={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.inputMatrices}>
          {[example.a, example.b].map((matrix, i) => (
            <table key={i}>
              <caption>
                {i ? "B" : "A"} · {matrix.length} 行 {matrix[0].length} 列
              </caption>
              <tbody>
                {matrix.map((r, y) => (
                  <tr key={y}>
                    {r.map((v, x) => (
                      <td key={x}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
        <h3>选一个线程负责的输出位置</h3>
        <p>
          输出矩阵有 {f.m} 行 {f.n}{" "}
          列。试试迁移题的越界位置，观察这些线程还能帮同一块的谁搬运数据。
        </p>
        <div className={styles.wrap}>
          <table className={styles.outputGrid}>
            <caption>输出矩阵 C</caption>
            <tbody>
              {Array.from({ length: Math.ceil(f.m / tileSide) * tileSide }, (_, y) => (
                <tr key={y}>
                  {Array.from(
                    { length: Math.ceil(f.n / tileSide) * tileSide },
                    (_, x) => {
                      const valid = y < f.m && x < f.n;
                      return (
                        <td key={x} data-edge={!valid || undefined}>
                          <button
                            type="button"
                            aria-label={
                              valid
                                ? "选择 C[" + y + "," + x + "]"
                                : "选择越界位置 [" + y + "," + x + "]"
                            }
                            aria-pressed={row === y && col === x}
                            onClick={() => {
                              setRow(y);
                              setCol(x);
                              resetView();
                            }}
                          >
                            {valid ? "C" : "越界"}[{y},{x}]
                          </button>
                        </td>
                      );
                    },
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          所选线程是{" "}
          <code>
            blockIdx=(x:{f.bx}, y:{f.by})
          </code>
          ，
          <code>
            threadIdx=(x:{f.tx}, y:{f.ty})
          </code>
          。全局行号 {f.by}×2+{f.ty}={row}，列号 {f.bx}×2+{f.tx}={col}。
        </p>
        <label className={styles.control}>
          沿 K 维选择面板
          <select
            value={panel}
            onChange={(e) => {
              setPanel(Number(e.target.value));
              resetView();
            }}
          >
            {Array.from({ length: Math.ceil(f.k / tileSide) }, (_, i) => (
              <option key={i} value={i}>
                第 {i + 1} 块 · k={i * tileSide}…{i * tileSide + 1}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.phases} aria-label="执行阶段">
          {phases.map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={phase === i}
              onClick={() => setPhase(i)}
            >
              {label}
            </button>
          ))}
        </div>
        {phase === 0 && (
          <p>
            每个线程各装 A、B
            的一个元素。表中的「我搬」标出所选线程写的共享槽。地址超过矩阵边界时向槽写
            0。一次块内屏障等齐所有线程后，下一步就能读邻居写的槽。
          </p>
        )}
        {phase === 1 && (
          <p>
            线程从 left 的第 {f.ty} 行与 right 的第 {f.tx}{" "}
            列逐项配对。表中「我用」是这个线程要读的共享槽，整个块共用同一对表。
          </p>
        )}
        {phase !== 2 && (
          <div className={styles.panels}>
            {viewPanels.map(({ name, label, cells }, index) => (
              <table key={name}>
                <caption>
                  {label}[y][x] · 来自 {name}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">y＼x</th>
                    <th scope="col">0</th>
                    <th scope="col">1</th>
                  </tr>
                </thead>
                <tbody>
                  {cells.map((r, y) => (
                    <tr key={y}>
                      <th scope="row">{y}</th>
                      {r.map((c, x) => {
                        const active =
                          phase === 0
                            ? y === f.ty && x === f.tx
                            : index === 0
                              ? y === f.ty
                              : x === f.tx;
                        return (
                          <td key={x} data-active={active || undefined}>
                            <b>{c.value}</b>
                            <small>
                              {c.offset === null
                                ? "越界补 0"
                                : name +
                                  "[" +
                                  c.row +
                                  "," +
                                  c.col +
                                  "] · 偏移 " +
                                  c.offset}
                            </small>
                            {active && <em>{phase === 0 ? "我搬" : "我用"}</em>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        )}
        {phase === 1 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setChecked(true);
            }}
            className={styles.predict}
          >
            <label>
              进入 {interval} 时 sum={f.before}。本块算完，sum 是多少？
              <input
                aria-label="预测累加值"
                type="number"
                step="1"
                required
                value={guess}
                onChange={(e) => {
                  setGuess(e.target.value);
                  setChecked(false);
                }}
              />
            </label>
            <button>核对算式</button>
            {checked && (
              <p role="status">
                {Number(guess) === f.after ? "算对了。" : "再对照上面这一行和这一列。"}{" "}
                {f.before} +{" "}
                {f.terms.map(([a, b]) => "(" + a + ")×(" + b + ")").join(" + ")} ={" "}
                {f.after}。
              </p>
            )}
          </form>
        )}
        {phase === 2 && (
          <div className={styles.handoff}>
            <p>
              这一块结束时，私有寄存器 sum={f.after}
              。第二次块内屏障确保别的线程也已读完共享槽。
              {f.last
                ? f.valid
                  ? "K 维已走完。所选线程将 " +
                    f.after +
                    " 写进 C[" +
                    row +
                    "," +
                    col +
                    "]，行主序偏移为 " +
                    row +
                    "×" +
                    f.n +
                    "+" +
                    col +
                    "=" +
                    (row * f.n + col) +
                    "。"
                  : "K 维已走完。所选坐标越过 C 边界，跳过写回；它仍然完成了装载和同步。"
                : "下一块将覆盖共享槽，用同一个寄存器接着累加，暂时不写 C。"}
            </p>
            {!f.last && (
              <button
                onClick={() => {
                  setPanel(panel + 1);
                  resetView();
                }}
                type="button"
              >
                带着 sum 进入下一块
              </button>
            )}
          </div>
        )}
      </fieldset>
      <p className={styles.note}>
        这里逐项计算行主序矩阵乘，只追踪一个块的地址和数值。生产内核的 16×16 分块、warp
        调度与实际访存耗时，可在配套工程中另外核对。
      </p>
    </section>
  );
}
