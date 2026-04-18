import {
  clearSessionCookie,
  deleteSession,
  errorResponse,
  getSession,
  jsonResponse,
  publicUser,
  requireUser,
} from "./_lib/auth.mjs";

export default async (req) => {
  if (req.method !== "GET") {
    return errorResponse(405, "Method not allowed.");
  }

  try {
    const result = await requireUser(req);
    if (result.error) {
      return result.error;
    }

    return jsonResponse(200, {
      user: publicUser(result.user),
      workouts: result.user.workouts,
    });
  } catch (error) {
    const session = await getSession(req);
    if (session) {
      await deleteSession(session.id);
      return errorResponse(500, error.message || "Internal server error.", {
        "Set-Cookie": clearSessionCookie(),
      });
    }

    return errorResponse(500, error.message || "Internal server error.");
  }
};
