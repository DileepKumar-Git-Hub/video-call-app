const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    browserName: "chromium",
    headless: true,
    launchOptions: {
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    },
  },
  webServer: {
    command: "node server.js",
    url: "http://127.0.0.1:3100/healthz",
    reuseExistingServer: false,
    env: { PORT: "3100" },
    stdout: "pipe",
    timeout: 30_000,
  },
});
