const MIN_YEAR = 2026;
const MAX_YEAR = 2028;
const RANGE_START_KEY = "2026-01-01";
const RANGE_END_KEY = "2028-01-31";
const MIN_MONTH_INDEX = 2026 * 12 + 0; // January 2026
const MAX_MONTH_INDEX = 2028 * 12 + 0; // January 2028
const DEFAULT_RATE = 5000;
const DATA_KEY = "paymentdate-v2";
const LEGACY_OVERRIDES_KEY = "paymentdate-overrides-2026";
const LEGACY_CROSSED_KEY = "paymentdate-crossed-2026";
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (value) => String(value).padStart(2, "0");
const amountFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function formatMoney(value) {
  return amountFormatter.format(Number.isFinite(value) ? value : 0);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function uid() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function getTodayKey() {
  const today = new Date();
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

function dateKey(year, month0, day) {
  return `${year}-${pad(month0 + 1)}-${pad(day)}`;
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
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) {
    return false;
  }
  const lastDayOfMonth = new Date(year, month, 0).getDate();
  if (day < 1 || day > lastDayOfMonth) {
    return false;
  }
  return key >= RANGE_START_KEY && key <= RANGE_END_KEY;
}

function parseDateParts(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatShortDate(key) {
  return parseDateParts(key).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function formatLongDate(key) {
  return parseDateParts(key).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

/* ---------- State ---------- */

function sanitizeDateList(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return [...new Set(list.filter(isValidDateKey))];
}

function sanitizeDisabled(map) {
  const result = {};
  if (map && typeof map === "object" && !Array.isArray(map)) {
    Object.keys(map).forEach((key) => {
      if (isValidDateKey(key)) {
        const reason = typeof map[key] === "string" && map[key].trim() ? map[key].trim().slice(0, 120) : "Disabled";
        result[key] = reason;
      }
    });
  }
  return result;
}

function sanitizeRateChanges(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  const byDate = new Map();
  list.forEach((item) => {
    if (!item || typeof item !== "object") {
      return;
    }
    const rate = Number(item.rate);
    if (!isValidDateKey(item.from) || !Number.isFinite(rate) || rate < 0) {
      return;
    }
    byDate.set(item.from, rate);
  });
  return [...byDate.entries()]
    .map(([from, rate]) => ({ from, rate }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

function sanitizePayments(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }
      const amount = Number(item.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return null;
      }
      if (typeof item.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
        return null;
      }
      return {
        id: typeof item.id === "string" && item.id ? item.id : uid(),
        amount,
        date: item.date,
        note: typeof item.note === "string" ? item.note.trim().slice(0, 120) : "",
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now()
      };
    })
    .filter(Boolean);
}

function normalizeProject(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const rate = Number(p.rate);
  const deduction = Number(p.deduction);
  return {
    id: typeof p.id === "string" && p.id ? p.id : uid(),
    name: typeof p.name === "string" && p.name.trim() ? p.name.trim().slice(0, 60) : "Project",
    rate: Number.isFinite(rate) && rate >= 0 ? rate : DEFAULT_RATE,
    rateChanges: sanitizeRateChanges(p.rateChanges),
    deduction: Number.isFinite(deduction) ? deduction : 0,
    autoStart: isValidDateKey(p.autoStart) ? p.autoStart : "",
    disabled: sanitizeDisabled(p.disabled),
    manualOn: sanitizeDateList(p.manualOn),
    manualOff: sanitizeDateList(p.manualOff),
    payments: sanitizePayments(p.payments)
  };
}

function migrateLegacyState() {
  let manualOn = [];
  let manualOff = [];
  try {
    const saved = JSON.parse(localStorage.getItem(LEGACY_OVERRIDES_KEY) || "null");
    if (saved && Array.isArray(saved.on) && Array.isArray(saved.off)) {
      manualOn = sanitizeDateList(saved.on);
      manualOff = sanitizeDateList(saved.off);
    } else {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_CROSSED_KEY) || "[]");
      if (Array.isArray(legacy)) {
        manualOn = sanitizeDateList(legacy.filter((key) => isValidDateKey(key) && key > todayKey));
      }
    }
  } catch {
    // Ignore invalid legacy storage.
  }
  const project = normalizeProject({
    id: uid(),
    name: "Project 1",
    rate: DEFAULT_RATE,
    deduction: 40000,
    autoStart: "2026-10-15",
    disabled: {},
    manualOn,
    manualOff,
    payments: []
  });
  return { activeProjectId: project.id, projects: [project] };
}

function createDefaultProject() {
  return normalizeProject({
    id: uid(),
    name: "Project 1",
    rate: DEFAULT_RATE,
    deduction: 0,
    autoStart: "",
    disabled: {},
    manualOn: [],
    manualOff: [],
    payments: []
  });
}

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(DATA_KEY) || "null");
    if (raw && Array.isArray(raw.projects) && raw.projects.length > 0) {
      const projects = raw.projects.map(normalizeProject);
      const activeProjectId = projects.some((p) => p.id === raw.activeProjectId)
        ? raw.activeProjectId
        : projects[0].id;
      return { activeProjectId, projects };
    }
  } catch {
    // Fall through to migration/default.
  }

  let hasLegacy = false;
  try {
    hasLegacy = Boolean(
      localStorage.getItem(LEGACY_OVERRIDES_KEY) || localStorage.getItem(LEGACY_CROSSED_KEY)
    );
  } catch {
    // Storage unavailable: start fresh.
  }
  if (hasLegacy) {
    const migrated = migrateLegacyState();
    // Ensure rateChanges exists even after migration
    if (!migrated.projects[0].rateChanges) {
      migrated.projects[0].rateChanges = [];
    }
    return migrated;
  }

  const project = createDefaultProject();
  return { activeProjectId: project.id, projects: [project] };
}

let todayKey = getTodayKey();
let state = loadState();
let viewMonth = clampMonthIndex(
  Number(todayKey.slice(0, 4)) * 12 + (Number(todayKey.slice(5, 7)) - 1)
);
let disableMode = false;

function clampMonthIndex(index) {
  return Math.min(MAX_MONTH_INDEX, Math.max(MIN_MONTH_INDEX, index));
}

function saveState() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(state));
  } catch {
    // The app still works when storage is unavailable.
  }
}

function getActiveProject() {
  return state.projects.find((p) => p.id === state.activeProjectId) || state.projects[0];
}

/* ---------- Computations ---------- */

function previousDayKey(key) {
  const date = parseDateParts(key);
  date.setDate(date.getDate() - 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getRateForDate(project, key) {
  let rate = project.rate;
  for (const change of project.rateChanges) {
    if (change.from <= key) {
      rate = change.rate;
    } else {
      break;
    }
  }
  return rate;
}

function getRatePeriods(project) {
  const changes = project.rateChanges;
  if (!changes.length) {
    return [{ start: null, end: null, rate: project.rate }];
  }
  const periods = [
    { start: null, end: previousDayKey(changes[0].from), rate: project.rate }
  ];
  changes.forEach((change, index) => {
    const next = changes[index + 1];
    periods.push({
      start: change.from,
      end: next ? previousDayKey(next.from) : null,
      rate: change.rate
    });
  });
  return periods;
}

function periodOverlapsRange(period) {
  const startsInRange = !period.start || period.start <= RANGE_END_KEY;
  const endsInRange = !period.end || period.end >= RANGE_START_KEY;
  return startsInRange && endsInRange;
}

function formatPeriodLabel(period) {
  if (!period.start && !period.end) {
    return "All days";
  }
  if (!period.start) {
    return `Until ${formatShortDate(period.end)}`;
  }
  if (!period.end) {
    return `From ${formatShortDate(period.start)}`;
  }
  return `${formatShortDate(period.start)} – ${formatShortDate(period.end)}`;
}

function countCrossedInPeriod(summary, period) {
  let count = 0;
  summary.crossed.forEach((key) => {
    if ((!period.start || key >= period.start) && (!period.end || key <= period.end)) {
      count += 1;
    }
  });
  return count;
}

function eachRangeDate(callback) {
  for (let monthIndex = MIN_MONTH_INDEX; monthIndex <= MAX_MONTH_INDEX; monthIndex += 1) {
    const year = Math.floor(monthIndex / 12);
    const month0 = monthIndex % 12;
    const daysInMonth = new Date(year, month0 + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
      callback(dateKey(year, month0, day));
    }
  }
}

function getAutoSet(project) {
  const set = new Set();
  if (!project.autoStart) {
    return set;
  }
  eachRangeDate((key) => {
    if (key >= project.autoStart && key <= todayKey) {
      set.add(key);
    }
  });
  return set;
}

function getProjectSummary(project) {
  const auto = getAutoSet(project);
  const crossed = new Set();
  auto.forEach((key) => crossed.add(key));
  project.manualOn.forEach((key) => crossed.add(key));
  project.manualOff.forEach((key) => crossed.delete(key));
  Object.keys(project.disabled).forEach((key) => crossed.delete(key));

  const count = crossed.size;
  let gross = 0;
  crossed.forEach((key) => {
    gross += getRateForDate(project, key);
  });
  const earned = gross - project.deduction;
  const paid = project.payments.reduce((sum, p) => sum + p.amount, 0);
  return { auto, crossed, count, gross, earned, paid, owed: earned - paid };
}

function monthWorkedStats(project, summary, monthIndex) {
  const year = Math.floor(monthIndex / 12);
  const month0 = monthIndex % 12;
  const prefix = `${year}-${pad(month0 + 1)}-`;
  let worked = 0;
  summary.crossed.forEach((key) => {
    if (key.startsWith(prefix)) {
      worked += 1;
    }
  });
  let disabled = 0;
  Object.keys(project.disabled).forEach((key) => {
    if (key.startsWith(prefix)) {
      disabled += 1;
    }
  });
  return { worked, disabled };
}

/* ---------- Elements ---------- */

const projectChipsEl = document.getElementById("project-chips");
const editProjectBtn = document.getElementById("edit-project-btn");
const totalAmountEl = document.getElementById("total-amount");
const calcLineEl = document.getElementById("calc-line");
const ratePillEl = document.getElementById("rate-pill");
const owedEl = document.getElementById("owed-amount");
const paidEl = document.getElementById("paid-amount");
const balanceFormulaEl = document.getElementById("balance-formula");
const ratesListEl = document.getElementById("rates-list");
const ratesNoteEl = document.getElementById("rates-note");
const editRatesBtn = document.getElementById("edit-rates-btn");
const paymentsBtn = document.getElementById("payments-btn");
const prevMonthBtn = document.getElementById("prev-month");
const nextMonthBtn = document.getElementById("next-month");
const monthLabelBtn = document.getElementById("month-label");
const monthLabelTextEl = document.getElementById("month-label-text");
const disableModeBtn = document.getElementById("disable-mode-btn");
const todayBtn = document.getElementById("today-btn");
const calendarHintEl = document.getElementById("calendar-hint");
const monthCard = document.getElementById("month-card");
const monthTitleLabel = document.getElementById("month-title-label");
const monthStatsEl = document.getElementById("month-stats");
const weekdaysEl = document.getElementById("weekdays");
const daysEl = document.getElementById("days");
const sheetBackdrop = document.getElementById("sheet-backdrop");
const sheetEl = document.getElementById("sheet");
const installBtn = document.getElementById("install-btn");

/* ---------- Sheets ---------- */

let lastFocused = null;
let sheetHideTimer = 0;

function mountSheet(html, { label = "Dialog", animate = true, onMount } = {}) {
  sheetEl.innerHTML = html;
  sheetEl.setAttribute("aria-label", label);

  if (animate) {
    if (sheetBackdrop.hidden) {
      lastFocused = document.activeElement;
      sheetBackdrop.hidden = false;
      sheetBackdrop.classList.remove("is-open");
      document.body.classList.add("sheet-open");
      window.requestAnimationFrame(() => {
        sheetBackdrop.classList.add("is-open");
      });
    } else {
      document.body.classList.add("sheet-open");
    }
    sheetEl.scrollTop = 0;
  }

  if (onMount) {
    onMount(sheetEl);
  }

  const focusTarget = sheetEl.querySelector("[autofocus]") || sheetEl;
  focusTarget.focus({ preventScroll: true });
}

function openSheet(html, options) {
  window.clearTimeout(sheetHideTimer);
  mountSheet(html, options);
}

function closeSheet() {
  if (sheetBackdrop.hidden) {
    return;
  }
  sheetBackdrop.classList.remove("is-open");
  document.body.classList.remove("sheet-open");
  window.clearTimeout(sheetHideTimer);
  sheetHideTimer = window.setTimeout(() => {
    if (!sheetBackdrop.classList.contains("is-open")) {
      sheetBackdrop.hidden = true;
      sheetEl.innerHTML = "";
    }
  }, 220);
  if (lastFocused && typeof lastFocused.focus === "function") {
    lastFocused.focus({ preventScroll: true });
  }
  lastFocused = null;
}

sheetBackdrop.addEventListener("click", (event) => {
  if (event.target === sheetBackdrop) {
    closeSheet();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !sheetBackdrop.hidden) {
    closeSheet();
  }
});

sheetEl.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }
  if (event.target.closest("[data-close]")) {
    closeSheet();
    return;
  }
  const deletePaymentBtn = event.target.closest("[data-delete-payment]");
  if (deletePaymentBtn) {
    const project = getActiveProject();
    const id = deletePaymentBtn.dataset.deletePayment;
    if (!window.confirm("Delete this payment?")) {
      return;
    }
    project.payments = project.payments.filter((p) => p.id !== id);
    saveState();
    renderSummary();
    openPaymentsSheet({ animate: false });
  }
});

/* ---------- Project sheet ---------- */

function projectRateRowHtml(from, rate) {
  return `
    <label class="rate-cell">
      <span>From date</span>
      <input type="date" name="rateFrom" min="${RANGE_START_KEY}" max="${RANGE_END_KEY}" value="${escapeHtml(from)}" required>
    </label>
    <label class="rate-cell">
      <span>Rate / day</span>
      <input type="number" name="rateAmount" inputmode="decimal" min="0" step="any" value="${escapeHtml(String(rate))}" placeholder="5000" required>
    </label>
    <button type="button" class="rate-remove" aria-label="Remove rate change">×</button>
  `;
}

function openProjectSheet(project) {
  const isEdit = Boolean(project);
  const activeProject = getActiveProject();
  const draft = project
    ? {
        name: project.name,
        rate: project.rate,
        rateChanges: project.rateChanges.map((c) => ({ ...c })),
        deduction: project.deduction,
        autoStart: project.autoStart
      }
    : {
        name: "",
        rate: activeProject.rate,
        rateChanges: [],
        deduction: 0,
        autoStart: ""
      };
  const canDelete = isEdit && state.projects.length > 1;

  const html = `
    <div class="sheet-head">
      <h2>${isEdit ? "Edit project" : "New project"}</h2>
      <button type="button" class="sheet-close" data-close aria-label="Close">×</button>
    </div>
    <form id="project-form" class="form">
      <label class="field">
        <span>Project name</span>
        <input name="name" type="text" maxlength="60" required placeholder="e.g. Acme website" value="${escapeHtml(draft.name)}" ${isEdit ? "" : "autofocus"}>
      </label>
      <div class="field-row">
        <label class="field">
          <span>Base daily rate</span>
          <input name="rate" type="number" inputmode="decimal" min="0" step="any" required value="${escapeHtml(String(draft.rate))}">
        </label>
        <label class="field">
          <span>Deduction <em>(once)</em></span>
          <input name="deduction" type="number" inputmode="decimal" min="0" step="any" value="${escapeHtml(String(draft.deduction))}">
        </label>
      </div>
      <div class="rate-editor">
        <div class="rate-editor-head">
          <span>Rate changes <em>(optional)</em></span>
          <button type="button" class="text-btn" id="add-rate-change">+ Add rate change</button>
        </div>
        <p class="field-hint">When the daily rate changes, add the first date it applies. Example: 7,000/day until Oct 6, then 5,000/day from Oct 7.</p>
        <div id="rate-rows" class="rate-rows"></div>
      </div>
      <label class="field">
        <span>Auto-cross from <em>(optional)</em></span>
        <input name="autoStart" type="date" min="${RANGE_START_KEY}" max="${RANGE_END_KEY}" value="${escapeHtml(draft.autoStart)}">
        <small class="field-hint">Days from this date up to today cross off automatically. Leave empty to mark days only by hand.</small>
      </label>
      <div class="form-actions">
        <button type="submit" class="primary-btn">${isEdit ? "Save changes" : "Create project"}</button>
        ${canDelete ? '<button type="button" class="danger-btn" data-action="delete-project">Delete</button>' : ""}
      </div>
    </form>
  `;

  openSheet(html, {
    label: isEdit ? "Edit project" : "New project",
    animate: true,
    onMount(sheet) {
      const form = sheet.querySelector("#project-form");
      const rowsEl = sheet.querySelector("#rate-rows");

      function addRateRow(change = { from: "", rate: "" }) {
        const row = document.createElement("div");
        row.className = "rate-row";
        row.innerHTML = projectRateRowHtml(change.from, change.rate);
        row.querySelector(".rate-remove").addEventListener("click", () => row.remove());
        rowsEl.append(row);
        return row;
      }

      draft.rateChanges.forEach((change) => addRateRow(change));

      sheet.querySelector("#add-rate-change").addEventListener("click", () => {
        const lastRow = rowsEl.lastElementChild;
        const lastDate = lastRow ? lastRow.querySelector('[name="rateFrom"]').value : "";
        let defaultFrom = "";
        if (lastDate && isValidDateKey(lastDate)) {
          const next = parseDateParts(lastDate);
          next.setDate(next.getDate() + 1);
          defaultFrom = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
        }
        if (!defaultFrom || !isValidDateKey(defaultFrom)) {
          defaultFrom = todayKey;
        }
        const row = addRateRow({ from: defaultFrom, rate: draft.rate });
        const dateInput = row.querySelector('[name="rateFrom"]');
        if (dateInput) {
          dateInput.focus();
        }
      });

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const fd = new FormData(form);
        const name = String(fd.get("name") || "").trim();
        const rateValue = String(fd.get("rate") || "").trim();
        const deductionValue = String(fd.get("deduction") || "").trim();
        const autoStart = String(fd.get("autoStart") || "").trim();

        if (!name) {
          form.querySelector('[name="name"]').focus();
          return;
        }
        const rate = rateValue === "" ? NaN : Number(rateValue);
        if (!Number.isFinite(rate) || rate < 0) {
          form.querySelector('[name="rate"]').focus();
          return;
        }
        const deduction = deductionValue === "" ? 0 : Number(deductionValue);
        if (!Number.isFinite(deduction) || deduction < 0) {
          form.querySelector('[name="deduction"]').focus();
          return;
        }
        if (autoStart && !isValidDateKey(autoStart)) {
          form.querySelector('[name="autoStart"]').focus();
          return;
        }

        const rateChanges = [];
        let rateChangesValid = true;
        rowsEl.querySelectorAll(".rate-row").forEach((row) => {
          const fromInput = row.querySelector('[name="rateFrom"]');
          const amountInput = row.querySelector('[name="rateAmount"]');
          const from = fromInput.value;
          const amount = Number(amountInput.value);
          if (!isValidDateKey(from) || !Number.isFinite(amount) || amount < 0) {
            rateChangesValid = false;
            if (!isValidDateKey(from)) {
              fromInput.focus();
            } else {
              amountInput.focus();
            }
            return;
          }
          rateChanges.push({ from, rate: amount });
        });
        if (!rateChangesValid) {
          return;
        }

        if (isEdit) {
          project.name = name.slice(0, 60);
          project.rate = rate;
          project.rateChanges = sanitizeRateChanges(rateChanges);
          project.deduction = deduction;
          project.autoStart = autoStart;
        } else {
          const created = normalizeProject({
            id: uid(),
            name,
            rate,
            rateChanges,
            deduction,
            autoStart,
            disabled: {},
            manualOn: [],
            manualOff: [],
            payments: []
          });
          state.projects.push(created);
          state.activeProjectId = created.id;
        }

        saveState();
        closeSheet();
        disableMode = false;
        renderAll();
      });

      const deleteBtn = sheet.querySelector('[data-action="delete-project"]');
      if (deleteBtn && isEdit && state.projects.length > 1) {
        deleteBtn.addEventListener("click", () => {
          const ok = window.confirm(`Delete "${project.name}"? Its calendar marks and payments will be removed.`);
          if (!ok) {
            return;
          }
          state.projects = state.projects.filter((p) => p.id !== project.id);
          if (state.activeProjectId === project.id) {
            state.activeProjectId = state.projects[0].id;
          }
          saveState();
          closeSheet();
          disableMode = false;
          renderAll();
        });
      }
    }
  });
}

/* ---------- Payments sheet ---------- */

function paymentsSheetHtml(project, summary) {
  const sorted = [...project.payments].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );
  const items = sorted
    .map(
      (payment) => `
        <li class="payment-item">
          <div class="payment-info">
            <strong>+ ${formatMoney(payment.amount)}</strong>
            <span>${escapeHtml(formatShortDate(payment.date))}${payment.note ? ` · ${escapeHtml(payment.note)}` : ""}</span>
          </div>
          <button type="button" class="payment-delete" data-delete-payment="${escapeHtml(payment.id)}" aria-label="Delete payment of ${escapeHtml(formatMoney(payment.amount))}">×</button>
        </li>`
    )
    .join("");

  return `
    <div class="sheet-head">
      <h2>Payments</h2>
      <button type="button" class="sheet-close" data-close aria-label="Close">×</button>
    </div>
    <p class="sheet-note">Money you received from this client. Every payment is subtracted from total earned to show what is still owed.</p>
    <div class="payment-totals">
      <div><span>Earned</span><strong>${formatMoney(summary.earned)}</strong></div>
      <div><span>Paid</span><strong>${formatMoney(summary.paid)}</strong></div>
      <div><span>Still owed</span><strong>${formatMoney(summary.owed)}</strong></div>
    </div>
    <form id="payment-form" class="form payment-form">
      <div class="field-row">
        <label class="field">
          <span>Amount</span>
          <input name="amount" type="number" inputmode="decimal" min="0.01" step="any" required placeholder="5000">
        </label>
        <label class="field">
          <span>Date</span>
          <input name="date" type="date" required value="${escapeHtml(todayKey)}">
        </label>
      </div>
      <label class="field">
        <span>Note <em>(optional)</em></span>
        <input name="note" type="text" maxlength="80" placeholder="Cash, bank transfer…">
      </label>
      <button type="submit" class="primary-btn">Add payment</button>
    </form>
    ${items ? `<ul class="payment-list">${items}</ul>` : '<p class="payment-empty">No payments recorded yet.</p>'}
  `;
}

function openPaymentsSheet({ animate = true } = {}) {
  const project = getActiveProject();
  const summary = getProjectSummary(project);

  openSheet(paymentsSheetHtml(project, summary), {
    label: "Payments",
    animate,
    onMount(sheet) {
      const form = sheet.querySelector("#payment-form");

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const fd = new FormData(form);
        const amount = Number(String(fd.get("amount") || "").trim());
        const date = String(fd.get("date") || "").trim();
        const note = String(fd.get("note") || "").trim().slice(0, 80);

        if (!Number.isFinite(amount) || amount <= 0) {
          form.querySelector('[name="amount"]').focus();
          return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          form.querySelector('[name="date"]').focus();
          return;
        }

        project.payments.push({
          id: uid(),
          amount,
          date,
          note,
          createdAt: Date.now()
        });
        saveState();
        renderSummary();
        openPaymentsSheet({ animate: false });
      });
    }
  });
}

/* ---------- Day (disable / reason) sheet ---------- */

function openDaySheet(key) {
  const project = getActiveProject();
  const isDisabled = hasOwn(project.disabled, key);
  const reason = isDisabled ? project.disabled[key] : "";
  const label = formatLongDate(key);

  const html = `
    <div class="sheet-head">
      <h2>${escapeHtml(label)}</h2>
      <button type="button" class="sheet-close" data-close aria-label="Close">×</button>
    </div>
    <p class="sheet-note">${
      isDisabled
        ? "This day is disabled and does not count toward earnings. You can change the reason or enable it again."
        : "Disable this day when no work happens (holiday, sick day, no work…). Disabled days are removed from earnings."
    }</p>
    <form id="day-form" class="form">
      <label class="field">
        <span>Reason</span>
        <input name="reason" type="text" maxlength="80" required placeholder="Holiday, sick day, no work…" value="${escapeHtml(reason)}" autofocus>
      </label>
      <div class="form-actions">
        <button type="submit" class="primary-btn">${isDisabled ? "Save reason" : "Disable day"}</button>
        ${isDisabled ? '<button type="button" class="secondary-btn" data-action="enable-day">Enable day</button>' : ""}
      </div>
    </form>
  `;

  openSheet(html, {
    label,
    animate: true,
    onMount(sheet) {
      const form = sheet.querySelector("#day-form");

      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const reasonValue = String(new FormData(form).get("reason") || "").trim().slice(0, 120);
        if (!reasonValue) {
          form.querySelector('[name="reason"]').focus();
          return;
        }
        project.disabled[key] = reasonValue;
        saveState();
        closeSheet();
        renderSummary();
        renderMonth();
      });

      const enableBtn = sheet.querySelector('[data-action="enable-day"]');
      if (enableBtn) {
        enableBtn.addEventListener("click", () => {
          delete project.disabled[key];
          saveState();
          closeSheet();
          renderSummary();
          renderMonth();
        });
      }
    }
  });
}

/* ---------- Month picker sheet ---------- */

let pickerYear = MIN_YEAR;

function monthPickerHtml() {
  const months = MONTH_NAMES.map((name, month0) => {
    const absIndex = pickerYear * 12 + month0;
    const outOfRange = absIndex < MIN_MONTH_INDEX || absIndex > MAX_MONTH_INDEX;
    const isActive = absIndex === viewMonth;
    return `<button type="button" class="picker-month${isActive ? " is-active" : ""}" data-month="${absIndex}" ${
      outOfRange ? "disabled" : ""
    } aria-pressed="${isActive}">${MONTH_SHORT[month0]}</button>`;
  }).join("");

  return `
    <div class="sheet-head">
      <h2>Choose month</h2>
      <button type="button" class="sheet-close" data-close aria-label="Close">×</button>
    </div>
    <div class="picker-year">
      <button type="button" class="nav-btn" data-action="picker-prev-year" aria-label="Previous year" ${pickerYear <= MIN_YEAR ? "disabled" : ""}>‹</button>
      <strong>${pickerYear}</strong>
      <button type="button" class="nav-btn" data-action="picker-next-year" aria-label="Next year" ${pickerYear >= MAX_YEAR ? "disabled" : ""}>›</button>
    </div>
    <div class="picker-grid">${months}</div>
  `;
}

function renderMonthPickerSheet(animate) {
  openSheet(monthPickerHtml(), {
    label: "Choose month",
    animate,
    onMount(sheet) {
      sheet.querySelectorAll("[data-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const delta = btn.dataset.action === "picker-next-year" ? 1 : -1;
          pickerYear = Math.min(MAX_YEAR, Math.max(MIN_YEAR, pickerYear + delta));
          renderMonthPickerSheet(false);
        });
      });

      sheet.querySelectorAll("[data-month]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const target = Number(btn.dataset.month);
          if (!Number.isFinite(target)) {
            return;
          }
          viewMonth = clampMonthIndex(target);
          closeSheet();
          renderMonth({ animate: true });
          window.setTimeout(() => {
            monthCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }, 40);
        });
      });
    }
  });
}

function openMonthPicker() {
  pickerYear = Math.floor(viewMonth / 12);
  renderMonthPickerSheet(true);
}

/* ---------- Header / summary rendering ---------- */

function renderChips() {
  projectChipsEl.innerHTML = "";

  state.projects.forEach((project) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const active = project.id === state.activeProjectId;
    btn.className = `project-chip${active ? " is-active" : ""}`;
    btn.textContent = project.name;
    btn.dataset.projectId = project.id;
    btn.title = project.name;
    btn.setAttribute("aria-pressed", String(active));
    projectChipsEl.append(btn);
  });

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "project-chip is-add";
  addBtn.textContent = "＋ New";
  addBtn.dataset.action = "add-project";
  addBtn.setAttribute("aria-label", "Add project");
  projectChipsEl.append(addBtn);
}

function renderRates() {
  const project = getActiveProject();
  const summary = getProjectSummary(project);
  const periods = getRatePeriods(project).filter(periodOverlapsRange);

  ratesListEl.innerHTML = "";

  periods.forEach((period) => {
    const worked = countCrossedInPeriod(summary, period);
    const li = document.createElement("li");
    li.className = "rate-item";

    const info = document.createElement("div");
    info.className = "rate-info";

    const label = document.createElement("strong");
    label.textContent = formatPeriodLabel(period);
    const days = document.createElement("span");
    days.textContent = `${worked} ${worked === 1 ? "day" : "days"} worked`;
    info.append(label, days);

    const amount = document.createElement("span");
    amount.className = "rate-amount";
    amount.textContent = `${formatMoney(period.rate)} / day`;

    li.append(info, amount);
    ratesListEl.append(li);
  });

  ratesNoteEl.textContent =
    "Earned = each worked day × its daily rate" +
    (project.deduction ? `, minus a ${formatMoney(project.deduction)} deduction` : "") +
    ".";
}

function renderSummary() {
  const project = getActiveProject();
  const summary = getProjectSummary(project);
  const periods = getRatePeriods(project).filter(periodOverlapsRange);

  totalAmountEl.textContent = formatMoney(summary.earned);

  let calc = `${summary.count} ${summary.count === 1 ? "day" : "days"} worked`;
  if (!project.rateChanges.length) {
    calc += ` × ${formatMoney(project.rate)}`;
  } else {
    const sequence = [];
    periods.forEach((period) => {
      const label = formatMoney(period.rate);
      if (sequence[sequence.length - 1] !== label) {
        sequence.push(label);
      }
    });
    calc += ` · ${sequence.join(" → ")} / day`;
  }
  if (project.deduction) {
    calc += ` − ${formatMoney(project.deduction)}`;
  }
  calcLineEl.textContent = calc;

  const currentRate = getRateForDate(project, todayKey);
  ratePillEl.textContent = `${formatMoney(currentRate)} / day now`;

  owedEl.textContent = formatMoney(summary.owed);
  owedEl.classList.toggle("is-overpaid", summary.owed < 0);
  paidEl.textContent = formatMoney(summary.paid);
  balanceFormulaEl.textContent =
    `Still owed = ${formatMoney(summary.earned)} earned − ${formatMoney(summary.paid)} paid`;

  renderRates();
}

/* ---------- Calendar rendering ---------- */

function buildWeekdays() {
  weekdaysEl.innerHTML = "";
  WEEKDAYS.forEach((label, index) => {
    const span = document.createElement("span");
    span.className = "weekday";
    if (index === 0 || index === 6) {
      span.classList.add("is-weekend");
    }
    span.textContent = label;
    weekdaysEl.append(span);
  });
}

function dayAriaLabel(key, project, summary) {
  const base = formatLongDate(key);
  if (hasOwn(project.disabled, key)) {
    return `${base} — disabled: ${project.disabled[key]}`;
  }
  return `${base} — ${summary.crossed.has(key) ? "worked" : "not worked"}`;
}

function applyDayButtonState(button, key, project, summary) {
  const isDisabled = hasOwn(project.disabled, key);
  const isCrossed = summary.crossed.has(key);

  button.classList.toggle("is-disabled", isDisabled);
  button.classList.toggle("is-crossed", !isDisabled && isCrossed);
  button.classList.toggle("is-today", key === todayKey);
  button.setAttribute("aria-pressed", String(isCrossed));
  button.setAttribute("aria-label", dayAriaLabel(key, project, summary));
  if (key === todayKey) {
    button.setAttribute("aria-current", "date");
  } else {
    button.removeAttribute("aria-current");
  }
}

function updateMonthStats(project, summary) {
  const month0 = viewMonth % 12;
  const stats = monthWorkedStats(project, summary, viewMonth);
  monthStatsEl.textContent =
    `${stats.worked} worked` +
    (stats.disabled ? ` · ${stats.disabled} disabled` : "");
  monthTitleLabel.textContent = MONTH_NAMES[month0];
}

function renderMonth({ animate = false } = {}) {
  const project = getActiveProject();
  const summary = getProjectSummary(project);
  const year = Math.floor(viewMonth / 12);
  const month0 = viewMonth % 12;

  monthLabelTextEl.textContent = `${MONTH_NAMES[month0]} ${year}`;
  monthTitleLabel.textContent = MONTH_NAMES[month0];
  updateMonthStats(project, summary);

  prevMonthBtn.disabled = viewMonth <= MIN_MONTH_INDEX;
  nextMonthBtn.disabled = viewMonth >= MAX_MONTH_INDEX;

  const todayMonthIndex =
    Number(todayKey.slice(0, 4)) * 12 + (Number(todayKey.slice(5, 7)) - 1);
  todayBtn.disabled =
    todayMonthIndex < MIN_MONTH_INDEX ||
    todayMonthIndex > MAX_MONTH_INDEX ||
    todayMonthIndex === viewMonth;

  const fragment = document.createDocumentFragment();
  const firstWeekday = new Date(year, month0, 1).getDay();
  for (let blank = 0; blank < firstWeekday; blank += 1) {
    const spacer = document.createElement("span");
    spacer.className = "day-spacer";
    spacer.setAttribute("aria-hidden", "true");
    fragment.append(spacer);
  }

  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = dateKey(year, month0, day);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day";
    button.dataset.date = key;
    button.textContent = String(day);
    applyDayButtonState(button, key, project, summary);
    fragment.append(button);
  }

  daysEl.replaceChildren(fragment);

  monthCard.classList.remove("month-enter");
  if (animate) {
    void monthCard.offsetWidth;
    monthCard.classList.add("month-enter");
  }
}

function updateHint() {
  const project = getActiveProject();
  if (disableMode) {
    calendarHintEl.textContent = "Tap a date to disable it, edit its reason, or re-enable it.";
  } else if (project.autoStart) {
    calendarHintEl.textContent = `Tap to mark or unmark worked · auto from ${formatShortDate(project.autoStart)}`;
  } else {
    calendarHintEl.textContent = "Tap to mark or unmark worked · no auto-crossing";
  }
}

function updateModeUI() {
  disableModeBtn.classList.toggle("is-active", disableMode);
  disableModeBtn.setAttribute("aria-pressed", String(disableMode));
  disableModeBtn.textContent = disableMode ? "Done" : "Disable dates";
  updateHint();
}

function renderAll() {
  renderChips();
  renderSummary();
  renderMonth();
  updateModeUI();
}

/* ---------- Interactions ---------- */

function toggleDate(key, button) {
  const project = getActiveProject();
  if (hasOwn(project.disabled, key)) {
    return;
  }
  const auto = getAutoSet(project);
  const before = getProjectSummary(project);
  const wasCrossed = before.crossed.has(key);

  if (wasCrossed) {
    project.manualOn = project.manualOn.filter((k) => k !== key);
    if (auto.has(key) && !project.manualOff.includes(key)) {
      project.manualOff.push(key);
    }
  } else {
    project.manualOff = project.manualOff.filter((k) => k !== key);
    if (!auto.has(key) && !project.manualOn.includes(key)) {
      project.manualOn.push(key);
    }
  }

  saveState();
  const after = getProjectSummary(project);
  if (button) {
    applyDayButtonState(button, key, project, after);
  }
  renderSummary();
  updateMonthStats(project, after);
}

let ignoreClickUntil = 0;
let touchStart = null;

daysEl.addEventListener("click", (event) => {
  if (Date.now() < ignoreClickUntil) {
    return;
  }
  if (!(event.target instanceof Element)) {
    return;
  }
  const dayButton = event.target.closest(".day");
  if (!dayButton || !dayButton.dataset.date) {
    return;
  }
  const key = dayButton.dataset.date;
  const project = getActiveProject();

  if (disableMode || hasOwn(project.disabled, key)) {
    openDaySheet(key);
    return;
  }
  toggleDate(key, dayButton);
});

monthCard.addEventListener(
  "touchstart",
  (event) => {
    if (event.touches.length !== 1) {
      touchStart = null;
      return;
    }
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  },
  { passive: true }
);

monthCard.addEventListener(
  "touchend",
  (event) => {
    if (!touchStart) {
      return;
    }
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      ignoreClickUntil = Date.now() + 350;
      navigateMonth(dx < 0 ? 1 : -1);
    }
  },
  { passive: true }
);

function navigateMonth(delta) {
  const next = clampMonthIndex(viewMonth + delta);
  if (next === viewMonth) {
    return;
  }
  viewMonth = next;
  renderMonth({ animate: true });
}

prevMonthBtn.addEventListener("click", () => navigateMonth(-1));
nextMonthBtn.addEventListener("click", () => navigateMonth(1));
monthLabelBtn.addEventListener("click", openMonthPicker);
todayBtn.addEventListener("click", () => {
  const index =
    Number(todayKey.slice(0, 4)) * 12 + (Number(todayKey.slice(5, 7)) - 1);
  if (index < MIN_MONTH_INDEX || index > MAX_MONTH_INDEX) {
    return;
  }
  viewMonth = index;
  renderMonth({ animate: true });
});

disableModeBtn.addEventListener("click", () => {
  disableMode = !disableMode;
  updateModeUI();
});

projectChipsEl.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }
  const chip = event.target.closest("button");
  if (!chip) {
    return;
  }
  if (chip.dataset.action === "add-project") {
    openProjectSheet(null);
    return;
  }
  const projectId = chip.dataset.projectId;
  if (projectId && projectId !== state.activeProjectId) {
    state.activeProjectId = projectId;
    disableMode = false;
    saveState();
    renderAll();
  }
});

editProjectBtn.addEventListener("click", () => {
  openProjectSheet(getActiveProject());
});

editRatesBtn.addEventListener("click", () => {
  openProjectSheet(getActiveProject());
});

paymentsBtn.addEventListener("click", () => {
  openPaymentsSheet({ animate: true });
});

/* ---------- Date rollover while open ---------- */

function refreshToday() {
  const latest = getTodayKey();
  if (latest === todayKey) {
    return;
  }
  todayKey = latest;
  renderSummary();
  renderMonth();
  updateHint();
}

window.setInterval(refreshToday, 60_000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    refreshToday();
  }
});

/* ---------- Mobile app install support ---------- */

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

/* ---------- Init ---------- */

buildWeekdays();
renderAll();
saveState();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Installation still works when the browser does not allow a service worker.
    });
  });
}
