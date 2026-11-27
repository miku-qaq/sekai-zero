import { extraMoeLessons } from "../../lib/infra-simulation-extra-moe.ts";
import { networkLessons } from "../../lib/infra-simulation-network.ts";
import { extraGpuLessons } from "../../lib/infra-simulation-extra-gpu.ts";
import { catalog, lessonPath } from "./catalog.ts";
import { simulationGroups, type SimulationFamily } from "../../lib/infra-simulation.ts";

import { systemsLessons } from "../../lib/infra-simulation-systems.ts";
const secondary: Record<string, string> = {
  ...systemsLessons,
  ...extraGpuLessons,
  ...extraMoeLessons,
  ...networkLessons,
};
export const activities = (Object.keys(simulationGroups) as SimulationFamily[]).flatMap(
  (family) =>
    Object.entries(simulationGroups[family]).map(([id, model]) => {
      const lesson = catalog.find((c) => c.simulator === id || c.id === secondary[id]);
      if (!lesson) throw new Error("模拟器未关联课程 " + id);
      return {
        id,
        family,
        title: model.title,
        prompt: model.prompt,
        controls: model.knobs.map((k) => k.label),
        lesson: lesson.id,
        module: lesson.module,
        courseTitle: lesson.title,
        coursePath: lessonPath(lesson.id),
        path: "/infra/labs/" + id + "/",
      };
    }),
);
