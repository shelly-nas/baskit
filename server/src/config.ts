import crypto from "crypto";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const isProduction = process.env.NODE_ENV === "production";

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (isProduction) {
    throw new Error("JWT_SECRET must be set (at least 32 characters) in production");
  }
  // Development: tokens stop working on restart, which is fine locally.
  console.warn("JWT_SECRET not set; using a random secret for this process");
  return crypto.randomBytes(48).toString("hex");
}

/** A positive whole number from an env variable; a wrong value stops the server instead of being ignored. */
export function positiveInt(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value === "") return fallback;
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(`${name} must be a positive whole number (got "${value}")`);
  }
  return Number(value);
}

/** A whole number from 0 to max from an env variable; a wrong value stops the server. */
export function wholeNumber(name: string, value: string | undefined, fallback: number, max: number): number {
  if (value === undefined || value === "") return fallback;
  if (!/^\d+$/.test(value) || Number(value) > max) {
    throw new Error(`${name} must be a whole number from 0 to ${max} (got "${value}")`);
  }
  return Number(value);
}

/**
 * The release that runs, for /api/health and the version in the app. Deploys pass the
 * release (1.2.3) as APP_VERSION, or before the first release the commit (shortened to
 * 7 characters); locally it is the package.json version.
 */
export function appVersion(value: string | undefined, fallback: string): string {
  const version = value?.trim();
  if (!version) return fallback;
  return /^[0-9a-f]{40}$/i.test(version) ? version.slice(0, 7) : version;
}

function packageVersion(): string {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version;
  } catch {
    return "unknown";
  }
}

export const config = {
  port: parseInt(process.env.SERVER_PORT || "3000", 10),
  isProduction,
  jwtSecret: jwtSecret(),
  /** How long a sign-in lasts. Long on purpose: users stay signed in on a device. */
  tokenTtl: process.env.TOKEN_TTL || "365d",
  /** Sign-in and register attempts per client IP per 15 minutes. Raise it for an E2E run. */
  authRateLimit: positiveInt("AUTH_RATE_LIMIT", process.env.AUTH_RATE_LIMIT, 20),
  /** Accounts with these emails get the admin role when they register or sign in. */
  adminEmails: (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 0),
  version: appVersion(process.env.APP_VERSION, packageVersion()),
  /**
   * Web Push (VAPID). Without both keys the server sends no notifications and
   * the app says notifications are not set up; generate them once with
   * `npx web-push generate-vapid-keys`.
   */
  push: {
    publicKey: process.env.VAPID_PUBLIC_KEY?.trim() || null,
    privateKey: process.env.VAPID_PRIVATE_KEY?.trim() || null,
    subject: process.env.VAPID_SUBJECT?.trim() || "https://baskit.shelly-nas.nl",
  },
  /** The supermarket-scraper public API, for the daily notifications. */
  scraperApiUrl: (process.env.SCRAPER_API_URL || "http://supermarket-scraper-api:3001/api/public/v1").replace(/\/$/, ""),
  /** Notifications go out from this hour (server time zone, TZ), at most one per user per day. */
  notifyHour: wholeNumber("NOTIFY_HOUR", process.env.NOTIFY_HOUR, 8, 23),
};
