import type { MissedGraceMinutes, Task, TaskFilter } from '../types';
import {
  addDays,
  endOfDay,
  isSameDay,
  startOfDay,
  weekdayShort,
} from './date';
import { isTaskMissed } from './reminders';

export const MISSED_GRACE_OPTIONS: MissedGraceMinutes[] = [1, 5, 15, 30];

export const FILTER_LABELS: Record<TaskFilter, string> = {
  all: 'All Tasks',
  today: 'Today',
  upcoming: 'Upcoming',
  completed: 'Completed',
};

export const TAB_LABELS: Record<TaskFilter, string> = {
  all: 'All',
  today: 'Today',
  upcoming: 'Upcoming',
  completed: 'Completed',
};

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;

    if (!a.completed) {
      const aDue = a.dueAt ?? Number.POSITIVE_INFINITY;
      const bDue = b.dueAt ?? Number.POSITIVE_INFINITY;
      if (aDue !== bDue) return aDue - bDue;
      return a.createdAt - b.createdAt;
    }

    return (b.completedAt ?? 0) - (a.completedAt ?? 0);
  });
}

export function matchesFilter(task: Task, filter: TaskFilter, now: number): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'today': {
      if (task.dueAt === null) return false;
      if (isSameDay(task.dueAt, now)) return true;
      // Keep yesterday's unfinished tasks visible until they are dealt with.
      return !task.completed && task.dueAt <= now;
    }
    case 'upcoming':
      return !task.completed && task.dueAt !== null && task.dueAt > endOfDay(now);
    case 'completed':
      return task.completed;
  }
}

export function filterTasks(tasks: Task[], filter: TaskFilter, now: number): Task[] {
  return sortTasks(tasks.filter((task) => matchesFilter(task, filter, now)));
}

export function getFilterCounts(tasks: Task[], now: number): Record<TaskFilter, number> {
  const counts: Record<TaskFilter, number> = {
    all: 0,
    today: 0,
    upcoming: 0,
    completed: 0,
  };
  for (const task of tasks) {
    if (matchesFilter(task, 'all', now)) counts.all += 1;
    if (matchesFilter(task, 'today', now)) counts.today += 1;
    if (matchesFilter(task, 'upcoming', now)) counts.upcoming += 1;
    if (matchesFilter(task, 'completed', now)) counts.completed += 1;
  }
  return counts;
}

export interface WeeklyActivityDay {
  ts: number;
  weekday: string;
  dayNumber: number;
  count: number;
  isToday: boolean;
}

export interface ProgressStats {
  total: number;
  completed: number;
  active: number;
  missedCount: number;
  missedTasks: Task[];
  dueTodayCount: number;
  nextTask: Task | null;
  completionRate: number;
  dueNowCount: number;
  doneToday: number;
  todayTotal: number;
  todayRate: number;
  weekly: WeeklyActivityDay[];
  weekCompleted: number;
  streak: number;
  insight: string;
}

export function computeStreak(tasks: Task[], now: number): number {
  const completedDays = new Set<number>();
  for (const task of tasks) {
    if (task.completed && task.completedAt !== null) {
      completedDays.add(startOfDay(task.completedAt));
    }
  }

  let cursor = startOfDay(now);
  if (!completedDays.has(cursor)) {
    cursor = addDays(cursor, -1);
  }

  let streak = 0;
  while (completedDays.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function getProgressStats(
  tasks: Task[],
  now: number,
  graceMinutes: MissedGraceMinutes,
): ProgressStats {
  const graceMs = graceMinutes * 60_000;
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const active = total - completed;
  const missedTasks = sortTasks(
    tasks.filter((task) => isTaskMissed(task, now, graceMs)),
  );
  const dueNowCount = tasks.filter(
    (task) =>
      !task.completed &&
      task.dueAt !== null &&
      now >= task.dueAt &&
      now < task.dueAt + graceMs,
  ).length;
  const dueTodayCount = tasks.filter(
    (task) => task.dueAt !== null && isSameDay(task.dueAt, now),
  ).length;

  const nextTask =
    sortTasks(
      tasks.filter(
        (task) => !task.completed && task.dueAt !== null && task.dueAt > now,
      ),
    )[0] ?? null;

  const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);

  const todayEnd = endOfDay(now);
  const startToday = startOfDay(now);
  const doneToday = tasks.filter(
    (task) =>
      task.completed &&
      task.completedAt !== null &&
      task.completedAt >= startToday &&
      task.completedAt <= todayEnd,
  ).length;
  const openToday = tasks.filter(
    (task) => !task.completed && task.dueAt !== null && task.dueAt <= todayEnd,
  ).length;
  const todayTotal = doneToday + openToday;
  const todayRate = todayTotal === 0 ? 0 : Math.round((doneToday / todayTotal) * 100);

  const weekly: WeeklyActivityDay[] = [];
  let weekCompleted = 0;
  for (let offset = -6; offset <= 0; offset += 1) {
    const dayStart = startOfDay(addDays(now, offset));
    const dayEnd = startOfDay(addDays(now, offset + 1)) - 1;
    const count = tasks.filter(
      (task) =>
        task.completed &&
        task.completedAt !== null &&
        task.completedAt >= dayStart &&
        task.completedAt <= dayEnd,
    ).length;
    weekCompleted += count;
    weekly.push({
      ts: dayStart,
      weekday: weekdayShort(dayStart).slice(0, 3),
      dayNumber: new Date(dayStart).getDate(),
      count,
      isToday: offset === 0,
    });
  }

  const streak = computeStreak(tasks, now);

  let insight: string;
  if (total === 0) {
    insight = 'Add your first task to start tracking your progress.';
  } else if (active === 0) {
    insight = 'Everything is done. You cleared your list — enjoy the moment!';
  } else if (missedTasks.length > 0) {
    const noun = missedTasks.length === 1 ? 'task needs' : 'tasks need';
    insight = `${missedTasks.length} missed ${noun} attention. Complete or reschedule ${
      missedTasks.length === 1 ? 'it' : 'them'
    } to get back on track.`;
  } else if (nextTask && nextTask.dueAt !== null) {
    insight = `You're ${completionRate}% through your list. Next up: ${nextTask.title}.`;
  } else {
    insight = `${completed} done, ${active} to go. Pick one small task and keep the momentum.`;
  }

  return {
    total,
    completed,
    active,
    missedCount: missedTasks.length,
    missedTasks,
    dueTodayCount,
    nextTask,
    completionRate,
    dueNowCount,
    doneToday,
    todayTotal,
    todayRate,
    weekly,
    weekCompleted,
    streak,
    insight,
  };
}
