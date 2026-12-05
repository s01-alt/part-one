/**
 * Google OpenID Connect, written against Google's endpoints with Node crypto
 * only (no auth library — D-053). Flow: docs/backend/auth-and-rbac.md.
 */
import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify, type JsonWebKey } from "node:crypto";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export const OAUTH_COOKIE = "p1_oauth";
export const OAUTH_COOKIE_MAX_AGE = 60 * 10;

function config() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const appUrl = process.env.APP_URL;
  if (!clientId || !clientSecret || !appUrl) {
    throw new Error("GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and APP_URL must be set (see .env.example)");
  }
  return { clientId, clientSecret, redirectUri: new URL("/api/auth/google/callback", appUrl).toString() };
}

export function isGoogleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.APP_URL);
}

const b64url = (buf: Buffer) => buf.toString("base64url");

// --- Short-lived signed cookie holding state, PKCE verifier and the return path ---

interface OAuthState {
  state: string;
  verifier: string;
  next: string;
}

function sign(payload: string): string {
  return b64url(createHmac("sha256", config().clientSecret).update(payload).digest());
}

export function sealOAuthState(s: OAuthState): string {
  const payload = b64url(Buffer.from(JSON.stringify(s)));
  return `${payload}.${sign(payload)}`;
}

export function openOAuthState(cookie: string | undefined): OAuthState | null {
  if (!cookie) return null;
  const [payload, mac] = cookie.split(".");
  if (!payload || !mac) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString()) as OAuthState;
  } catch {
    return null;
  }
}

/** Builds the Google consent URL and the state to remember in the cookie. */
export function createAuthorization(next: string): { url: string; state: OAuthState } {
  const { clientId, redirectUri } = config();
  const state = b64url(randomBytes(32));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), state: { state, verifier, next } };
}

// --- Code exchange and ID token verification ---

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

let jwksCache: { keys: (JsonWebKey & { kid: string })[]; expires: number } | null = null;

async function googleKey(kid: string) {
  if (!jwksCache || jwksCache.expires < Date.now() || !jwksCache.keys.some((k) => k.kid === kid)) {
    const res = await fetch(JWKS_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`Google JWKS fetch failed: ${res.status}`);
    const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600);
    jwksCache = { keys: (await res.json()).keys, expires: Date.now() + maxAge * 1000 };
  }
  const jwk = jwksCache.keys.find((k) => k.kid === kid);
  if (!jwk) throw new Error("Unknown Google signing key");
  return createPublicKey({ key: jwk, format: "jwk" });
}

/** Checks signature (RS256), iss, aud, exp and email_verified. Throws if anything is off. */
async function verifyIdToken(idToken: string, clientId: string): Promise<GoogleProfile> {
  const [h, p, s] = idToken.split(".");
  if (!h || !p || !s) throw new Error("Malformed ID token");
  const header = JSON.parse(Buffer.from(h, "base64url").toString());
  if (header.alg !== "RS256") throw new Error("Unexpected ID token algorithm");
  const ok = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), await googleKey(header.kid), Buffer.from(s, "base64url"));
  if (!ok) throw new Error("Bad ID token signature");

  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  const now = Math.floor(Date.now() / 1000);
  if (!ISSUERS.includes(claims.iss)) throw new Error("Bad ID token issuer");
  if (claims.aud !== clientId) throw new Error("Bad ID token audience");
  if (typeof claims.exp !== "number" || claims.exp < now - 60) throw new Error("ID token expired");
  if (claims.email_verified !== true || typeof claims.email !== "string") throw new Error("Google email not verified");

  return {
    sub: String(claims.sub),
    email: claims.email.toLowerCase(),
    name: typeof claims.name === "string" && claims.name ? claims.name : claims.email.split("@")[0],
    picture: typeof claims.picture === "string" ? claims.picture : null,
  };
}

export async function exchangeCode(code: string, verifier: string): Promise<GoogleProfile> {
  const { clientId, clientSecret, redirectUri } = config();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`);
  const body = (await res.json()) as { id_token?: string };
  if (!body.id_token) throw new Error("No ID token from Google");
  return verifyIdToken(body.id_token, clientId);
}
