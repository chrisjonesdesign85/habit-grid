"use strict";
const $ = (id) => document.getElementById(id),
  KEY = "habit-grid-v1",
  months = Array.from({ length: 13 }, (_, i) => new Date(2026, 11 + i, 1)),
  keys = months.map(
    (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
  ),
  days = (i) =>
    new Date(months[i].getFullYear(), months[i].getMonth() + 1, 0).getDate(),
  name = (i) =>
    months[i].toLocaleDateString("en-US", { month: "long", year: "numeric" }),
  defaults = [
    ["Wake up on time", 25],
    ["Drink water", 28],
    ["Exercise", 14],
    ["Read 20 minutes", 25],
    ["Meditate", 20],
    ["Cybersecurity study", 20],
    ["Hands-on lab", 12],
    ["Programming", 15],
    ["Creative project", 12],
    ["Journal", 25],
    ["Limit social media", 25],
    ["Sleep 7–8 hours", 25],
  ];
const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + Math.random().toString(36).slice(2);
function fresh() {
  let habits = defaults.map(([name, goal]) => ({
    id: uid(),
    name,
    goal,
    log: {},
  }));
  return {
    version: 1,
    months: Object.fromEntries(
      keys.map((k) => [
        k,
        { habits: JSON.parse(JSON.stringify(habits)), notes: {} },
      ]),
    ),
  };
}
let data = fresh(),
  current = 0,
  editing = null,
  timer;
function validRecovery(r) {
  return (
    r &&
    r.version === 1 &&
    typeof r.iv === "string" &&
    /^[A-Za-z0-9+/]{16}$/.test(r.iv) &&
    typeof r.wrapped === "string" &&
    /^[A-Za-z0-9+/]{64}$/.test(r.wrapped)
  );
}
function validVault(v) {
  return (
    v &&
    (!Object.prototype.hasOwnProperty.call(v, "recovery") ||
      validRecovery(v.recovery)) &&
    v.version === 1 &&
    v.iterations === 600000 &&
    typeof v.salt === "string" &&
    /^[A-Za-z0-9+/]{22}==$/.test(v.salt) &&
    typeof v.iv === "string" &&
    /^[A-Za-z0-9+/]{16}$/.test(v.iv) &&
    typeof v.ciphertext === "string" &&
    v.ciphertext.length >= 24 &&
    v.ciphertext.length <= 20000000 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(v.ciphertext)
  );
}
function validExtras(x) {
  if (!validTasks(x?.extras?.tasks)) return false;
  if (x.extras === undefined) return true;
  let a = x.extras;
  if (a && !validExpansion(a.expansion)) return false;
  if (!a || typeof a !== "object" || Array.isArray(a)) return false;
  if (
    a.missions !== undefined &&
    (!Array.isArray(a.missions) ||
      !a.missions.every(
        (m) =>
          m &&
          typeof m.id === "string" &&
          typeof m.title === "string" &&
          typeof m.due === "string" &&
          typeof m.notes === "string" &&
          typeof m.archived === "boolean" &&
          Array.isArray(m.habits) &&
          m.habits.every((h) => typeof h === "string") &&
          Array.isArray(m.steps) &&
          m.steps.every(
            (x) =>
              x &&
              typeof x.id === "string" &&
              typeof x.text === "string" &&
              typeof x.done === "boolean",
          ),
      ))
  )
    return false;
  if (a.vault !== undefined) return false;
  if (
    a.unifiedJournal !== undefined &&
    (!a.unifiedJournal ||
      Array.isArray(a.unifiedJournal) ||
      typeof a.unifiedJournal !== "object" ||
      !Object.entries(a.unifiedJournal).every(
        ([k, e]) =>
          /^\d{4}-\d{2}-\d{2}$/.test(k) &&
          e &&
          typeof e.journal === "string" &&
          typeof e.win === "string" &&
          typeof e.category === "string" &&
          Array.isArray(e.tags) &&
          e.tags.every((t) => typeof t === "string"),
      ))
  )
    return false;
  if (
    a.theme !== undefined &&
    !["teal", "amber", "purple", "mono"].includes(a.theme)
  )
    return false;
  if (
    a.daily !== undefined &&
    (!a.daily ||
      typeof a.daily !== "object" ||
      Array.isArray(a.daily) ||
      !Object.entries(a.daily).every(
        ([k, v]) =>
          /^\d{4}-\d{2}-\d{2}$/.test(k) &&
          v &&
          typeof v === "object" &&
          (!v.objectives ||
            (Array.isArray(v.objectives) &&
              v.objectives.length === 3 &&
              v.objectives.every(
                (o) =>
                  o &&
                  typeof o.text === "string" &&
                  typeof o.done === "boolean",
              ))) &&
          ["journal", "win"].every(
            (q) => v[q] === undefined || typeof v[q] === "string",
          ),
      ))
  )
    return false;
  if (
    a.sessions !== undefined &&
    (!Array.isArray(a.sessions) ||
      !a.sessions.every(
        (v) =>
          v &&
          typeof v.date === "string" &&
          Number.isFinite(v.minutes) &&
          v.minutes > 0 &&
          typeof v.tag === "string" &&
          typeof v.id === "string",
      ))
  )
    return false;
  return true;
}
function calendarKeys(x) {
  let a = Object.keys(x.months).sort();
  if (
    a.length < 13 ||
    a.length > 241 ||
    a.some((k, i) => {
      let d = new Date(2026, 11 + i, 1);
      return (
        k !== `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      );
    })
  )
    throw Error("Invalid calendar range");
  return a;
}
function adoptCalendar(x) {
  let a = calendarKeys(x);
  keys.splice(0, keys.length, ...a);
  months.splice(
    0,
    months.length,
    ...a.map((k) => new Date(k + "-01T12:00:00")),
  );
}

function prepareWorkspaceReplacement(raw) {
  // Parse incoming workspace independently.
  const incoming = JSON.parse(raw);

  // Reject invalid application data.
  if (!valid(incoming)) {
    throw Error("Invalid replacement workspace");
  }

  // Prepare calendar information without
  // modifying the active calendar.
  const incomingKeys = calendarKeys(incoming);

  const incomingMonths = incomingKeys.map((k) => new Date(k + "-01T12:00:00"));

  // Calculate the replacement calendar selection
  // without modifying global selection state.
  const selection = prepareCalendarSelection(
    incomingKeys,
    current,
    selectedDate,
    reviewDate,
  );

  return {
    data: incoming,
    raw: JSON.stringify(incoming),
    keys: incomingKeys,
    months: incomingMonths,
    current: selection.current,
    selectedDate: selection.selectedDate,
    reviewDate: selection.reviewDate,
  };
}

function commitWorkspaceReplacement(prepared) {
  data = prepared.data;

  keys.splice(0, keys.length, ...prepared.keys);

  months.splice(0, months.length, ...prepared.months);

  current = prepared.current;
  selectedDate = prepared.selectedDate;
  reviewDate = prepared.reviewDate;
}

async function persistWorkspaceReplacement(
    prepared,
    cryptoKey = liveCryptoKey,
    meta = liveMeta,
    beforeWrite = null,
    archiveKey = null
) {
    if (liveMode) {
        const saved = await queueLive(
            prepared.raw,
            liveKeyName,
            cryptoKey,
            meta,
            beforeWrite,
            archiveKey
        );

        if (saved !== true) {
            throw Error(
                'Replacement workspace persistence failed'
            );
        }

        return true;
    }

    try {
        if (beforeWrite) beforeWrite();
        localStorage.setItem(
            KEY,
            prepared.raw
        );

        return true;

    } catch (e) {
        throw Error(
            'Replacement workspace persistence failed: ' +
            e.message
        );
    }
}

function validUnsafe(x) {
  return (
    x &&
    validExtras(x) &&
    x.version === 1 &&
    x.months &&
    calendarKeys(x).every((k, i) => {
      let m = x.months[k];
      return (
        m &&
        Array.isArray(m.habits) &&
        m.habits.length <= 300 &&
        new Set(m.habits.map((h) => h.id)).size === m.habits.length &&
        m.habits.every(
          (h) =>
            h &&
            typeof h.id === "string" &&
            typeof h.name === "string" &&
            h.name.length <= 80 &&
            h.name.trim() &&
            Number.isInteger(h.goal) &&
            h.goal >= 1 &&
            h.goal <= 31 &&
            (!h.start ||
              (/^\d{4}-\d{2}-\d{2}$/.test(h.start) &&
                typeof h.start === "string")) &&
            (!h.schedule ||
              (Array.isArray(h.schedule) &&
                h.schedule.length > 0 &&
                h.schedule.every(
                  (v) => Number.isInteger(v) && v >= 0 && v <= 6,
                ))) &&
            h.log &&
            typeof h.log === "object" &&
            Object.entries(h.log).every(
              ([d, s]) =>
                /^\d+$/.test(d) &&
                +d >= 1 &&
                +d <= new Date(2026, 12 + i, 0).getDate() &&
                [1, 2, 3, 4].includes(s),
            ),
        ) &&
        m.notes &&
        typeof m.notes === "object" &&
        Object.values(m.notes).every((v) => typeof v === "string")
      );
    })
  );
}
function valid(x) {
  try {
    return !!validUnsafe(x);
  } catch {
    return false;
  }
}
try {
  let saved = JSON.parse(liveMode ? liveInitial : localStorage.getItem(KEY));
  if (valid(saved)) {
    data = saved;
    adoptCalendar(data);
  } else if (saved !== null) {
    if (liveMode) throw Error("Invalid encrypted workspace contents");
    $("storageStatus").textContent =
      "Stored data failed validation. Export or recover the original browser data before making changes.";
  }
  let idx = keys.indexOf(new Date().toLocaleDateString("sv-SE").slice(0, 7));
  if (idx >= 0) current = idx;
} catch (e) {
  throw Error("Stored workspace invalid; no replacement saved. " + e.message);
}
function localSave() {
  if (liveMode) {
    return queueLive(JSON.stringify(data));
  }

  try {
    localStorage.setItem(KEY, JSON.stringify(data));

    return Promise.resolve(true);
  } catch (e) {
    $("storageStatus").textContent =
      "Browser storage failed. Export a backup before closing this page.";

    return Promise.resolve(false);
  }
}
function save() {
  localSave();
  changed();
  if (typeof updateOverview === "function") updateOverview();
  if (typeof autoSnapshot === "function") autoSnapshot();
}
function toast(s) {
  $("toast").textContent = s;
  $("toast").classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => $("toast").classList.remove("show"), 2400);
}
const month = () => data.months[keys[current]],
  el = (tag, cls, txt) => {
    let e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  },
  btn = (txt, fn, cls) => {
    let b = el("button", cls, txt);
    b.type = "button";
    b.onclick = fn;
    return b;
  };
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dateAt = (i, d) =>
  new Date(months[i].getFullYear(), months[i].getMonth(), d);
const todayISO = () => iso(new Date());
const legacyStart = "2026-12-11";
const startFor = (h, i) => h.start || (i === 0 ? legacyStart : keys[i] + "-01");
const scheduleFor = (h) =>
  Array.isArray(h.schedule) ? h.schedule : [0, 1, 2, 3, 4, 5, 6];
function eligible(h, i, d) {
  let date = dateAt(i, d),
    v = h.log[d] || 0;
  return (
    iso(date) <= todayISO() &&
    (iso(date) >= startFor(h, i) || v > 0) &&
    v !== 4 &&
    (scheduleFor(h).includes(date.getDay()) || v > 0)
  );
}
function stats(h, i = current, from = 1, to = days(i)) {
  let r = { done: 0, partial: 0, missed: 0, logged: 0, opps: 0 };
  for (let d = from; d <= to; d++) {
    if (!eligible(h, i, d)) continue;
    r.opps++;
    let v = h.log[d];
    if (v === 1) r.done++;
    if (v === 2) r.partial++;
    if (v === 3) r.missed++;
  }
  r.logged = r.done + r.partial + r.missed;
  r.score = r.opps ? (100 * (r.done + r.partial * 0.5)) / r.opps : null;
  return r;
}
function total(m, i = current, from = 1, to = days(i)) {
  return m.habits.reduce(
    (a, h) => {
      let s = stats(h, i, from, to);
      for (let k of ["done", "partial", "missed", "logged", "opps"])
        a[k] += s[k];
      return a;
    },
    { done: 0, partial: 0, missed: 0, logged: 0, opps: 0 },
  );
}
const rate = (s, k = "opps") =>
  s[k] ? (100 * (s.done + s.partial * 0.5)) / s[k] : null;
const fmt = (n) => (n === null ? "—" : Number(n.toFixed(1)) + "%");
const pct = (s) => fmt(rate(s));
function streak(h) {
  let run = 0,
    best = 0;
  for (let i = 0; i <= current; i++) {
    let x = data.months[keys[i]].habits.find((v) => v.id === h.id);
    if (!x) {
      run = 0;
      continue;
    }
    for (let d = 1; d <= days(i); d++) {
      if (!eligible(x, i, d)) continue;
      if (x.log[d] === 1) {
        run++;
        best = Math.max(run, best);
      } else if (iso(dateAt(i, d)) !== todayISO() || x.log[d]) run = 0;
    }
  }
  return [run, best];
}
function renderTabs() {
  $("months").replaceChildren(
    ...months.map((d, i) => {
      let b = btn(
        d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
        () => switchMonth(i),
        i === current ? "active" : "",
      );
      b.setAttribute("aria-current", i === current ? "date" : "false");
      return b;
    }),
  );
  $("monthJump").value = keys[current];
  $("monthJump").min = keys[0];
  $("monthJump").max = keys.at(-1);
  $("monthTitle").textContent = name(current);
  $("prev").disabled = current === 0;
  $("next").disabled = current === keys.length - 1;
}
async function switchMonth(i) {
  if (i < 0 || i >= keys.length) return;
  if (!(await flushJournal())) {
    toast("Save pending · month unchanged");
    return;
  }
  current = i;
  selectedDate =
    keys[i] === todayISO().slice(0, 7) ? todayISO() : keys[i] + "-01";
  render();
  $("grid").classList.remove("fade");
  void $("grid").offsetWidth;
  $("grid").classList.add("fade");
}
