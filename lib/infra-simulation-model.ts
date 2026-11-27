export type Parameters = Record<string, number>;

export interface Knob {
  key: string;
  label: string;
  values: number[];
  defaultValue: number;
  unit?: string;
}

export interface Cell {
  text: string | number;
  active?: boolean;
}

export interface Diagram {
  title: string;
  columns: (string | number)[];
  rows: { label: string; cells: (Cell | string | number)[] }[];
}

export interface Frame {
  title: string;
  explanation: string;
  formula: string;
  diagrams: Diagram[];
  plot?: { intensities: number[]; ceilings: number[]; active: number; peak: number };
  metrics: [string, string | number][];
}

export interface Simulation {
  title: string;
  prompt: string;
  assumptions: string;
  source: [string, string];
  knobs: Knob[];
  frames: (parameters: Parameters) => Frame[];
}

export const cudaSource: [string, string] = [
  "CUDA C++ Programming Guide · 12.8",
  "https://docs.nvidia.com/cuda/archive/12.8.1/cuda-c-programming-guide/index.html",
];

export function knob(
  key: string,
  label: string,
  values: number[],
  defaultValue: number,
  unit = "",
): Knob {
  return { key, label, values, defaultValue, unit };
}

export function seq(length: number) {
  return Array.from({ length }, (_, i) => i);
}

export function cell(text: string | number, active: boolean): Cell {
  return { text, active };
}

export function defaults(model: Simulation): Parameters {
  return Object.fromEntries(
    model.knobs.map((control) => [control.key, control.defaultValue]),
  );
}
