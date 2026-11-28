import { systemsAudit } from "./audit-systems.ts";
import { sourceAudit } from "./audit-source.ts";
import { learningAudit } from "./audit-learning.ts";
import type { CourseReview } from "./review-types.ts";

export const technicalReviewDate = "2026-11-28";

export const reviews: Record<string, CourseReview> = {
  ...systemsAudit,
  ...sourceAudit,
  ...learningAudit,
};
