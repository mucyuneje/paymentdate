const YEAR = 2026;
const DAILY_RATE = 5000;
const AUTO_START_KEY = "2026-10-15";
const MONTHS = [
  { name: "October", index: 9 },
  { name: "November", index: 10 },
  { name: "December", index: 11 }
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STORAGE_KEY = "paymentdate-crossed-2026";
const OVERRIDES_STORAGE_KEY = "paymentdate-overrides-2026";
const TOTAL_EARNINGS_KEY = "paymentdate-total-earnings";
const DEFAULT_TOTAL_EARNINGS = 190000;

const pad = (value) => String(value).padStart(2, "0");
const amountFormatter = new Intl.NumberFormat("en-US");

function loadTotalEarnings() {
  try {
    const saved = localStorage.getItem(TOTAL_EARNINGS_KEY);
    if (saved !== null) {
      const parsed = Number.parseInt(saved, 10);
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_TOTAL_EARNINGS;
}

function saveTotalEarnings(amount) {
  try {
    localStorage.setItem(TOTAL_EARNINGS_KEY, String(amount));
  } catch {
    // Ignore storage errors
  }
}

function updateTotalEarningsDisplay() {
  const total = loadTotalEarnings();
  const amountEl = document.getElementById("total-amount");
  if (amountEl) {
    amountEl.textContent = amountFormatter.format(total);
  }
}

function promptUpdateTotalEarnings() {
  const current = loadTotalEarnings();
  const input = prompt("Enter total earnings:", amountFormatter.format(current));
  if (input !== null) {
    const cleaned = input.replace(/,/g, "").trim();
    const value = Number.parseInt(cleaned, 10);
    if (!Number.isNaN(value) && value >= 0) {
      saveTotalEarnings(value);
      updateTotalEarningsDisplay();
    } else {
      alert("Please enter a valid number");
    }
  }
}

function dateKey(monthIndex, day) {
  return `${YEAR}-${pad(monthIndex + 1)}-${pad(day)}`;
}

function getTodayKey() {
  const today = new Date();
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

function isValidDateKey(key) {
  if (typeof key !== "string") {
    return false;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const lastDayOfMonth = new Date(year, month, 0).getDate();

  return year === YEAR && month >= 10 && month <= 12 && day >= 1 && day <= lastDayOfMonth;
}

function loadManualOverrides(todayKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(OVERRIDES_STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.on) && Array.isArray(saved.off)) {
      return {
        on: new Set(saved.on.filter((key) => isValidDateKey(key))),
        off: new Set(saved.off.filter((key) => isValidDateKey(key)))
      };
    }

    // Migrate legacy future-only marks.
    const legacy = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(legacy)) {
      return {
        on: new Set(legacy.filter((key) => isValidDateKey(key) && key > todayKey)),
        off: new Set()
      };
    }
  } catch {
    // Ignore invalid storage.
  }

  return { on: new Set(), off: new Set() };
}

function saveManualOverrides() {
  try {
    localStorage.setItem(
      OVERRIDES_STORAGE_KEY,
      JSON.stringify({ on: [...manualOnDates], off: [...manualOffDates] })
    );
  } catch {
    // The calendar still works if storage is unavailable.
  }
}

function getAutomaticCrossedDates(todayKey) {
  const dates = new Set();

  MONTHS.forEach((month) => {
    const daysInMonth = new Date(YEAR, month.index + 1, 0).getDate();

    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = dateKey(month.index, day);
      if (key >= AUTO_START_KEY && key <= todayKey) {
        dates.add(key);
      }
    }
  });

  return dates;
}

let todayKey = getTodayKey();
const automaticCrossedDates = getAutomaticCrossedDates(todayKey);
const manualOverrides = loadManualOverrides(todayKey);
const manualOnDates = manualOverrides.on;
const manualOffDates = manualOverrides.off;

function computeCrossedDates() {
  const dates = new Set([...automaticCrossedDates, ...manualOnDates]);
  manualOffDates.forEach((key) => dates.delete(key));
  return dates;
}

const crossedDates = computeCrossedDates();

const calendarsEl = document.getElementById("calendars");
const amountEl = document.getElementById("crossed-amount");
const countEl = document.getElementById("crossed-count");
const crossedLabelEl = document.getElementById("crossed-label");

function createMonth(month, position) {
  const { name, index } = month;
  const section = document.createElement("section");
  section.className = "month";

  const headingId = `month-${index}`;
  section.setAttribute("aria-labelledby", headingId);

  const head = document.createElement("div");
  head.className = "month-head";

  const heading = document.createElement("h2");
  heading.id = headingId;
  heading.textContent = name;

  const monthIndex = document.createElement("span");
  monthIndex.className = "month-index";
  monthIndex.setAttribute("aria-hidden", "true");
  monthIndex.textContent = pad(position + 1);

  head.append(heading, monthIndex);
  section.append(head);

  const weekdays = document.createElement("div");
  weekdays.className = "weekdays";
  weekdays.setAttribute("aria-hidden", "true");

  WEEKDAYS.forEach((label, weekdayIndex) => {
    const weekday = document.createElement("span");
    weekday.className = "weekday";
    if (weekdayIndex === 0 || weekdayIndex === 6) {
      weekday.classList.add("is-weekend");
    }
    weekday.textContent = label;
    weekdays.append(weekday);
  });

  section.append(weekdays);

  const days = document.createElement("div");
  days.className = "days";

  const firstWeekday = new Date(YEAR, index, 1).getDay();
  for (let blank = 0; blank < firstWeekday; blank += 1) {
    const spacer = document.createElement("span");
    spacer.className = "day-spacer";
    spacer.setAttribute("aria-hidden", "true");
    days.append(spacer);
  }

  const daysInMonth = new Date(YEAR, index + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = dateKey(index, day);
    const isCrossed = crossedDates.has(key);
    const isAutomatic = automaticCrossedDates.has(key);
    const isBeforeStart = key < AUTO_START_KEY;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "day";
    button.dataset.date = key;
    button.textContent = day;
    button.setAttribute("aria-pressed", String(isCrossed));
    button.setAttribute("aria-label", `${name} ${day}, ${YEAR}`);

    if (isCrossed) {
      button.classList.add("is-crossed");
    }

    if (isAutomatic) {
      button.classList.add("is-auto");
    }

    if (isBeforeStart) {
      button.classList.add("is-before-start");
    }

    if (key === todayKey) {
      button.classList.add("is-today");
      button.setAttribute("aria-current", "date");
    }

    days.append(button);
  }

  section.append(days);
  return section;
}

function updateSummary() {
  const count = crossedDates.size;
  const gross = count * DAILY_RATE;
  countEl.textContent = count;
  amountEl.textContent = amountFormatter.format(gross - 40000);
  crossedLabelEl.textContent = count === 1 ? "day crossed" : "days crossed";
}

function toggleDate(button) {
  if (button.disabled) {
    return;
  }

  const key = button.dataset.date;
  if (!key) {
    return;
  }

  const isNowCrossed = !crossedDates.has(key);
  if (isNowCrossed) {
    crossedDates.add(key);
    manualOffDates.delete(key);
    if (key > todayKey) {
      manualOnDates.add(key);
    }
  } else {
    crossedDates.delete(key);
    manualOnDates.delete(key);
    if (automaticCrossedDates.has(key)) {
      manualOffDates.add(key);
    }
  }

  button.classList.toggle("is-crossed", isNowCrossed);
  button.setAttribute("aria-pressed", String(isNowCrossed));
  saveManualOverrides();
  updateSummary();
}

function updateTodayMarker() {
  const previousToday = calendarsEl.querySelector(".day.is-today");
  if (previousToday) {
    previousToday.classList.remove("is-today");
    previousToday.removeAttribute("aria-current");
  }

  const currentToday = calendarsEl.querySelector(`.day[data-date="${todayKey}"]`);
  if (currentToday) {
    currentToday.classList.add("is-today");
    currentToday.setAttribute("aria-current", "date");
  }
}

// Adds every newly arrived date while the page is left open.
function updateAutomaticDates() {
  const latestTodayKey = getTodayKey();
  if (latestTodayKey === todayKey) {
    return;
  }

  todayKey = latestTodayKey;
  const latestAutomaticDates = getAutomaticCrossedDates(todayKey);

  latestAutomaticDates.forEach((key) => {
    const wasAutomatic = automaticCrossedDates.has(key);
    automaticCrossedDates.add(key);

    if (!wasAutomatic && !manualOffDates.has(key)) {
      crossedDates.add(key);
    }
    manualOnDates.delete(key);

    const button = calendarsEl.querySelector(`.day[data-date="${key}"]`);
    if (button) {
      button.classList.add("is-auto");
      button.classList.toggle("is-crossed", crossedDates.has(key));
      button.setAttribute("aria-pressed", String(crossedDates.has(key)));
    }
  });

  saveManualOverrides();
  updateTodayMarker();
  updateSummary();
}

const calendarFragment = document.createDocumentFragment();
MONTHS.forEach((month, position) => {
  calendarFragment.append(createMonth(month, position));
});
calendarsEl.append(calendarFragment);

updateTotalEarningsDisplay();
updateSummary();
setInterval(updateAutomaticDates, 60_000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    updateAutomaticDates();
  }
});

calendarsEl.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  const dayButton = event.target.closest(".day");
  if (dayButton) {
    toggleDate(dayButton);
  }
});

const totalEarningsEl = document.getElementById("total-earnings");
if (totalEarningsEl) {
  totalEarningsEl.addEventListener("dblclick", promptUpdateTotalEarnings);
  totalEarningsEl.style.cursor = "pointer";
  totalEarningsEl.title = "Double-click to update total earnings";
}

// Mobile app install support
const installBtn = document.getElementById("install-btn");
let deferredInstallPrompt = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installBtn.hidden = false;
});

installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) {
    return;
  }

  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  installBtn.hidden = true;
  promptEvent.prompt();
  await promptEvent.userChoice;
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  installBtn.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Installation still works when the browser does not allow a service worker.
    });
  });
}
