import { describe, expect, it } from 'vitest';
import type { Task } from '../types';
import {
  computeStreak,
  filterTasks,
  getFilterCounts,
  getProgressStats,
  matchesFilter,
  sortTasks,
} from './tasks';
import { createSeedTasks } from './storage';

const MIN = 60_000;

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task',
    title: 'Task',
    completed: false,
    createdAt: 0,
    completedAt: null,
    dueAt: null,
    reminderEnabled: false,
    remindedDueAt: null,
    missedNotifiedDueAt: null,
    ...overrides,
  };
}

/** Wednesday, 23 Dec 2026, 18:30 local time. */
const NOW = new Date(2026, 11, 23, 18, 30, 0, 0).getTime();
const at = (day: number, hours: number, minutes = 0) =>
  new Date(2026, 11, day, hours, minutes, 0, 0).getTime();

describe('filters and counts', () => {
  const seed = createSeedTasks(NOW);

  it('shows the expected counts for the seeded tasks before 7 PM', () => {
    expect(getFilterCounts(seed, NOW)).toEqual({
      all: 4,
      today: 2,
      upcoming: 1,
      completed: 1,
    });
  });

  it('filters today, upcoming and completed lists', () => {
    expect(filterTasks(seed, 'all', NOW).map((task) => task.title)).toEqual([
      'Complete MERN project',
      'Study for DSA',
      'Read a book',
      'Workout',
    ]);
    expect(filterTasks(seed, 'today', NOW).map((task) => task.title)).toEqual([
      'Complete MERN project',
      'Study for DSA',
    ]);
    expect(filterTasks(seed, 'upcoming', NOW).map((task) => task.title)).toEqual([
      'Read a book',
    ]);
    expect(filterTasks(seed, 'completed', NOW).map((task) => task.title)).toEqual([
      'Workout',
    ]);
  });

  it('keeps overdue incomplete tasks from previous days under Today', () => {
    const yesterday = makeTask({ id: 'yesterday', dueAt: at(22, 10), title: 'Yesterday' });
    const yesterdayDone = makeTask({
      id: 'yesterday-done',
      dueAt: at(22, 10),
      completed: true,
      completedAt: at(22, 11),
    });
    expect(matchesFilter(yesterday, 'today', NOW)).toBe(true);
    expect(matchesFilter(yesterday, 'upcoming', NOW)).toBe(false);
    expect(matchesFilter(yesterdayDone, 'today', NOW)).toBe(false);
    expect(matchesFilter(yesterdayDone, 'completed', NOW)).toBe(true);
  });

  it('treats late today and undated tasks correctly', () => {
    const laterToday = makeTask({ id: 'later', dueAt: at(23, 23, 30) });
    const undated = makeTask({ id: 'undated' });
    const undatedDone = makeTask({ id: 'undated-done', completed: true, completedAt: NOW });
    expect(matchesFilter(laterToday, 'today', NOW)).toBe(true);
    expect(matchesFilter(laterToday, 'upcoming', NOW)).toBe(false);
    expect(matchesFilter(undated, 'today', NOW)).toBe(false);
    expect(matchesFilter(undated, 'upcoming', NOW)).toBe(false);
    expect(matchesFilter(undated, 'all', NOW)).toBe(true);
    expect(matchesFilter(undatedDone, 'completed', NOW)).toBe(true);
  });
});

describe('sortTasks', () => {
  it('orders active tasks by due time (undated last) and completed tasks at the end', () => {
    const late = makeTask({ id: 'late', dueAt: at(24, 9), createdAt: 1 });
    const undated = makeTask({ id: 'undated', createdAt: 2 });
    const early = makeTask({ id: 'early', dueAt: at(23, 20), createdAt: 3 });
    const completedOld = makeTask({
      id: 'completed-old',
      completed: true,
      completedAt: at(22, 9),
      dueAt: at(22, 8),
    });
    const completedNew = makeTask({
      id: 'completed-new',
      completed: true,
      completedAt: at(23, 9),
      dueAt: at(23, 8),
    });

    const sorted = sortTasks([late, completedOld, undated, early, completedNew]);
    expect(sorted.map((task) => task.id)).toEqual([
      'early',
      'late',
      'undated',
      'completed-new',
      'completed-old',
    ]);
  });

  it('breaks due-time ties with creation time', () => {
    const newer = makeTask({ id: 'newer', dueAt: at(24, 9), createdAt: 20 });
    const older = makeTask({ id: 'older', dueAt: at(24, 9), createdAt: 10 });
    expect(sortTasks([newer, older]).map((task) => task.id)).toEqual(['older', 'newer']);
  });
});

describe('getProgressStats', () => {
  it('reports completion, missed tasks and the next task', () => {
    const tasks = createSeedTasks(NOW);
    const stats = getProgressStats(tasks, NOW, 1);

    expect(stats.total).toBe(4);
    expect(stats.completed).toBe(1);
    expect(stats.active).toBe(3);
    expect(stats.completionRate).toBe(25);
    expect(stats.missedCount).toBe(0);
    expect(stats.nextTask?.title).toBe('Complete MERN project');
    expect(stats.dueTodayCount).toBe(2);
    expect(stats.doneToday).toBe(1);
    expect(stats.todayTotal).toBe(3);
    expect(stats.todayRate).toBe(33);
    expect(stats.weekly).toHaveLength(7);
    expect(stats.weekly[6].isToday).toBe(true);
    expect(stats.weekly[6].count).toBe(1);
    expect(stats.weekCompleted).toBe(1);
    expect(stats.streak).toBe(1);
    expect(stats.insight).toContain('Complete MERN project');
  });

  it('flags missed tasks once the grace period has passed', () => {
    const tasks = createSeedTasks(NOW);
    const afterGrace = at(23, 19, 1);
    const stats = getProgressStats(tasks, afterGrace, 1);

    expect(stats.missedCount).toBe(1);
    expect(stats.missedTasks.map((task) => task.title)).toEqual(['Complete MERN project']);
    expect(stats.nextTask?.title).toBe('Study for DSA');
    expect(stats.insight).toContain('1 missed task needs attention');
  });

  it('counts tasks that are within their grace period as due now', () => {
    const tasks = createSeedTasks(NOW);
    const justAfterDue = at(23, 19, 0) + 20_000;
    const stats = getProgressStats(tasks, justAfterDue, 1);
    expect(stats.missedCount).toBe(0);
    expect(stats.dueNowCount).toBe(1);
  });

  it('handles an empty list', () => {
    const stats = getProgressStats([], NOW, 1);
    expect(stats.total).toBe(0);
    expect(stats.completionRate).toBe(0);
    expect(stats.todayRate).toBe(0);
    expect(stats.nextTask).toBeNull();
    expect(stats.insight).toBe('Add your first task to start tracking your progress.');
  });

  it('celebrates when every task is complete', () => {
    const tasks = [makeTask({ id: 'a', completed: true, completedAt: NOW })];
    const stats = getProgressStats(tasks, NOW, 1);
    expect(stats.completionRate).toBe(100);
    expect(stats.insight).toContain('Everything is done');
  });
});

describe('computeStreak', () => {
  it('counts consecutive days ending today', () => {
    const tasks = [
      makeTask({ id: 'a', completed: true, completedAt: at(23, 9) }),
      makeTask({ id: 'b', completed: true, completedAt: at(22, 9) }),
      makeTask({ id: 'c', completed: true, completedAt: at(21, 9) }),
    ];
    expect(computeStreak(tasks, NOW)).toBe(3);
  });

  it('still counts a streak that ended yesterday', () => {
    const tasks = [
      makeTask({ id: 'a', completed: true, completedAt: at(22, 9) }),
      makeTask({ id: 'b', completed: true, completedAt: at(21, 9) }),
    ];
    expect(computeStreak(tasks, NOW)).toBe(2);
  });

  it('breaks on a gap day', () => {
    const tasks = [
      makeTask({ id: 'a', completed: true, completedAt: at(23, 9) }),
      makeTask({ id: 'b', completed: true, completedAt: at(21, 9) }),
    ];
    expect(computeStreak(tasks, NOW)).toBe(1);
  });

  it('returns zero with no completed tasks or only stale ones', () => {
    expect(computeStreak([], NOW)).toBe(0);
    const stale = makeTask({ id: 'old', completed: true, completedAt: at(20, 9) });
    expect(computeStreak([stale], NOW)).toBe(0);
  });
});

describe('weekly activity', () => {
  it('buckets completions into the right local day', () => {
    const tasks = [
      makeTask({ id: 'today', title: 'Today', completed: true, completedAt: NOW - MIN }),
      makeTask({ id: 'two-days', title: 'Two days', completed: true, completedAt: at(21, 12) }),
      makeTask({ id: 'old', title: 'Old', completed: true, completedAt: at(10, 12) }),
    ];
    const stats = getProgressStats(tasks, NOW, 1);
    const counts = stats.weekly.map((day) => day.count);
    expect(counts.reduce((sum, value) => sum + value, 0)).toBe(2);
    expect(counts[6]).toBe(1);
    expect(counts[4]).toBe(1);
    expect(stats.weekly[0].ts).toBe(new Date(2026, 11, 17, 0, 0, 0, 0).getTime());
    expect(stats.weekly[5].isToday).toBe(false);
    expect(stats.weekly[6].isToday).toBe(true);
  });
});
