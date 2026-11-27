/** Strings are single identifiers or operators. Arrays group adjacent terms. */
export type MathTerm =
  | string
  | number
  | MathTerm[]
  | { fraction: [MathTerm, MathTerm] }
  | { subscript: [MathTerm, MathTerm] }
  | { power: [MathTerm, MathTerm] }
  | { sumFrom: MathTerm; to?: MathTerm }
  | { text: string };

export interface EquationLine {
  terms: MathTerm[];
  spoken: string;
}

export interface Lesson {
  id: string;
  module: string; // Two digits, e.g. "04"
  title: string;
  english: string;
  summary: string;
  level: "基础" | "进阶" | "科研";
  minutes: number;
  prerequisites: string[]; // Lesson ids
  goals: string[];
  sections: {
    title: string;
    depth: "L1" | "L2" | "L3";
    paragraphs: string[];
    formula?: string;
    math?: EquationLine[];
    code?: { language: string; source: string };
    table?: { headings: string[]; rows: string[][] };
  }[];
  mentor: string;
  exercise: { question: string; answer: string };
  references: { title: string; url: string }[];
  lab?: {
    file: string;
    environment: string;
    command: string;
    check: string;
    benchmark: string;
    status: string;
  };
  simulator?: string;
  papers?: string[]; // Paper ids
  notes?: { title: string; anchor: string }[];
  updated: string;
  version: string;
  quality: { reviewed: boolean; sources: boolean; code: boolean; benchmark: boolean };
}
