import { extraMoeSimulations } from "./infra-simulation-extra-moe.ts";
import { networkSimulations } from "./infra-simulation-network.ts";
import { extraGpuSimulations } from "./infra-simulation-extra-gpu.ts";
import { distributedSimulations } from "./infra-simulation-distributed.ts";
import { gpuSimulations } from "./infra-simulation-gpu.ts";
import { kernelSimulations } from "./infra-simulation-kernels.ts";
import type { Simulation } from "./infra-simulation-model.ts";

import { trainingSimulations } from "./infra-simulation-training.ts";

import { systemsSimulations } from "./infra-simulation-systems.ts";
import { workshopSimulations } from "./infra-simulation-workshop.ts";
export const simulationGroups = {
  systems: systemsSimulations,
  gpu: gpuSimulations,
  kernels: kernelSimulations,
  distributed: distributedSimulations,
  training: trainingSimulations,
  extraGpu: extraGpuSimulations,
  extraMoe: extraMoeSimulations,
  network: networkSimulations,
  workshop: workshopSimulations,
};
export type SimulationFamily = keyof typeof simulationGroups;
export const simulations: Readonly<Record<string, Simulation>> = Object.assign(
  {},
  ...Object.values(simulationGroups),
);
