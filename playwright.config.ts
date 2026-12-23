import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("E2E exige TEST_DATABASE_URL para um PostgreSQL local isolado.");
const url = new URL(databaseUrl);
if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/financeops_test") {
  throw new Error("E2E só pode usar banco local financeops_test.");
}
process.env.DATABASE_URL = databaseUrl;
// Impede carregar credenciais de envio reais do .env durante os testes.
const testEnv = {
  DATABASE_URL: databaseUrl,
  DIRECT_URL: databaseUrl,
  SESSION_SECRET: "e2e-local-only-session-secret-1234567890",
  MFA_ENCRYPTION_KEY: "1".repeat(64),
  RESEND_API_KEY: "e2e-fake-key-never-sent",
  EMAIL_FROM: "teste@example.test",
  APP_BASE_URL: "http://localhost:3107",
  TRUST_PROXY_HEADERS: "false",
  VERCEL: "",
};
Object.assign(process.env, testEnv);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  use: { baseURL: "http://localhost:3107", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" } },
  ],
  webServer: {
    command: "npm run start -- --port 3107",
    url: "http://localhost:3107/login",
    reuseExistingServer: false,
    env: { ...testEnv, NODE_OPTIONS: `--require "${path.resolve("e2e/email-transport.cjs").replaceAll("\\", "/")}"` },
    timeout: 60_000,
  },
});
