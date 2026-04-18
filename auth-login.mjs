import {
  createSession,
  errorResponse,
  findUserByEmail,
  jsonResponse,
  normalizeEmail,
  publicUser,
  readJsonBody,
  setSessionCookie,
  verifyPassword,
} from "./_lib/auth.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return errorResponse(405, "Method not allowed.");
  }

  try {
    const body = await readJsonBody(req);
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");

    const user = await findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      return errorResponse(401, "Incorrect email or password.");
    }

    const sessionId = await createSession(user.id);
    return jsonResponse(
      200,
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
