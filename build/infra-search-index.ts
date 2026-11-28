import { createHash } from "node:crypto";
import type { Plugin } from "vite";
import { manuscriptSearch } from "../content/infra/books/library.ts";
import { results } from "../content/infra/catalog.ts";
import { activities } from "../content/infra/interactives.ts";

export function infraSearchIndex(): Plugin {
  const data = JSON.stringify([
    ...results,
    ...manuscriptSearch,
    ...activities.map((activity) => ({
      kind: "模拟器",
      title: activity.title,
      context: [activity.id, activity.prompt, ...activity.controls].join(" · "),
      path: activity.path,
    })),
  ]);
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 16);
  const fileName = `infra-search-${hash}.json`;

  return {
    name: "infra-search-index",
    config() {
      return {
        define: { __INFRA_SEARCH_INDEX_PATH__: JSON.stringify("/" + fileName) },
      };
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (
          (request.method !== "GET" && request.method !== "HEAD") ||
          request.url?.split("?")[0] !== "/" + fileName
        )
          return next();
        response.setHeader("Content-Type", "application/json; charset=utf-8");
        response.end(request.method === "HEAD" ? undefined : data);
      });
    },
    generateBundle() {
      if (this.environment.name === "client") {
        this.emitFile({ type: "asset", fileName, source: data });
      }
    },
  };
}
