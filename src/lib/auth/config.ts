/** Small shared auth helpers (safe to import from proxy, routes and actions). */

/** Demo accounts on /login (mock data). Off unless ALLOW_DEMO_LOGIN=1 (D-043). */
export function demoLoginEnabled(): boolean {
  return process.env.ALLOW_DEMO_LOGIN === "1";
}

/** Only allow same-site relative redirects (prevents open redirects). */
export function safeNext(next: unknown, fallback: string): string {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : fallback;
}

export const SESSION_COOKIE = "p1_session";
export const MOCK_SESSION_COOKIE = "p1_mock_session";
