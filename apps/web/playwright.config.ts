import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const MAIL_OUTBOX = ".e2e-outbox";
const DB =
  process.env.TEST_DATABASE_URL ??
  "postgresql://gravatai:gravatai_dev@localhost:5432/gravatai360_test";

// iPhone/iPad emulados em Chromium (viewport, DPR, touch e user agent reais do dispositivo).
const asChromium = (d: (typeof devices)[string]) => ({
  ...d,
  browserName: "chromium" as const,
  defaultBrowserType: "chromium" as const,
});

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE,
    trace: "off",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    // As entradas animadas (opacidade em transição) confundem a medição de contraste do axe.
    // A suíte roda com "reduzir movimento"; um teste da inicial liga o movimento de propósito.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } },
    },
    { name: "android", use: { ...devices["Pixel 7"] } },
    { name: "iphone", use: asChromium(devices["iPhone 14"]) },
    {
      name: "celular-pequeno",
      use: {
        ...(devices["Galaxy S8"] ?? devices["Pixel 5"]),
        viewport: { width: 320, height: 640 },
      },
    },
    { name: "tablet", use: asChromium(devices["iPad (gen 7)"]) },
  ],
  webServer: [
    {
      // API de mensagens falsa para o Gravi (sem chamada real nem custo).
      command: "node e2e/mock-anthropic.mjs",
      url: "http://localhost:3199/",
      reuseExistingServer: !process.env.CI,
      timeout: 10_000,
    },
    {
      command: `pnpm next start -p ${PORT}`,
      url: `${BASE}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        DATABASE_URL: DB,
        BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-123456",
        BETTER_AUTH_URL: BASE,
        NEXT_PUBLIC_SITE_URL: BASE,
        // Os testes criam várias contas a partir do mesmo IP; o limite padrão (5) segue valendo em produção.
        AUTH_SIGNUP_MAX_PER_5MIN: "200",
        AUTH_SIGNIN_MAX_PER_MIN: "50",
        AUTH_TOTP_MAX_PER_MIN: "50",
        AUTH_RESET_MAX_PER_5MIN: "100",
        // E-mails viram arquivos .json nesta pasta (lidos pelo teste de troca de senha).
        MAIL_OUTBOX_DIR: MAIL_OUTBOX,
        AUTH_RATE_MAX_PER_MIN: "600",
        RESCUE_RATE_MAX_PER_HOUR: "500",
        OPENBOT_GRAVI_URL: "http://localhost:3199/gravi",
        OPENBOT_GRAVI_TOKEN: "e2e-token",
        // Entrada do OpenBot (notas e sugestões): token só de teste, 64 caracteres.
        OPENBOT_INBOX_TOKEN: "e2e-inbox-".padEnd(64, "x"),
        GRAVI_USER_DAILY_LIMIT: "4",
        // OpenAI falsa (mesmo servidor): rascunhos de resumo e busca por significado.
        // O Gravi continua no OpenBot falso.
        GRAVI_PROVIDER: "openbot",
        OPENAI_API_KEY: "e2e-openai",
        OPENAI_BASE_URL: "http://localhost:3199/v1",
      },
    },
  ],
});
