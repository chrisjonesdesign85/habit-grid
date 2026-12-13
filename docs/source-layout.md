# Ordered source fragments

The original script is split without changing any bytes or execution order. These are not standalone ES modules: they share the original async function scope. Do not load fragments individually or reorder them. `app.js` is now a pointer only. `tools/build.py` is the ordered manifest and assembles the single HTML file. The temporary RC1 checksum test should be removed or updated when intentional JavaScript changes begin.

## Manifest

- `src/js/core/scope-start.js` (original lines 1–3)
- `src/js/security/workspace-crypto.js` (original lines 4–20)
- `src/js/security/startup.js` (original lines 21–23)
- `src/js/core/state-and-habit-metrics.js` (original lines 24–24)
- `src/js/modules/telemetry.js` (original lines 25–29)
- `src/js/modules/habit-matrix.js` (original lines 30–31)
- `src/js/storage/sync.js` (original lines 32–47)
- `src/js/modules/daily-objectives.js` (original lines 48–56)
- `src/js/modules/analytics.js` (original lines 57–63)
- `src/js/modules/focus.js` (original lines 64–66)
- `src/js/modules/journal.js` (original lines 67–126)
- `src/js/ui/navigation.js` (original lines 127–135)
- `src/js/modules/missions.js` (original lines 136–140)
- `src/js/storage/snapshots.js` (original lines 141–148)
- `src/js/security/inactivity.js` (original lines 149–151)
- `src/js/modules/productivity.js` (original lines 152–165)
- `src/js/ui/calendar-and-commands.js` (original lines 166–173)
- `src/js/core/initialize.js` (original lines 174–180)
- `src/js/storage/conflict-and-mission-controls.js` (original lines 181–197)
- `src/js/ui/dashboard-and-backups.js` (original lines 198–221)
- `src/js/ui/archive-and-calendar.js` (original lines 222–224)
- `src/js/modules/tasks.js` (original lines 225–242)
- `src/js/ui/daily-checkin.js` (original lines 243–257)
- `src/js/security/workspace-controls.js` (original lines 258–266)
- `src/js/core/scope-end.js` (original lines 267–267)
