import type { Lesson } from "./types.ts";

export interface CourseReview {
  standardTitle: string;
  concepts: string[];
  check: string;
  boundary: string;
  source: string;
  extension?: Lesson["sections"];
}
