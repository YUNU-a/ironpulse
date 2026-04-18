import crypto from "node:crypto";
import {
  createSession,
  emptyWorkouts,
  errorResponse,
  findUserByEmail,
  hashPassword,
  jsonResponse,
  normalizeEmail,
  publicUser,
  readJsonBody,
  saveUser,
  setSessionCookie,
} from "./_lib/auth.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return errorResponse(405, "Method not allowed.");
  }

  try {
    const body = await readJsonBody(req);
    const name = String(body.name || "").trim();
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");

    if (!name || !email || password.length < 6) {
      return errorResponse(400, "Name, email, and a password of at least 6 characters are required.");
    }

    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return errorResponse(409, "That email is already in use.");
    }

    const passwordData = hashPassword(password);
    const user = {
      id: crypto.randomUUID(),
      name,
      email,
      passwordHash: passwordData.hash,
      passwordSalt: passwordData.salt,
      createdAt: new Date().toISOString(),
      workouts: emptyWorkouts(),
    };

    await saveUser(user);

    const sessionId = await createSession(user.id);
    return jsonResponse(
      201,
      {
        user: publicUser(user),
        workouts: user.workouts,
      },
      {
        "Set-Cookie": setSessionCookie(sessionId),
      }
    );
  } catch (error) {
    return errorResponse(500, error.message || "Internal server error.");
  }
};
