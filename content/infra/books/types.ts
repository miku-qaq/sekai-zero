export interface ReadingLink {
  title: string;
  url: string;
}

export interface Section {
  title: string;
  paragraphs: string[];
  formula?: string;
  code?: { language: string; source: string };
  table?: { headings: string[]; rows: string[][] };
}

export interface Chapter {
  id: string;
  title: string;
  lead: string; // Motivate the new problem and bridge from the preceding chapter.
  concepts: string[];
  sections: Section[];
  summary: string;
  exercise: { question: string; answer: string };
  task: string; // An action the reader can carry out and a checkable observation.
  lessons: string[]; // Existing deep-dive lesson IDs; used for reciprocal navigation.
  sources: ReadingLink[]; // Primary sources; fixed commits for industrial source study.
  links?: ReadingLink[]; // Related simulator, paper, benchmark or other site path.
  prerequisites?: string[]; // Chapter keys "book/chapter", when beyond the preceding chapter.
}

export interface Book {
  id: string;
  title: string;
  domain: string;
  intro: string;
  outcome: string;
  project: "operators" | "training" | "experts";
  parts: { title: string; chapters: Chapter[] }[];
}

export interface Project {
  id: "operators" | "training" | "experts";
  title: string;
  goal: string;
  setup: string; // environment, location and prerequisites
  stages: {
    title: string;
    rationale: string;
    files: string[];
    steps: string[];
    command: string;
    expect: string;
    debug: string;
    extension: string;
  }[];
  files: string[]; // downloadable relative paths within public/infra-projects/<id>/
  verification: string; // What has actually been run, with boundaries.
  sources: ReadingLink[];
}
