import { describe, expect, it } from 'vitest';
import type { Task } from '../types';
import { evaluateReminders, isTaskDueNow, isTaskMissed } from './reminders';

const MIN = 60_000;
const T0 = new Date(2026, 11, 23, 18, 0, 0, 0).getTime();

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Write tests',
    completed: false,
    createdAt: T0 - 60_000,
    completedAt: null,
    dueAt: T0,
    reminderEnabled: true,
    remindedDueAt: null,
    missedNotifiedDueAt: null,
    ...overrides,
  };
}

function applyPatches(tasks: Task[], updates: ReturnType<typeof evaluateReminders>['updates']) {
  return tasks.map((task) => {
    const update = updates.find((item) => item.id === task.id);
    return update ? { ...task, ...update.patch } : task;
  });
}

describe('evaluateReminders', () => {
  it('ignores tasks that are not due yet', () => {
    const tasks = [makeTask({ dueAt: T0 + MIN })];
    const result = evaluateReminders(tasks, T0, MIN);
    expect(result.alerts).toEqual([]);
    expect(result.updates).toEqual([]);
  });

  it('ignores completed tasks, disabled reminders and tasks without a due date', () => {
    const tasks = [
      makeTask({ id: 'done', completed: true, completedAt: T0 }),
      makeTask({ id: 'muted', reminderEnabled: false }),
      makeTask({ id: 'nodate', dueAt: null }),
    ];
    const result = evaluateReminders(tasks, T0 + 5 * MIN, MIN);
    expect(result.alerts).toEqual([]);
    expect(result.updates).toEqual([]);
  });

  it('fires a single reminder when the due time arrives', () => {
    const tasks = [makeTask()];
    const first = evaluateReminders(tasks, T0, MIN);
    expect(first.alerts).toEqual([{ taskId: 'task-1', type: 'reminder', dueAt: T0 }]);
    expect(first.updates).toEqual([{ id: 'task-1', patch: { remindedDueAt: T0 } }]);

    const after = applyPatches(tasks, first.updates);
    expect(evaluateReminders(after, T0 + 1000, MIN).alerts).toEqual([]);
    expect(evaluateReminders(after, T0 + MIN - 1, MIN).alerts).toEqual([]);
  });

  it('fires one missed alert once the grace period passes', () => {
    const tasks = [makeTask()];
    const reminder = evaluateReminders(tasks, T0, MIN);
    let current = applyPatches(tasks, reminder.updates);

    const missed = evaluateReminders(current, T0 + MIN, MIN);
    expect(missed.alerts).toEqual([{ taskId: 'task-1', type: 'missed', dueAt: T0 }]);
    expect(missed.updates).toEqual([
      { id: 'task-1', patch: { missedNotifiedDueAt: T0, remindedDueAt: T0 } },
    ]);

    current = applyPatches(current, missed.updates);
    expect(evaluateReminders(current, T0 + 60 * MIN, MIN).alerts).toEqual([]);
  });

  it('produces only a missed alert when the app opens long after the due time', () => {
    const tasks = [makeTask()];
    const result = evaluateReminders(tasks, T0 + 30 * MIN, MIN);
    expect(result.alerts).toEqual([{ taskId: 'task-1', type: 'missed', dueAt: T0 }]);
    expect(result.updates).toEqual([
      { id: 'task-1', patch: { missedNotifiedDueAt: T0, remindedDueAt: T0 } },
    ]);
  });

  it('re-arms when a task is rescheduled to a new due time', () => {
    const tasks = [makeTask()];
    const missed = evaluateReminders(tasks, T0 + 30 * MIN, MIN);
    let current = applyPatches(tasks, missed.updates);

    const newDue = T0 + 60 * MIN;
    current = current.map((task) => ({ ...task, dueAt: newDue }));

    // Old milestones ("T0") must not satisfy the new due time.
    const again = evaluateReminders(current, newDue, MIN);
    expect(again.alerts).toEqual([{ taskId: 'task-1', type: 'reminder', dueAt: newDue }]);

    current = applyPatches(current, again.updates);
    const missedAgain = evaluateReminders(current, newDue + MIN, MIN);
    expect(missedAgain.alerts).toEqual([
      { taskId: 'task-1', type: 'missed', dueAt: newDue },
    ]);
  });

  it('does not re-fire a reminder that was already delivered when dueAt is unchanged', () => {
    const tasks = [makeTask({ remindedDueAt: T0 })];
    expect(evaluateReminders(tasks, T0 + 1000, MIN).alerts).toEqual([]);
  });

  it('sorts alerts by due time across tasks', () => {
    const tasks = [
      makeTask({ id: 'late', dueAt: T0 + 5 * MIN }),
      makeTask({ id: 'early', dueAt: T0 }),
    ];
    const result = evaluateReminders(tasks, T0 + 10 * MIN, MIN);
    expect(result.alerts.map((alert) => alert.taskId)).toEqual(['early', 'late']);
    expect(result.alerts.every((alert) => alert.type === 'missed')).toBe(true);
  });

  it('respects a longer grace period', () => {
    const tasks = [makeTask({ remindedDueAt: T0 })];
    const atFiveMinutes = T0 + 5 * MIN;
    expect(evaluateReminders(tasks, atFiveMinutes, 15 * MIN).alerts).toEqual([]);
    const atFifteenMinutes = T0 + 15 * MIN;
    expect(evaluateReminders(tasks, atFifteenMinutes, 15 * MIN).alerts).toEqual([
      { taskId: 'task-1', type: 'missed', dueAt: T0 },
    ]);
  });
});

describe('task status helpers', () => {
  const grace = 5 * MIN;

  it('marks a task as due now inside the grace window', () => {
    const task = makeTask({ dueAt: T0 });
    expect(isTaskDueNow(task, T0 - 1, grace)).toBe(false);
    expect(isTaskDueNow(task, T0, grace)).toBe(true);
    expect(isTaskDueNow(task, T0 + grace - 1, grace)).toBe(true);
    expect(isTaskDueNow(task, T0 + grace, grace)).toBe(false);
  });

  it('marks a task as missed from the end of the grace window', () => {
    const task = makeTask({ dueAt: T0 });
    expect(isTaskMissed(task, T0 - 1, grace)).toBe(false);
    expect(isTaskMissed(task, T0, grace)).toBe(false);
    expect(isTaskMissed(task, T0 + grace - 1, grace)).toBe(false);
    expect(isTaskMissed(task, T0 + grace, grace)).toBe(true);
  });

  it('never flags completed or undated tasks', () => {
    const completed = makeTask({ completed: true, completedAt: T0 });
    const undated = makeTask({ dueAt: null });
    expect(isTaskDueNow(completed, T0, grace)).toBe(false);
    expect(isTaskMissed(completed, T0 + 60 * MIN, grace)).toBe(false);
    expect(isTaskDueNow(undated, T0, grace)).toBe(false);
    expect(isTaskMissed(undated, T0 + 60 * MIN, grace)).toBe(false);
  });
});
