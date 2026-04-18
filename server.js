const http = require("http");
const fsp = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const SESSION_COOKIE = "iron_pulse_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

const ROOT_DIR = __dirname;
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, "data");
const DB_PATH = path.join(DATA_DIR, "store.json");

const sessions = new Map();

const trainingDayIds = new Set(["day1", "day2", "day3", "day4", "day5", "day6"]);
const staticFiles = {
  "/": "index.html",
  "/index.html": "index.html",
  "/styles.css": "styles.css",
  "/script.js": "script.js",
};

bootstrap().then(startServer).catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});

async function bootstrap() {
  await fsp.mkdir(DATA_DIR, { recursive: true });

  try {
    await fsp.access(DB_PATH);
  } catch {
    await writeDb({ users: [] });
  }
}

function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      await routeRequest(req, res);
    } catch (error) {
      console.error(error);
      sendJson(res, 500, { error: "Internal server error." });
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`Iron Pulse server running at http://${HOST}:${PORT}`);
  });
}

async function routeRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);

  if (req.method === "GET" && staticFiles[url.pathname]) {
    return serveStatic(res, staticFiles[url.pathname]);
  }

  if (req.method === "GET" && url.pathname === "/api/auth/me") {
    return handleAuthMe(req, res);
  }

  if (req.method === "POST" && url.pathname === "/api/auth/signup") {
    return handleSignup(req, res);
  }

  if (req.method === "POST" && url.pathname === "/api/auth/login") {
    return handleLogin(req, res);
  }

  if (req.method === "POST" && url.pathname === "/api/auth/logout") {
    return handleLogout(req, res);
  }

  if (req.method === "POST" && url.pathname === "/api/workouts") {
    return withUser(req, res, handleCreateWorkout);
  }

  if (req.method === "POST" && url.pathname === "/api/workouts/toggle-day") {
    return withUser(req, res, handleToggleDay);
  }

  if (req.method === "POST" && url.pathname === "/api/workouts/reset") {
    return withUser(req, res, handleResetWorkouts);
  }

  sendJson(res, 404, { error: "Not found." });
}

async function serveStatic(res, fileName) {
  const filePath = path.join(ROOT_DIR, fileName);
  const ext = path.extname(filePath);
  const contentTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
  };

  const content = await fsp.readFile(filePath);
  res.writeHead(200, {
    "Content-Type": contentTypes[ext] || "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  res.end(content);
}

async function handleAuthMe(req, res) {
  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: "Not signed in." });
  }

  const db = await readDb();
  const user = db.users.find((entry) => entry.id === session.userId);
  if (!user) {
    sessions.delete(session.id);
    clearSessionCookie(res);
    return sendJson(res, 401, { error: "Session expired." });
  }

  sendJson(res, 200, {
    user: publicUser(user),
    workouts: user.workouts,
  });
}

async function handleSignup(req, res) {
  const body = await readJsonBody(req);
  const name = String(body.name || "").trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");

  if (!name || !email || password.length < 6) {
    return sendJson(res, 400, { error: "Name, email, and a password of at least 6 characters are required." });
  }

  const db = await readDb();
  if (db.users.some((user) => user.email === email)) {
    return sendJson(res, 409, { error: "That email is already in use." });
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

  db.users.push(user);
  await writeDb(db);

  const sessionId = createSession(user.id);
  setSessionCookie(res, sessionId);

  sendJson(res, 201, {
    user: publicUser(user),
    workouts: user.workouts,
  });
}

async function handleLogin(req, res) {
  const body = await readJsonBody(req);
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");

  const db = await readDb();
  const user = db.users.find((entry) => entry.email === email);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    return sendJson(res, 401, { error: "Incorrect email or password." });
  }

  const sessionId = createSession(user.id);
  setSessionCookie(res, sessionId);

  sendJson(res, 200, {
    user: publicUser(user),
    workouts: user.workouts,
  });
}

async function handleLogout(req, res) {
  const session = getSession(req);
  if (session) {
    sessions.delete(session.id);
  }
  clearSessionCookie(res);
  sendJson(res, 200, { success: true });
}

async function handleCreateWorkout(req, res, user, db) {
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
    return sendJson(res, 400, { error: "Please fill in the required workout details." });
  }

  const entry = {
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
  };

  user.workouts.history.push(entry);
  user.workouts.completedDays[dayId] = true;
  await writeDb(db);

  sendJson(res, 201, {
    workouts: user.workouts,
  });
}

async function handleToggleDay(req, res, user, db) {
  const body = await readJsonBody(req);
  const dayId = String(body.dayId || "");

  if (!trainingDayIds.has(dayId)) {
    return sendJson(res, 400, { error: "Invalid training day." });
  }

  user.workouts.completedDays[dayId] = !user.workouts.completedDays[dayId];
  await writeDb(db);

  sendJson(res, 200, {
    workouts: user.workouts,
  });
}

async function handleResetWorkouts(_req, res, user, db) {
  user.workouts = emptyWorkouts();
  await writeDb(db);

  sendJson(res, 200, {
    workouts: user.workouts,
  });
}

async function withUser(req, res, handler) {
  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: "Please sign in first." });
  }

  const db = await readDb();
  const user = db.users.find((entry) => entry.id === session.userId);
  if (!user) {
    sessions.delete(session.id);
    clearSessionCookie(res);
    return sendJson(res, 401, { error: "Session expired." });
  }

  return handler(req, res, user, db);
}

function getSession(req) {
  const cookies = parseCookies(req.headers.cookie || "");
  const sessionId = cookies[SESSION_COOKIE];
  if (!sessionId) return null;

  const session = sessions.get(sessionId);
  if (!session) return null;

  if (session.expiresAt < Date.now()) {
    sessions.delete(sessionId);
    return null;
  }

  session.expiresAt = Date.now() + SESSION_TTL_MS;
  return { ...session, id: sessionId };
}

function createSession(userId) {
  const sessionId = crypto.randomBytes(32).toString("hex");
  sessions.set(sessionId, {
    userId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return sessionId;
}

function setSessionCookie(res, sessionId) {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${sessionId}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`);
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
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

async function readJsonBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  if (!chunks.length) return {};

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("Invalid JSON body.");
  }
}

async function readDb() {
  const raw = await fsp.readFile(DB_PATH, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed.users)) {
    return { users: [] };
  }
  return parsed;
}

async function writeDb(data) {
  await fsp.writeFile(DB_PATH, JSON.stringify(data, null, 2));
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

function emptyWorkouts() {
  return {
    completedDays: {},
    history: [],
  };
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const currentHash = crypto.scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expectedHash, "hex");

  if (currentHash.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(currentHash, expectedBuffer);
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}
