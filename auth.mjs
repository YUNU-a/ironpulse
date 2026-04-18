import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

export const SESSION_COOKIE = "iron_pulse_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
export const trainingDayIds = new Set(["day1", "day2", "day3", "day4", "day5", "day6"]);

const usersStore = getStore("iron-pulse-users");
const emailIndexStore = getStore("iron-pulse-email-index");
const sessionsStore = getStore("iron-pulse-sessions");

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function emptyWorkouts() {
  return {
    completedDays: {},
    history: [],
  };
}

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPassword(password, salt, expectedHash) {
  const currentHash = crypto.scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expectedHash, "hex");

  if (currentHash.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(currentHash, expectedBuffer);
}

export async function findUserByEmail(email) {
  const userId = await emailIndexStore.get(email, { type: "text" });
  if (!userId) return null;
  return usersStore.get(userId, { type: "json" });
}

export async function saveUser(user) {
  await usersStore.set(user.id, JSON.stringify(user));
  await emailIndexStore.set(user.email, user.id);
}

export async function createSession(userId) {
  const sessionId = crypto.randomBytes(32).toString("hex");
  const session = {
    userId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };

  await sessionsStore.set(sessionId, JSON.stringify(session));
  return sessionId;
}

export async function deleteSession(sessionId) {
  if (!sessionId) return;
  await sessionsStore.delete(sessionId);
}

export function setSessionCookie(sessionId) {
  return `${SESSION_COOKIE}=${sessionId}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; Secure`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0; Secure`;
}

export function jsonResponse(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export function errorResponse(status, message, extraHeaders = {}) {
  return jsonResponse(status, { error: message }, extraHeaders);
}

export async function readJsonBody(req) {
  try {
    return await req.json();
  } catch {
    throw new Error("Invalid JSON body.");
  }
}

export async function getSession(req) {
  const cookies = parseCookies(req.headers.get("cookie") || "");
  const sessionId = cookies[SESSION_COOKIE];
  if (!sessionId) return null;

  const session = await sessionsStore.get(sessionId, { type: "json" });
  if (!session) return null;

  if (session.expiresAt < Date.now()) {
    await sessionsStore.delete(sessionId);
    return null;
  }

  session.expiresAt = Date.now() + SESSION_TTL_MS;
  await sessionsStore.set(sessionId, JSON.stringify(session));
  return { ...session, id: sessionId };
}

export async function requireUser(req) {
  const session = await getSession(req);
  if (!session) {
    return { error: errorResponse(401, "Please sign in first.") };
  }

  const user = await usersStore.get(session.userId, { type: "json" });
  if (!user) {
    await deleteSession(session.id);
    return {
      error: errorResponse(401, "Session expired.", {
        "Set-Cookie": clearSessionCookie(),
      }),
    };
  }

  return { session, user };
}

function parseCookies(rawCookie) {
  return rawCookie
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((accumulator, part) => {
      const index = part.indexOf("=");
      const key = index >= 0 ? part.slice(0, index) : part;
      const value = index >= 0 ? part.slice(index + 1) : "";
      accumulator[key] = decodeURIComponent(value);
      return accumulator;
    }, {});
}
