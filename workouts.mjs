import crypto from "node:crypto";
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
    const lift = String(body.lift || "").trim();
    const workoutDate = String(body.workoutDate || "").trim();
    const sets = String(body.sets || "").trim();
    const reps = String(body.reps || "").trim();
    const weight = String(body.weight || "").trim();
    const notes = String(body.notes || "").trim();
    const accessories = Array.isArray(body.accessories)
      ? body.accessories.map((item) => String(item).trim()).filter(Boolean)
      : [];

    if (!trainingDayIds.has(dayId) || !lift || !workoutDate || !sets || !reps || !weight) {
      return errorResponse(400, "Please fill in the required workout details.");
    }

    result.user.workouts.history.push({
      id: crypto.randomUUID(),
      dayId,
      lift,
      workoutDate,
      sets,
      reps,
      weight,
      notes,
      accessories,
      createdAt: new Date().toISOString(),
    });
    result.user.workouts.completedDays[dayId] = true;

    await saveUser(result.user);
    return jsonResponse(201, { workouts: result.user.workouts });
  } catch (error) {
    return errorResponse(500, error.message || "Internal server error.");
  }
};
