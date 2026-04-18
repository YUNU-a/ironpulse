import {
  emptyWorkouts,
  errorResponse,
  jsonResponse,
  requireUser,
  saveUser,
} from "./_lib/auth.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return errorResponse(405, "Method not allowed.");
  }

  try {
    const result = await requireUser(req);
    if (result.error) {
      return result.error;
    }

    result.user.workouts = emptyWorkouts();
    await saveUser(result.user);

    return jsonResponse(200, { workouts: result.user.workouts });
  } catch (error) {
    return errorResponse(500, error.message || "Internal server error.");
  }
};
