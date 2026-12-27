import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
    testDir: ".",
    testMatch: "workshop.spec.mjs",
    timeout: 30_000,
    expect: { timeout: 5_000 },
    workers: 1,
    reporter: "list",
    outputDir: "test-results",
    use: { baseURL: "http://127.0.0.1:8765", browserName: "chromium", headless: true, trace: "retain-on-failure" },
    webServer: {
        command: "python3 -m http.server 8765 --bind 127.0.0.1",
        cwd: repositoryRoot,
        url: "http://127.0.0.1:8765/genesis/",
        timeout: 15_000,
        reuseExistingServer: false
    }
});
