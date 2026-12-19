// Release 3.1: extensible calendar, local display settings and keyboard navigation.
function prepareCalendarSelection(calendar, index, selected, review) {
  const nextCurrent = Math.max(0, Math.min(index, calendar.length - 1));

  return {
    current: nextCurrent,

    selectedDate: calendar.includes(selected.slice(0, 7))
      ? selected
      : calendar[nextCurrent] + "-01",

    reviewDate: calendar.includes(review.slice(0, 7))
      ? review
      : calendar[nextCurrent] + "-01",
  };
}

function normalizeCalendar() {
  const selection = prepareCalendarSelection(
    keys,
    current,
    selectedDate,
    reviewDate,
  );

  current = selection.current;
  selectedDate = selection.selectedDate;
  reviewDate = selection.reviewDate;

  updateCalendarControls();
}

function updateCalendarControls() {
  const last = months.at(-1);

  const end = iso(new Date(last.getFullYear(), last.getMonth() + 1, 0));

  for (const id of [
    "objectiveDate",
    "journalPicker",
    "reviewDate",
    "timeDate",
    "lifeDate",
  ]) {
    $(id).min = keys[0] + "-01";
    $(id).max = end;
  }

  const a = $("archiveMonth");
  const old = a.value;

  if (a.options.length !== keys.length) {
    a.replaceChildren(
      ...keys.map((k, i) => {
        const o = el("option", "", name(i));

        o.value = k;

        return o;
      }),
    );

    a.value = keys.includes(old) ? old : keys[current];
  }

  const y = $("heatYear");

  const years = [...new Set(keys.map((k) => k.slice(0, 4)))];

  const chosen = y.value;

  if (y.options.length !== years.length) {
    y.replaceChildren(
      ...years.map((k) => {
        const o = el("option", "", k);

        o.value = k;

        return o;
      }),
    );

    y.value = years.includes(chosen) ? chosen : years.at(-1);
  }

  $("calendarRange").textContent = name(0) + " – " + name(keys.length - 1);

  $("extendThrough").min = keys.at(-1);
}
function filterCommands() {
  let q = $("commandSearch").value.toLowerCase();
  $("commandResults").replaceChildren(
    ...commands
      .filter(([n]) => n.toLowerCase().includes(q))
      .map(([n, fn]) =>
        btn(n, () => {
          $("commandDialog").close();
          fn();
        }),
      ),
  );
}
function openCommands() {
  if (document.querySelector("dialog[open]")) return;
  $("commandSearch").value = "";
  filterCommands();
  $("commandDialog").showModal();
  $("commandSearch").focus();
}
$("openCommands").onclick = openCommands;
$("closeCommands").onclick = () => $("commandDialog").close();
$("commandSearch").oninput = filterCommands;
$("commandSearch").onkeydown = (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    $("commandResults").querySelector("button")?.click();
  }
  if (e.key === "ArrowDown") {
    e.preventDefault();
    $("commandResults").querySelector("button")?.focus();
  }
};
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openCommands();
  }
});
function closeWelcome() {
  $("welcomeDialog").close();
  try {
    localStorage.setItem("habit-grid-welcomed", "1");
  } catch {}
}
$("welcomeClose").onclick = closeWelcome;
$("welcomeHabits").onclick = () => {
  closeWelcome();
  showView("habits");
};
$("welcomeSettings").onclick = () => {
  closeWelcome();
  showView("settings");
};
$("showWelcome").onclick = () => $("welcomeDialog").showModal();
try {
  if (
    !localStorage.getItem("habit-grid-welcomed") &&
    !localStorage.getItem(KEY)
  )
    $("welcomeDialog").showModal();
} catch {}
