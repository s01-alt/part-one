// Starts the app for end-to-end tests: reset + seed the test database, build, then `next start`.
// Set E2E_SKIP_BUILD=1 to reuse the last build (only safe if the code didn't change).
import { execSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { E2E_PORT, e2eEnv } from "./env.mjs";

const env = { ...process.env, ...e2eEnv };
const run = (cmd, extra = {}) => execSync(cmd, { stdio: "inherit", env: { ...env, ...extra } });

rmSync(".dev-mail", { recursive: true, force: true });
run("npx prisma migrate deploy");
run("npx tsx prisma/seed.ts", { SEED_RESET: "1" });
if (process.env.E2E_SKIP_BUILD !== "1") run("npx next build");

const child = spawn("npx", ["next", "start", "-p", String(E2E_PORT)], { stdio: "inherit", env, shell: true });
const stop = () => child.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code) => process.exit(code ?? 0));
