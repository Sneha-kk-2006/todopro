# TodoPro — Smart Todo + AI Study Timetable Planner

A calm, focused todo and study planner built with **React 19, Vite, and TypeScript**. TodoPro pairs a
clean lavender workspace with gentle task reminders, an automatic study timetable generator,
missed-day recovery, browser notifications, and a progress tracker that shows tasks and study
topics together.

Everything is stored locally in your browser — there is no backend and nothing leaves your device.

## Quick start

```bash
npm install
npm run dev       # start the dev server
npm run build     # type-check and build for production (outputs dist/)
npm run preview   # serve the production build locally
npm test          # run the Vitest suite
```

## Seven pages

| Page | What it does |
| --- | --- |
| **Dashboard** | Today's greeting, task and study stats, today's study sessions, quick task add, today's tasks, and your timetables at a glance. |
| **My Tasks** | The original todo list: All / Today / Upcoming / Completed views, add-task bar with reminder picker, edit, snooze, delete, and reminder toggles. |
| **Create Timetable** | Enter topics (one per line), number of days, difficulty, starting date, daily study time, extra buffer day, and revision mode. A live smart preview shows the day-by-day plan and warns when extra days are needed. |
| **My Timetables** | Day-by-day timeline with checkable topics, revision and carried-topic tags, buffer status, extra-days-required count, and a banner explaining automatic schedule adjustments. |
| **Reminders & Notifications** | Browser notification switch, test reminder buttons, task grace period, study before / after timing, and an upcoming reminder timeline. |
| **Progress Tracker** | Task and study completion rings, 5 summary tiles, 7-day stacked activity chart with streak, missed tasks and auto-adjusted plans, and per-plan progress. |
| **Settings** | Profile name, reminder summary with a shortcut to the reminders page, data actions (clear completed tasks, restore sample tasks), and at-a-glance counts. |

## Smart study timetables

- **Difficulty-aware load** — Simple (Basics) allows up to 4 topics/day, Advanced (Deep Dive) up to 3,
  Interview Level (Interview preparation) up to 2. No day is ever overloaded.
- **Automatic extra days** — If your requested days are too tight for the topics (and revision
  session), TodoPro calculates how many extra days are needed and adds them automatically. The
  preview calls this out before you generate.
- **Revision mode** — Adds a dedicated `Revision` item to the final study day and turns spare days
  into `Practice & revision` sessions. Without revision mode, spare days become flexible catch-up
  days.
- **Extra buffer day** — Appends a buffer day after the last study day. If you fall behind, the
  buffer is converted into a catch-up study day before any extra day is added.
- **Day-by-day example** — 9 topics over 5 Interview Level days with revision mode and buffer:
  Day 1 `React Basics, Components`, Day 2 `Hooks, State Management`, Day 3 `Routing, API Integration`,
  Day 4 `Performance, System Design`, Day 5 `DSA, Revision`, Day 6 `Extra buffer day`.
  Try it from the **Try the example** button on the Create Timetable page.

### Missed-day recovery

Every second (and immediately on load), TodoPro checks past study days for unfinished topics:

1. Unfinished topics on missed or partially completed days move into a FIFO queue and are tagged
   with where they came from (`From Day N`) and how many times they moved.
2. Future and today's study days absorb carried topics first, up to the difficulty's daily capacity;
   their own topics cascade forward if needed.
3. A future buffer day becomes a catch-up study day first; any remaining overflow appends extra
   study days starting on the next available study day.
4. A "Study schedule updated" toast (and browser notification, if enabled) announces how many
   topics moved, which days were affected, whether the buffer was used, and how many extra days
   were required. The My Timetables page shows an adjustment banner and per-day move notes.

Reconciliation is idempotent: reloading or re-checking an already-adjusted timetable never moves
topics twice or sends duplicate notifications.

### Study reminders

Each study day with pending topics can fire once **before** the scheduled study time
(`studyLeadMinutes`, default 10) and once **after** it (`studyFollowUpMinutes`, default 30) if topics
are still open. Milestones are stored per day and keyed to the day's start timestamp so they never
double-fire. Study reminders appear as lavender toasts with an **Open timetable** / **Finish topics**
action, and as browser notifications when enabled.

## Task reminders (original behavior preserved)

Each task stores two milestone timestamps alongside `dueAt`:

- `remindedDueAt` — the due time for which the "it's time" reminder was already sent.
- `missedNotifiedDueAt` — the due time for which the missed follow-up was already sent.

Because milestones are tied to the exact due timestamp, changing a task's due date or time
re-arms its reminders automatically. Toggling a reminder off silently disarms the pending toast.

| Moment | What happens |
| --- | --- |
| `dueAt` | "Task Reminder!" toast fires once, with **Mark done** and **Snooze 10 min**. |
| `dueAt` + grace period (1 minute by default) | If the task is still open, the reminder toast is replaced by "Missed Task Reminder!" with **Mark done** and **Reschedule**. |
| App reopened after `dueAt` + grace | A single "Missed Task Reminder!" toast fires right away. |
| Fresh install with no live alerts | A preview reminder card appears for 16 seconds. Real reminders always take priority. |
| Snooze 10 min | Pushes `dueAt` ten minutes ahead and resets milestones so the reminder fires again. |

At most three toasts are shown at once; hover or focus pauses their auto-dismiss timer. Browser
notifications are optional and can be enabled from the reminder dropdown, Reminders page, or
Settings. The production build must be served over `localhost` or HTTPS for notification permission
to be available.

## Views and ordering

| View | Includes |
| --- | --- |
| **All Tasks** | Everything. Active tasks sort by due time (soonest first, undated last), then by creation time. Completed tasks sit at the bottom, most recently completed first. |
| **Today** | Tasks due today (completed or not) plus unfinished tasks from earlier days. |
| **Upcoming** | Unfinished tasks due after the end of today. |
| **Completed** | Completed tasks, most recently finished first. |

Adding a task while a filter is active switches to All Tasks if the new task wouldn't be visible
in the current view. Personal tasks and study timetable topics stay connected in progress views
but are managed separately.

## Data & persistence

Data lives in `localStorage` under three keys:

- `todopro.tasks.v1` — the task list, including reminder milestones.
- `todopro.timetables.v1` — study plans, days, items, moved-out records, and reminder milestones.
- `todopro.settings.v1` — `{ name, notificationsEnabled, missedGraceMinutes, studyLeadMinutes, studyFollowUpMinutes }`.

A fresh install seeds four sample tasks and the "Frontend Interview Sprint" timetable. Stored data
is validated and normalized on load (missing study settings fall back to defaults); broken JSON or
unavailable storage falls back gracefully so the app keeps working in memory. The reminder preview
is tracked per session with `sessionStorage` (`todopro.previewShown`).

## Project structure

```text
src/
  App.tsx                 App state, 7-page routing, scheduler, toasts, overlays
  main.tsx                React entry point
  types.ts                Shared types
  lib/
    date.ts               Date/time helpers and labels
    id.ts                 Unique ID generation
    reminders.ts          Task reminder state machine (pure, unit-tested)
    study.ts              Timetable generation, prediction, recovery, study reminders
    tasks.ts              Filtering, sorting, progress stats, streak
    storage.ts            Seeds, localStorage load/save, validation
    useOverlay.ts         Shared dialog behavior (focus trap, Escape stack, scroll lock)
    *.test.ts             Vitest unit tests
  components/             Sidebar, DashboardPage, CreateTimetablePage, TimetablesPage,
                          RemindersPage, ProgressPage, SettingsPage, PageHeader, AddTaskBar,
                          TaskItem, ReminderToast, EditTaskModal, ConfirmDialog, EmptyState,
                          Icons, Illustrations
  styles/                 Design tokens and per-area stylesheets (compact + responsive)
public/favicon.svg        App icon
```

## Tech stack

- React 19 + TypeScript (strict)
- Vite
- Vitest for unit tests
- Plus Jakarta Sans via `@fontsource-variable/plus-jakarta-sans` (bundled locally)
- Hand-crafted SVG illustrations and icons; no UI or icon libraries
