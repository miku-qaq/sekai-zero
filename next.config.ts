import type { NextConfig } from "next";

const isGitHubPages = process.env.DEPLOY_TARGET === "github-pages";

/**
 * GitHub project sites live below `/repository-name`. Keeping normalization in
 * one place prevents accidental double slashes in generated asset URLs.
 */
function normalizeBasePath(value: string | undefined): string | undefined {
  const path = value?.trim().replace(/^\/+|\/+$/g, "");
  return path ? `/${path}` : undefined;
}

const pagesBasePath = normalizeBasePath(process.env.PAGES_BASE_PATH);

const nextConfig: NextConfig = isGitHubPages
  ? {
      output: "export",
      basePath: pagesBasePath,
      trailingSlash: true,
      images: { unoptimized: true },
    }
  : {};

export default nextConfig;
