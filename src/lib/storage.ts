import type {
  MissedGraceMinutes,
  Settings,
  StudyDay,
  StudyDifficulty,
  StudyFollowUpMinutes,
  StudyItem,
  StudyLeadMinutes,
  Task,
  Timetable,
} from '../types';
import {
  MINUTE_MS,
  addDays,
  atTime,
  isValidDateInput,
  isValidTimeInput,
  startOfDay,
  toDateInputValue,
} from './date';
import {
  STUDY_DEFAULT_TIME,
  STUDY_DIFFICULTIES,
  STUDY_FOLLOW_UP_OPTIONS,
  STUDY_LEAD_OPTIONS,
  STUDY_MAX_DAYS,
  STUDY_MAX_TOPICS,
  generateTimetable,
} from './study';
import { MISSED_GRACE_OPTIONS } from './tasks';

const TASKS_KEY = 'todopro.tasks.v1';
const SETTINGS_KEY = 'todopro.settings.v1';
const TIMETABLES_KEY = 'todopro.timetables.v1';

export const DEFAULT_SETTINGS: Settings = {
  name: 'Sneha',
  notificationsEnabled: false,
  missedGraceMinutes: 1,
  studyLeadMinutes: 10,
  studyFollowUpMinutes: 30,
};

export const SAMPLE_REMINDER = {
  title: 'Task Reminder!',
  taskTitle: 'Complete MERN project',
  message: "It's time! Don't forget to finish it.",
};

export function makeId(prefix = 'task'): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to the timestamp-based id.
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createSeedTasks(now: number): Task[] {
  const workoutCompletedAt = Math.max(startOfDay(now), now - 20 * MINUTE_MS);
  return [
    {
      id: 'sample-mern',
      title: 'Complete MERN project',
      completed: false,
      createdAt: now - 5_000,
      completedAt: null,
      dueAt: atTime(now, 19, 0),
      reminderEnabled: true,
      remindedDueAt: null,
      missedNotifiedDueAt: null,
    },
    {
      id: 'sample-dsa',
      title: 'Study for DSA',
      completed: false,
      createdAt: now - 4_000,
      completedAt: null,
      dueAt: atTime(now, 21, 0),
      reminderEnabled: true,
      remindedDueAt: null,
      missedNotifiedDueAt: null,
    },
    {
      id: 'sample-book',
      title: 'Read a book',
      completed: false,
      createdAt: now - 3_000,
      completedAt: null,
      dueAt: atTime(addDays(now, 1), 8, 0),
      reminderEnabled: false,
      remindedDueAt: null,
      missedNotifiedDueAt: null,
    },
    {
      id: 'sample-workout',
      title: 'Workout',
      completed: true,
      createdAt: now - 2_000,
      completedAt: workoutCompletedAt,
      dueAt: null,
      reminderEnabled: false,
      remindedDueAt: null,
      missedNotifiedDueAt: null,
    },
  ];
}

/**
 * The starter plan mirrors the classic example: 9 topics + revision over 5
 * days at Interview Level (2 items per day) with an extra buffer day.
 */
export function createSeedTimetable(now: number): Timetable {
  return generateTimetable(
    {
      title: 'Frontend Interview Sprint',
      topics: [
        'React Basics',
        'Components',
        'Hooks',
        'State Management',
        'Routing',
        'API Integration',
        'Performance',
        'System Design',
        'DSA',
      ],
      days: 5,
      difficulty: 'interview',
      startDate: toDateInputValue(now),
      studyTime: STUDY_DEFAULT_TIME,
      bufferDay: true,
      revisionMode: true,
    },
    now,
    { id: 'sample-frontend-sprint', createdAt: now },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function normalizeTask(raw: unknown): Task | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.title !== 'string') return null;
  const title = raw.title.trim();
  if (!title) return null;

  const completed = raw.completed === true;
  const dueAt = numberOrNull(raw.dueAt);
  return {
    id: raw.id,
    title,
    completed,
    createdAt: numberOrNull(raw.createdAt) ?? Date.now(),
    completedAt: completed ? numberOrNull(raw.completedAt) : null,
    dueAt,
    reminderEnabled: dueAt !== null && raw.reminderEnabled === true,
    remindedDueAt: numberOrNull(raw.remindedDueAt),
    missedNotifiedDueAt: numberOrNull(raw.missedNotifiedDueAt),
  };
}

function normalizeSettings(raw: unknown): Settings {
  if (!isRecord(raw)) return { ...DEFAULT_SETTINGS };
  const rawName = typeof raw.name === 'string' ? raw.name.trim().slice(0, 24) : '';
  const rawGrace = raw.missedGraceMinutes;
  const missedGraceMinutes = MISSED_GRACE_OPTIONS.includes(rawGrace as MissedGraceMinutes)
    ? (rawGrace as MissedGraceMinutes)
    : DEFAULT_SETTINGS.missedGraceMinutes;
  const rawLead = raw.studyLeadMinutes;
  const studyLeadMinutes = STUDY_LEAD_OPTIONS.includes(rawLead as StudyLeadMinutes)
    ? (rawLead as StudyLeadMinutes)
    : DEFAULT_SETTINGS.studyLeadMinutes;
  const rawFollowUp = raw.studyFollowUpMinutes;
  const studyFollowUpMinutes = STUDY_FOLLOW_UP_OPTIONS.includes(rawFollowUp as StudyFollowUpMinutes)
    ? (rawFollowUp as StudyFollowUpMinutes)
    : DEFAULT_SETTINGS.studyFollowUpMinutes;

  return {
    name: rawName || DEFAULT_SETTINGS.name,
    notificationsEnabled: raw.notificationsEnabled === true,
    missedGraceMinutes,
    studyLeadMinutes,
    studyFollowUpMinutes,
  };
}

function normalizeStudyItem(raw: unknown): StudyItem | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.title !== 'string') return null;
  const title = raw.title.trim();
  if (!title) return null;
  const status = raw.status === 'completed' ? 'completed' : 'pending';
  return {
    id: raw.id,
    title: title.slice(0, 120),
    kind: raw.kind === 'revision' ? 'revision' : 'topic',
    status,
    completedAt: status === 'completed' ? numberOrNull(raw.completedAt) : null,
    carriedFromDay: numberOrNull(raw.carriedFromDay),
    timesMoved: Math.max(0, Math.floor(numberOrNull(raw.timesMoved) ?? 0)),
  };
}

function normalizeStudyDay(raw: unknown): StudyDay | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string') return null;
  const dayNumber = Math.floor(numberOrNull(raw.dayNumber) ?? 0);
  if (dayNumber < 1) return null;
  if (typeof raw.date !== 'string' || !isValidDateInput(raw.date)) return null;
  if (!Array.isArray(raw.items)) return null;
  const items = raw.items
    .map((item) => normalizeStudyItem(item))
    .filter((item): item is StudyItem => item !== null);
  const movedOut: StudyDay['movedOut'] = [];
  if (Array.isArray(raw.movedOut)) {
    for (const entry of raw.movedOut) {
      if (!isRecord(entry)) continue;
      if (typeof entry.itemId !== 'string' || typeof entry.title !== 'string') continue;
      movedOut.push({
        itemId: entry.itemId,
        title: entry.title.slice(0, 120),
        toDayNumber: Math.max(0, Math.floor(numberOrNull(entry.toDayNumber) ?? 0)),
      });
    }
  }
  return {
    id: raw.id,
    dayNumber,
    date: raw.date,
    kind: raw.kind === 'buffer' ? 'buffer' : 'study',
    wasBuffer: raw.wasBuffer === true,
    items,
    movedOut,
    note: stringOrNull(raw.note),
    beforeNotifiedAt: numberOrNull(raw.beforeNotifiedAt),
    afterNotifiedAt: numberOrNull(raw.afterNotifiedAt),
  };
}

function normalizeTimetable(raw: unknown): Timetable | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 80) : '';
  if (!title) return null;
  if (!Array.isArray(raw.topics) || raw.topics.length === 0) return null;
  const topics: string[] = [];
  for (const topic of raw.topics) {
    if (typeof topic !== 'string') continue;
    const cleaned = topic.trim().slice(0, 120);
    if (cleaned) topics.push(cleaned);
  }
  if (topics.length === 0) return null;
  if (!Array.isArray(raw.days) || raw.days.length === 0) return null;
  const seenDayIds = new Set<string>();
  const days: StudyDay[] = [];
  for (const entry of raw.days) {
    const day = normalizeStudyDay(entry);
    if (day && !seenDayIds.has(day.id)) {
      seenDayIds.add(day.id);
      days.push(day);
    }
  }
  if (days.length === 0) return null;
  days.sort((a, b) => a.dayNumber - b.dayNumber);

  const rawDays = Math.floor(numberOrNull(raw.requestedDays) ?? 1);
  const requestedDays = Math.min(STUDY_MAX_DAYS, Math.max(1, rawDays));
  const difficulty = STUDY_DIFFICULTIES.includes(raw.difficulty as StudyDifficulty)
    ? (raw.difficulty as StudyDifficulty)
    : 'simple';
  const startDate =
    typeof raw.startDate === 'string' && isValidDateInput(raw.startDate)
      ? raw.startDate
      : days[0].date;
  const studyTime =
    typeof raw.studyTime === 'string' && isValidTimeInput(raw.studyTime)
      ? raw.studyTime
      : STUDY_DEFAULT_TIME;
  const createdAt = numberOrNull(raw.createdAt) ?? Date.now();
  const updatedAt = numberOrNull(raw.updatedAt) ?? createdAt;

  return {
    id: raw.id,
    title,
    topics: topics.slice(0, STUDY_MAX_TOPICS),
    requestedDays,
    difficulty,
    startDate,
    studyTime,
    bufferDay: raw.bufferDay === true,
    revisionMode: raw.revisionMode === true,
    days,
    createdAt,
    updatedAt,
  };
}

export interface InitialState {
  tasks: Task[];
  timetables: Timetable[];
  settings: Settings;
  isFresh: boolean;
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseStoredArray(key: string): unknown[] | null {
  const raw = readStorage(key);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function loadInitialState(): InitialState {
  if (typeof window === 'undefined') {
    const now = Date.now();
    return {
      tasks: createSeedTasks(now),
      timetables: [createSeedTimetable(now)],
      settings: { ...DEFAULT_SETTINGS },
      isFresh: true,
    };
  }

  const now = Date.now();
  const rawSettings = readStorage(SETTINGS_KEY);

  // Tasks
  const storedTasks = parseStoredArray(TASKS_KEY);
  const tasksFresh = storedTasks === null;
  let tasks: Task[];
  if (storedTasks === null) {
    tasks = createSeedTasks(now);
  } else if (storedTasks.length === 0 && readStorage(TASKS_KEY) !== '[]') {
    tasks = createSeedTasks(now);
  } else {
    const seen = new Set<string>();
    tasks = [];
    for (const item of storedTasks) {
      const task = normalizeTask(item);
      if (task && !seen.has(task.id)) {
        seen.add(task.id);
        tasks.push(task);
      }
    }
  }

  // Timetables
  const storedTimetables = parseStoredArray(TIMETABLES_KEY);
  let timetables: Timetable[];
  if (storedTimetables === null) {
    timetables = [createSeedTimetable(now)];
  } else if (storedTimetables.length === 0 && readStorage(TIMETABLES_KEY) !== '[]') {
    timetables = [createSeedTimetable(now)];
  } else {
    const seen = new Set<string>();
    timetables = [];
    for (const item of storedTimetables) {
      const timetable = normalizeTimetable(item);
      if (timetable && !seen.has(timetable.id)) {
        seen.add(timetable.id);
        timetables.push(timetable);
      }
    }
  }

  let settings: Settings = { ...DEFAULT_SETTINGS };
  if (rawSettings !== null) {
    try {
      settings = normalizeSettings(JSON.parse(rawSettings));
    } catch {
      settings = { ...DEFAULT_SETTINGS };
    }
  }

  return { tasks, timetables, settings, isFresh: tasksFresh };
}

export function saveTasks(tasks: Task[]): void {
  try {
    window.localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Storage can be unavailable in private windows; the app still works in memory.
  }
}

export function saveTimetables(timetables: Timetable[]): void {
  try {
    window.localStorage.setItem(TIMETABLES_KEY, JSON.stringify(timetables));
  } catch {
    // Ignore storage errors.
  }
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors.
  }
}
