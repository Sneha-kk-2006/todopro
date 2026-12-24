import type { Task } from '../types';

export type ReminderAlertType = 'reminder' | 'missed';

export interface ReminderAlert {
  taskId: string;
  type: ReminderAlertType;
  dueAt: number;
}

export interface ReminderTaskPatch {
  id: string;
  patch: Partial<Task>;
}

export interface ReminderEvaluation {
  updates: ReminderTaskPatch[];
  alerts: ReminderAlert[];
}

/**
 * Decides which reminder alerts should fire for the current moment.
 *
 * - When a task reaches its due time, a "reminder" alert fires once.
 * - If it is still incomplete after the grace period, one "missed" alert fires.
 * - Opening the app long after a due time produces a single "missed" alert.
 *
 * Milestones are stored against the exact `dueAt`, so rescheduling a task
 * naturally re-arms its reminders.
 */
export function evaluateReminders(
  tasks: Task[],
  now: number,
  graceMs: number,
): ReminderEvaluation {
  const updates: ReminderTaskPatch[] = [];
  const alerts: ReminderAlert[] = [];

  for (const task of tasks) {
    if (task.completed || !task.reminderEnabled || task.dueAt === null) continue;
    if (now < task.dueAt) continue;

    const overdueBy = now - task.dueAt;

    if (overdueBy >= graceMs) {
      if (task.missedNotifiedDueAt !== task.dueAt) {
        updates.push({
          id: task.id,
          patch: {
            missedNotifiedDueAt: task.dueAt,
            remindedDueAt:
              task.remindedDueAt === task.dueAt ? task.remindedDueAt : task.dueAt,
          },
        });
        alerts.push({ taskId: task.id, type: 'missed', dueAt: task.dueAt });
      }
    } else if (task.remindedDueAt !== task.dueAt) {
      updates.push({
        id: task.id,
        patch: { remindedDueAt: task.dueAt },
      });
      alerts.push({ taskId: task.id, type: 'reminder', dueAt: task.dueAt });
    }
  }

  alerts.sort((a, b) => a.dueAt - b.dueAt || a.taskId.localeCompare(b.taskId));
  return { updates, alerts };
}

/** A task is "due now" once its time has arrived but before the missed grace period ends. */
export function isTaskDueNow(task: Task, now: number, graceMs: number): boolean {
  if (task.completed || task.dueAt === null) return false;
  return now >= task.dueAt && now < task.dueAt + graceMs;
}

/** A task is "missed" when it is still incomplete after its grace period. */
export function isTaskMissed(task: Task, now: number, graceMs: number): boolean {
  if (task.completed || task.dueAt === null) return false;
  return now >= task.dueAt + graceMs;
}
