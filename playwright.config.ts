import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const PORT = process.env.PORT ?? "3100";
const BASE_URL = process.env.BASE_URL;
export default defineConfig({
  testDir: "e2e",
  // Outside OneDrive: synced folders lock test-results mid-run.
  outputDir: path.join(os.tmpdir(), "azizbek-portfolio-playwright"),
  webServer: BASE_URL
    ? undefined
    : {
        command: `npm run build && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 180000,
      },
  use: { baseURL: BASE_URL ?? `http://localhost:${PORT}` },
  projects: [
    // The page as a browser without WebGL sees it: no 3D walk, straight to the hero.
    { name: "page", testIgnore: "journey.spec.ts", use: { launchOptions: { args: ["--disable-3d-apis"] } } },
    // The walk itself, on software WebGL so it also runs on machines without a GPU.
    {
      name: "walk",
      testMatch: "journey.spec.ts",
      use: { launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } },
    },
  ],
});
