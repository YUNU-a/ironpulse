const trainingDays = [
  {
    id: "day1",
    name: "Day 1",
    focus: "Chest + Triceps",
    exercises: ["Bench Press", "Incline Dumbbell Press", "Cable Fly", "Triceps Pushdown"],
  },
  {
    id: "day2",
    name: "Day 2",
    focus: "Shoulders",
    exercises: ["Overhead Press", "Dumbbell Shoulder Press", "Lateral Raise", "Rear Delt Fly"],
  },
  {
    id: "day3",
    name: "Day 3",
    focus: "Back + Biceps",
    exercises: ["Deadlift", "Barbell Row", "Lat Pulldown", "EZ Bar Curl"],
  },
  {
    id: "day4",
    name: "Day 4",
    focus: "Leg Day",
    exercises: ["Back Squat", "Romanian Deadlift", "Leg Press", "Walking Lunges"],
  },
  {
    id: "day5",
    name: "Day 5",
    focus: "Upper Body",
    exercises: ["Incline Bench", "Seated Row", "Shoulder Press", "Hammer Curl"],
  },
  {
    id: "day6",
    name: "Day 6",
    focus: "Lower Body",
    exercises: ["Front Squat", "Hip Thrust", "Bulgarian Split Squat", "Hamstring Curl"],
  },
];

const state = {
  user: null,
  completedDays: {},
  history: [],
};

const authSection = document.getElementById("authSection");
const appSection = document.getElementById("appSection");
const authMessage = document.getElementById("authMessage");
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const showLoginButton = document.getElementById("showLoginButton");
const showSignupButton = document.getElementById("showSignupButton");
const logoutButton = document.getElementById("logoutButton");
const userGreeting = document.getElementById("userGreeting");
const userEmailPill = document.getElementById("userEmailPill");

const daysGrid = document.getElementById("daysGrid");
const historyList = document.getElementById("historyList");
const daySelect = document.getElementById("daySelect");
const liftSelect = document.getElementById("liftSelect");
const customLiftInput = document.getElementById("customLiftInput");
const customLiftLabel = document.getElementById("customLiftLabel");
const accessoryList = document.getElementById("accessoryList");
const logForm = document.getElementById("logForm");
const resetWeekButton = document.getElementById("resetWeekButton");
const exportExcelButton = document.getElementById("exportExcelButton");
const dateInput = document.getElementById("dateInput");

const completedCount = document.getElementById("completedCount");
const completionRate = document.getElementById("completionRate");
const ringValue = document.getElementById("ringValue");
const weeklyGoal = document.getElementById("weeklyGoal");
const motivationText = document.getElementById("motivationText");

initialize();

async function initialize() {
  dateInput.value = getTodayInputValue();
  renderDayOptions();
  renderLiftOptions();
  renderAccessoryOptions();
  renderDays();
  renderHistory();
  updateStats();
  bindEvents();
  await loadSession();
}

function bindEvents() {
  loginForm.addEventListener("submit", handleLogin);
  signupForm.addEventListener("submit", handleSignup);
  showLoginButton.addEventListener("click", () => switchAuthMode("login"));
  showSignupButton.addEventListener("click", () => switchAuthMode("signup"));
  logoutButton.addEventListener("click", handleLogout);

  logForm.addEventListener("submit", handleSubmit);
  resetWeekButton.addEventListener("click", resetWeek);
  exportExcelButton.addEventListener("click", exportToExcel);
  daySelect.addEventListener("change", handleDayChange);
  liftSelect.addEventListener("change", handleLiftChange);
}

async function loadSession() {
  try {
    const response = await api("/api/auth/me");
    applyAuthState(response.user);
    applyWorkoutState(response.workouts);
  } catch {
    applyAuthState(null);
  }
}

function switchAuthMode(mode) {
  const isLogin = mode === "login";
  loginForm.classList.toggle("hidden-panel", !isLogin);
  signupForm.classList.toggle("hidden-panel", isLogin);
  showLoginButton.classList.toggle("active-tab", isLogin);
  showSignupButton.classList.toggle("active-tab", !isLogin);
  authMessage.textContent = "";
}

function applyAuthState(user) {
  state.user = user || null;
  authSection.classList.toggle("hidden-panel", Boolean(user));
  appSection.classList.toggle("hidden-panel", !user);

  if (user) {
    userGreeting.textContent = `${user.name}'s Tracker`;
    userEmailPill.textContent = user.email;
  } else {
    userGreeting.textContent = "Welcome";
    userEmailPill.textContent = "";
    loginForm.reset();
    signupForm.reset();
    switchAuthMode("login");
  }
}

function applyWorkoutState(workouts) {
  state.completedDays = workouts?.completedDays || {};
  state.history = Array.isArray(workouts?.history) ? workouts.history : [];
  renderDays();
  renderHistory();
  updateStats();
}

function renderDayOptions() {
  daySelect.innerHTML = trainingDays
    .map((day) => `<option value="${day.id}">${day.name} - ${day.focus}</option>`)
    .join("");
}

function renderLiftOptions() {
  const selectedDay = trainingDays.find((day) => day.id === daySelect.value) || trainingDays[0];
  const options = selectedDay.exercises
    .map((exercise) => `<option value="${exercise}">${exercise}</option>`)
    .join("");

  liftSelect.innerHTML = `${options}<option value="custom">Custom Exercise</option>`;
  handleLiftChange();
}

function renderAccessoryOptions() {
  const selectedDay = trainingDays.find((day) => day.id === daySelect.value) || trainingDays[0];
  const selectedMainLift = liftSelect.value;
  const accessories = selectedDay.exercises.filter((exercise) => exercise !== selectedMainLift);

  accessoryList.innerHTML = accessories.length
    ? accessories
        .map(
          (exercise, index) => `
            <label class="accessory-chip">
              <input type="checkbox" value="${exercise}" id="accessory-${index}">
              <span>${exercise}</span>
            </label>
          `
        )
        .join("")
    : `<div class="empty-state">No extra exercises for this day yet.</div>`;
}

function renderDays() {
  daysGrid.innerHTML = trainingDays
    .map((day) => {
      const isDone = Boolean(state.completedDays[day.id]);
      return `
        <article class="day-card ${isDone ? "done" : ""}">
          <div class="day-topline">
            <div>
              <div class="day-name">${day.name}</div>
              <div class="history-meta">${day.focus}</div>
            </div>
            <span class="badge">${isDone ? "Completed" : "Ready"}</span>
          </div>
          <p class="exercise-list">${day.exercises.join(" | ")}</p>
          <div class="day-actions">
            <button class="ghost-button" type="button" data-action="toggle-day" data-day-id="${day.id}">
              ${isDone ? "Mark Pending" : "Mark Done"}
            </button>
            <button class="secondary-button" type="button" data-action="select-day" data-day-id="${day.id}">
              Log Workout
            </button>
          </div>
        </article>
      `;
    })
    .join("");

  daysGrid.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", handleDayAction);
  });
}

function renderHistory() {
  if (!state.history.length) {
    historyList.innerHTML = `<div class="empty-state">No sessions logged yet. Add your first workout and your latest lifts will appear here.</div>`;
    return;
  }

  historyList.innerHTML = state.history
    .slice()
    .sort((a, b) => new Date(b.workoutDate) - new Date(a.workoutDate))
    .map((entry) => {
      const trainingDay = trainingDays.find((day) => day.id === entry.dayId);
      return `
        <article class="history-item">
          <div class="history-title">
            <strong>${escapeHtml(entry.lift)}</strong>
            <span class="badge">${trainingDay?.name || "Training Day"}</span>
          </div>
          <div class="history-meta">${escapeHtml(entry.sets)} sets x ${escapeHtml(entry.reps)} reps x ${escapeHtml(entry.weight)} kg</div>
          <div class="history-meta">${formatDisplayDate(entry.workoutDate)}</div>
          ${entry.accessories?.length ? `<div class="history-meta">Extras: ${entry.accessories.map(escapeHtml).join(", ")}</div>` : ""}
          ${entry.notes ? `<div>${escapeHtml(entry.notes)}</div>` : ""}
        </article>
      `;
    })
    .join("");
}

function updateStats() {
  const doneCount = Object.values(state.completedDays).filter(Boolean).length;
  const percent = Math.round((doneCount / trainingDays.length) * 100);

  weeklyGoal.textContent = `${trainingDays.length} sessions`;
  completedCount.textContent = `${doneCount} / ${trainingDays.length}`;
  completionRate.textContent = `${percent}%`;
  ringValue.textContent = `${percent}%`;

  const degrees = Math.max(0, Math.min(360, (percent / 100) * 360));
  document.querySelector(".progress-ring").style.background =
    `conic-gradient(#ffd666 ${degrees}deg, rgba(255,255,255,0.08) ${degrees}deg)`;

  if (doneCount === 0) {
    motivationText.textContent = "Start strong. Log your first session today.";
  } else if (doneCount < trainingDays.length) {
    motivationText.textContent = `${trainingDays.length - doneCount} sessions left this week. Keep building momentum.`;
  } else {
    motivationText.textContent = "Full week complete. Recover well and come back stronger.";
  }
}

function handleDayAction(event) {
  const { action, dayId } = event.currentTarget.dataset;

  if (action === "toggle-day") {
    toggleDay(dayId);
    return;
  }

  if (action === "select-day") {
    daySelect.value = dayId;
    handleDayChange();
    liftSelect.focus();
  }
}

async function toggleDay(dayId) {
  try {
    const response = await api("/api/workouts/toggle-day", {
      method: "POST",
      body: JSON.stringify({ dayId }),
    });
    applyWorkoutState(response.workouts);
  } catch (error) {
    window.alert(error.message);
  }
}

async function handleSubmit(event) {
  event.preventDefault();

  const selectedAccessories = Array.from(
    accessoryList.querySelectorAll('input[type="checkbox"]:checked')
  ).map((input) => input.value);
  const selectedLift = liftSelect.value === "custom" ? customLiftInput.value.trim() : liftSelect.value;

  if (!selectedLift) {
    customLiftInput.focus();
    return;
  }

  const payload = {
    dayId: daySelect.value,
    lift: selectedLift,
    accessories: selectedAccessories,
    workoutDate: dateInput.value,
    sets: document.getElementById("setsInput").value,
    reps: document.getElementById("repsInput").value,
    weight: document.getElementById("weightInput").value,
    notes: document.getElementById("notesInput").value.trim(),
  };

  try {
    const response = await api("/api/workouts", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    applyWorkoutState(response.workouts);
    logForm.reset();
    dateInput.value = getTodayInputValue();
    renderLiftOptions();
    renderAccessoryOptions();
    document.getElementById("setsInput").value = 4;
    document.getElementById("repsInput").value = 8;
  } catch (error) {
    window.alert(error.message);
  }
}

async function resetWeek() {
  const confirmed = window.confirm("Reset this week's completed days and workout history for your account?");
  if (!confirmed) return;

  try {
    const response = await api("/api/workouts/reset", {
      method: "POST",
    });
    applyWorkoutState(response.workouts);
  } catch (error) {
    window.alert(error.message);
  }
}

function exportToExcel() {
  const rows = state.history.map((entry) => {
    const trainingDay = trainingDays.find((day) => day.id === entry.dayId);
    return {
      Date: formatDisplayDate(entry.workoutDate),
      Day: trainingDay?.name || "",
      Focus: trainingDay?.focus || "",
      Lift: entry.lift,
      ExtraExercises: entry.accessories?.join(" | ") || "",
      Sets: entry.sets,
      Reps: entry.reps,
      WeightKg: entry.weight,
      Notes: entry.notes || "",
    };
  });

  if (!rows.length) {
    window.alert("No workout history yet. Save at least one session before exporting.");
    return;
  }

  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((header) => `"${String(row[header]).replace(/"/g, '""')}"`)
        .join(",")
    ),
  ];

  const blob = new Blob([csvLines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateStamp = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `strength-workouts-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function handleDayChange() {
  renderLiftOptions();
  renderAccessoryOptions();
}

function handleLiftChange() {
  const isCustom = liftSelect.value === "custom";
  customLiftLabel.classList.toggle("hidden-field", !isCustom);
  customLiftInput.required = isCustom;

  if (!isCustom) {
    customLiftInput.value = "";
  }

  renderAccessoryOptions();
}

async function handleLogin(event) {
  event.preventDefault();
  setAuthMessage("");

  const payload = {
    email: document.getElementById("loginEmail").value.trim(),
    password: document.getElementById("loginPassword").value,
  };

  try {
    const response = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    applyAuthState(response.user);
    applyWorkoutState(response.workouts);
  } catch (error) {
    setAuthMessage(error.message);
  }
}

async function handleSignup(event) {
  event.preventDefault();
  setAuthMessage("");

  const payload = {
    name: document.getElementById("signupName").value.trim(),
    email: document.getElementById("signupEmail").value.trim(),
    password: document.getElementById("signupPassword").value,
  };

  try {
    const response = await api("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    applyAuthState(response.user);
    applyWorkoutState(response.workouts);
  } catch (error) {
    setAuthMessage(error.message);
  }
}

async function handleLogout() {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } finally {
    applyWorkoutState({ completedDays: {}, history: [] });
    applyAuthState(null);
  }
}

function setAuthMessage(message) {
  authMessage.textContent = message;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    credentials: "same-origin",
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }

  return data;
}

function getTodayInputValue() {
  const today = new Date();
  const offset = today.getTimezoneOffset();
  const localDate = new Date(today.getTime() - offset * 60000);
  return localDate.toISOString().slice(0, 10);
}

function formatDisplayDate(rawDate) {
  if (!rawDate) return "";

  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) {
    return rawDate;
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
