import { createElement, type ReactElement } from "react";
import type { EquationLine, MathTerm } from "@/content/infra/types";
import styles from "./reader.module.css";

const operators = new Set(["=", "≈", "≤", "≥", "+", "−", "×", "·", "∈", ",", "(", ")"]);

function renderTerm(term: MathTerm, key: number): ReactElement {
  if (typeof term === "number") return createElement("mn", { key }, term);
  if (typeof term === "string")
    return createElement(operators.has(term) ? "mo" : "mi", { key }, term);
  if (Array.isArray(term)) return createElement("mrow", { key }, term.map(renderTerm));
  if ("text" in term) return createElement("mtext", { key }, term.text);
  if ("fraction" in term)
    return createElement("mfrac", { key }, term.fraction.map(renderTerm));
  if ("subscript" in term)
    return createElement("msub", { key }, term.subscript.map(renderTerm));
  if ("power" in term)
    return createElement("msup", { key }, term.power.map(renderTerm));
  const limits = [
    createElement("mo", { key: "sum" }, "∑"),
    renderTerm(term.sumFrom, 0),
  ];
  if (term.to === undefined) return createElement("munder", { key }, limits);
  return createElement("munderover", { key }, [...limits, renderTerm(term.to, 1)]);
}

export function Equation({
  formula,
  math,
}: {
  formula: string;
  math?: EquationLine[];
}) {
  return (
    <figure className={styles.formula}>
      <figcaption>公式</figcaption>
      {math && (
        <div className={styles.mathLines}>
          {math.map(({ terms, spoken }) =>
            createElement(
              "math",
              {
                key: spoken,
                display: "block",
                xmlns: "http://www.w3.org/1998/Math/MathML",
                "aria-label": spoken,
              },
              renderTerm(terms, 0),
            ),
          )}
        </div>
      )}
      <p className={math ? styles.mathFallback : undefined}>{formula}</p>
    </figure>
  );
}
