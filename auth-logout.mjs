import {
  clearSessionCookie,
  deleteSession,
  errorResponse,
  getSession,
  jsonResponse,
} from "./_lib/auth.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return errorResponse(405, "Method not allowed.");
  }

  try {
    const session = await getSession(req);
    if (session) {
      await deleteSession(session.id);
    }

    return jsonResponse(200, { success: true }, { "Set-Cookie": clearSessionCookie() });
  } catch (error) {
    return errorResponse(500, error.message || "Internal server error.");
  }
};
