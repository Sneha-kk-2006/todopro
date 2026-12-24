import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSeedTasks,
  createSeedTimetable,
  loadInitialState,
  saveSettings,
  saveTasks,
  saveTimetables,
} from './storage';

const NOW = new Date(2026, 11, 23, 18, 30, 0, 0).getTime();
const TASKS_KEY = 'todopro.tasks.v1';
const SETTINGS_KEY = 'todopro.settings.v1';
const TIMETABLES_KEY = 'todopro.timetables.v1';

const DEFAULT_SETTINGS = {
  name: 'Sneha',
  notificationsEnabled: false,
  missedGraceMinutes: 1,
  studyLeadMinutes: 10,
  studyFollowUpMinutes: 30,
};

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

function stubWindow(storage: ReturnType<typeof createMemoryStorage>) {
  vi.stubGlobal('window', { localStorage: storage });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('createSeedTasks', () => {
  it('builds the four sample tasks with the expected schedule', () => {
    const tasks = createSeedTasks(NOW);
    expect(tasks.map((task) => task.title)).toEqual([
      'Complete MERN project',
      'Study for DSA',
      'Read a book',
      'Workout',
    ]);

    const [mern, dsa, book, workout] = tasks;
    expect(mern.dueAt).toBe(new Date(2026, 11, 23, 19, 0, 0, 0).getTime());
    expect(mern.reminderEnabled).toBe(true);
    expect(dsa.dueAt).toBe(new Date(2026, 11, 23, 21, 0, 0, 0).getTime());
    expect(dsa.reminderEnabled).toBe(true);
    expect(book.dueAt).toBe(new Date(2026, 11, 24, 8, 0, 0, 0).getTime());
    expect(book.reminderEnabled).toBe(false);
    expect(workout.completed).toBe(true);
    expect(workout.completedAt).toBe(NOW - 20 * 60_000);
    expect(workout.dueAt).toBeNull();
    expect(tasks.every((task) => task.remindedDueAt === null)).toBe(true);
    expect(tasks.every((task) => task.missedNotifiedDueAt === null)).toBe(true);
  });

  it('keeps the completed time inside today when the app opens just after midnight', () => {
    const justAfterMidnight = new Date(2026, 11, 23, 0, 5, 0, 0).getTime();
    const workout = createSeedTasks(justAfterMidnight)[3];
    expect(workout.completedAt).toBe(new Date(2026, 11, 23, 0, 0, 0, 0).getTime());
  });
});

describe('createSeedTimetable', () => {
  it('builds the sample 5-day interview sprint with a buffer day', () => {
    const plan = createSeedTimetable(NOW);
    expect(plan.days).toHaveLength(6);
    expect(plan.days.map((day) => day.kind)).toEqual([
      'study',
      'study',
      'study',
      'study',
      'study',
      'buffer',
    ]);
    expect(plan.days[0].items.map((item) => item.title)).toEqual(['React Basics', 'Components']);
    expect(plan.days[4].items.map((item) => item.title)).toEqual(['DSA', 'Revision']);
    expect(plan.days[5].note).toBe('Extra buffer day');
    expect(plan.days[5].date).toBe('2026-12-28');
  });
});

describe('local storage persistence', () => {
  it('seeds a fresh install when storage is empty', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const storage = createMemoryStorage();
    stubWindow(storage);

    const state = loadInitialState();
    expect(state.isFresh).toBe(true);
    expect(state.tasks).toHaveLength(4);
    expect(state.timetables).toHaveLength(1);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('restores saved tasks, timetables and settings without reseeding', () => {
    const tasks = createSeedTasks(NOW).slice(0, 2);
    const timetables = [createSeedTimetable(NOW)];
    const settings = {
      name: 'Aarav',
      notificationsEnabled: true,
      missedGraceMinutes: 15,
      studyLeadMinutes: 5,
      studyFollowUpMinutes: 45,
    };
    const storage = createMemoryStorage({
      [TASKS_KEY]: JSON.stringify(tasks),
      [TIMETABLES_KEY]: JSON.stringify(timetables),
      [SETTINGS_KEY]: JSON.stringify(settings),
    });
    stubWindow(storage);

    const state = loadInitialState();
    expect(state.isFresh).toBe(false);
    expect(state.tasks).toEqual(tasks);
    expect(state.timetables).toEqual(timetables);
    expect(state.settings).toEqual(settings);
  });

  it('keeps an intentionally empty timetable list', () => {
    const storage = createMemoryStorage({
      [TASKS_KEY]: JSON.stringify([]),
      [TIMETABLES_KEY]: JSON.stringify([]),
      [SETTINGS_KEY]: JSON.stringify(DEFAULT_SETTINGS),
    });
    stubWindow(storage);

    const state = loadInitialState();
    expect(state.tasks).toEqual([]);
    expect(state.timetables).toEqual([]);
  });

  it('migrates older settings by filling in study reminder defaults', () => {
    const storage = createMemoryStorage({
      [TASKS_KEY]: JSON.stringify([]),
      [TIMETABLES_KEY]: JSON.stringify([]),
      [SETTINGS_KEY]: JSON.stringify({
        name: 'Mira',
        notificationsEnabled: true,
        missedGraceMinutes: 5,
      }),
    });
    stubWindow(storage);

    const state = loadInitialState();
    expect(state.settings).toEqual({
      name: 'Mira',
      notificationsEnabled: true,
      missedGraceMinutes: 5,
      studyLeadMinutes: 10,
      studyFollowUpMinutes: 30,
    });
  });

  it('sanitises corrupt values and drops malformed tasks', () => {
    const valid = createSeedTasks(NOW)[0];
    const storage = createMemoryStorage({
      [TIMETABLES_KEY]: JSON.stringify([]),
      [TASKS_KEY]: JSON.stringify([
        valid,
        valid,
        null,
        { id: 'no-title' },
        { id: 'blank', title: '   ', completed: false },
        { id: 'fixed', title: '  Clean me  ', completed: true, dueAt: null, reminderEnabled: true },
      ]),
      [SETTINGS_KEY]: JSON.stringify({ name: '   ', notificationsEnabled: 'yes', missedGraceMinutes: 99 }),
    });
    stubWindow(storage);

    const state = loadInitialState();
    expect(state.isFresh).toBe(false);
    expect(state.tasks.map((task) => task.id)).toEqual([valid.id, 'fixed']);
    expect(state.tasks[1].title).toBe('Clean me');
    expect(state.tasks[1].reminderEnabled).toBe(false);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('drops malformed timetables and repairs partial ones', () => {
    const plan = createSeedTimetable(NOW);
    const storage = createMemoryStorage({
      [TASKS_KEY]: JSON.stringify([]),
      [TIMETABLES_KEY]: JSON.stringify([
        null,
        { id: 'bad', title: 'No days', topics: ['A'], days: [] },
        {
          ...plan,
          id: 'repaired',
          difficulty: 'impossible',
          studyTime: '99:99',
          requestedDays: 999,
        },
        plan,
      ]),
      [SETTINGS_KEY]: JSON.stringify(DEFAULT_SETTINGS),
    });
    stubWindow(storage);

    const state = loadInitialState();
    expect(state.timetables).toHaveLength(2);
    expect(state.timetables[0].id).toBe('repaired');
    expect(state.timetables[0].difficulty).toBe('simple');
    expect(state.timetables[0].studyTime).toBe('19:00');
    expect(state.timetables[0].requestedDays).toBe(60);
    expect(state.timetables[1].id).toBe(plan.id);
  });

  it('falls back to the seed lists when stored JSON is broken', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const storage = createMemoryStorage({
      [TASKS_KEY]: '{not json',
      [TIMETABLES_KEY]: 'oops',
      [SETTINGS_KEY]: 'oops',
    });
    stubWindow(storage);

    const state = loadInitialState();
    expect(state.tasks.map((task) => task.title)).toContain('Complete MERN project');
    expect(state.timetables).toHaveLength(1);
    expect(state.timetables[0].title).toBe('Frontend Interview Sprint');
    expect(state.settings.name).toBe('Sneha');
  });

  it('saves tasks, timetables and settings', () => {
    const storage = createMemoryStorage();
    stubWindow(storage);
    const tasks = createSeedTasks(NOW).slice(0, 1);
    const timetables = [createSeedTimetable(NOW)];
    saveTasks(tasks);
    saveTimetables(timetables);
    saveSettings({
      name: 'Mira',
      notificationsEnabled: true,
      missedGraceMinutes: 30,
      studyLeadMinutes: 30,
      studyFollowUpMinutes: 60,
    });
    expect(JSON.parse(storage.store.get(TASKS_KEY) as string)).toEqual(tasks);
    expect(JSON.parse(storage.store.get(TIMETABLES_KEY) as string)).toEqual(timetables);
    expect(JSON.parse(storage.store.get(SETTINGS_KEY) as string)).toEqual({
      name: 'Mira',
      notificationsEnabled: true,
      missedGraceMinutes: 30,
      studyLeadMinutes: 30,
      studyFollowUpMinutes: 60,
    });
  });
});
