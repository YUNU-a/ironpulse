import {
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireUser,
  saveUser,
  trainingDayIds,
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

    const body = await readJsonBody(req);
    const dayId = String(body.dayId || "");
    if (!trainingDayIds.has(dayId)) {
      return errorResponse(400, "Invalid training day.");
    }

    result.user.workouts.completedDays[dayId] = !result.user.workouts.completedDays[dayId];
    await saveUser(result.user);

    return jsonResponse(200, { workouts: result.user.workouts });
  } catch (error) {
    return errorResponse(500, error.message || "Internal server error.");
  }
};
