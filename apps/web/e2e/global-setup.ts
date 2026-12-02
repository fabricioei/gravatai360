import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Carrega a fixture legislativa fictícia no banco de testes antes da suíte. */
export default function globalSetup() {
  const DB =
    process.env.TEST_DATABASE_URL ??
    "postgresql://gravatai:gravatai_dev@localhost:5432/gravatai360_test";
  execSync("pnpm --filter @g360/database e2e:fixture", {
    cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."),
    env: { ...process.env, DATABASE_URL: DB },
    stdio: "inherit",
  });
}
