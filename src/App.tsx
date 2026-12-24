import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  EnableNotificationsResult,
  MissedGraceMinutes,
  NotificationPermissionState,
  PageId,
  ReminderToastData,
  Settings,
  StudyFollowUpMinutes,
  StudyLeadMinutes,
  Task,
  TaskFilter,
  Timetable,
} from './types';
import {
  MINUTE_MS,
  formatDateKeyFull,
  formatTime,
  isSameDay,
  toDateInputValue,
} from './lib/date';
import { evaluateReminders } from './lib/reminders';
import {
  TAB_LABELS,
  filterTasks,
  getFilterCounts,
  getProgressStats,
  matchesFilter,
} from './lib/tasks';
import {
  applyStudyReminderUpdates,
  evaluateStudyReminders,
  generateTimetable,
  getDailyCapacity,
  getExtraDaysRequired,
  reconcileTimetables,
  type CreateTimetableInput,
} from './lib/study';
import {
  SAMPLE_REMINDER,
  createSeedTasks,
  loadInitialState,
  makeId,
  saveSettings,
  saveTasks,
  saveTimetables,
} from './lib/storage';
import { AddTaskBar } from './components/AddTaskBar';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CreateTimetablePage } from './components/CreateTimetablePage';
import { DashboardPage } from './components/DashboardPage';
import { EditTaskModal } from './components/EditTaskModal';
import { EmptyState } from './components/EmptyState';
import { ChevronRightIcon, RotateCcwIcon, TrashIcon } from './components/Icons';
import { ProgressPage } from './components/ProgressPage';
import { ReminderToast } from './components/ReminderToast';
import { RemindersPage } from './components/RemindersPage';
import { SettingsPage } from './components/SettingsPage';
import { Sidebar } from './components/Sidebar';
import { TaskItem } from './components/TaskItem';
import { TimetablesPage } from './components/TimetablesPage';

const FILTERS: TaskFilter[] = ['all', 'today', 'upcoming', 'completed'];
const PREVIEW_SESSION_KEY = 'todopro.previewShown';

type ConfirmState =
  | { type: 'delete-task'; task: Task }
  | { type: 'clear-completed' }
  | { type: 'restore-samples' }
  | { type: 'delete-timetable'; timetable: Timetable };

function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

function MiniProgressRing({ percent }: { percent: number }) {
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  return (
    <span className="mini-ring" role="img" aria-label={`${percent}% complete`}>
      <svg viewBox="0 0 42 42" width="42" height="42" aria-hidden="true">
        <circle cx="21" cy="21" r={radius} fill="none" stroke="#ebe7fa" strokeWidth="4.2" />
        <circle
          cx="21"
          cy="21"
          r={radius}
          fill="none"
          stroke="#5f48e0"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
          transform="rotate(-90 21 21)"
          style={{
            transition: 'stroke-dashoffset 0.45s ease',
            opacity: percent === 0 ? 0 : 1,
          }}
        />
      </svg>
      <span className="mini-ring-label">{percent}%</span>
    </span>
  );
}

export default function App() {
  const [initial] = useState(loadInitialState);
  const [tasks, setTasks] = useState<Task[]>(initial.tasks);
  const [timetables, setTimetables] = useState<Timetable[]>(initial.timetables);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [now, setNow] = useState<number>(() => Date.now());
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [activeFilter, setActiveFilter] = useState<TaskFilter>('all');
  const [selectedTimetableId, setSelectedTimetableId] = useState<string | null>(
    initial.timetables[0]?.id ?? null,
  );
  const [toasts, setToasts] = useState<ReminderToastData[]>([]);
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission(),
  );
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);

  const freshInstallRef = useRef(initial.isFresh);
  const tasksRef = useRef(tasks);
  const timetablesRef = useRef(timetables);
  const settingsRef = useRef(settings);
  const toastsRef = useRef(toasts);
  const mainRef = useRef<HTMLElement>(null);

  const commitTasks = useCallback((updater: (prev: Task[]) => Task[]) => {
    const next = updater(tasksRef.current);
    tasksRef.current = next;
    setTasks(next);
  }, []);

  const commitTimetables = useCallback((updater: (prev: Timetable[]) => Timetable[]) => {
    const next = updater(timetablesRef.current);
    timetablesRef.current = next;
    setTimetables(next);
  }, []);

  const commitSettings = useCallback((updater: (prev: Settings) => Settings) => {
    const next = updater(settingsRef.current);
    settingsRef.current = next;
    setSettings(next);
  }, []);

  const commitToasts = useCallback(
    (updater: (prev: ReminderToastData[]) => ReminderToastData[]) => {
      const next = updater(toastsRef.current);
      toastsRef.current = next;
      setToasts(next);
    },
    [],
  );

  const dismissToast = useCallback(
    (id: string) => {
      commitToasts((prev) => prev.filter((toast) => toast.id !== id));
    },
    [commitToasts],
  );

  const dismissTaskToasts = useCallback(
    (taskId: string) => {
      commitToasts((prev) => prev.filter((toast) => toast.taskId !== taskId));
    },
    [commitToasts],
  );

  const dismissStudyToasts = useCallback(
    (timetableId: string, dayId?: string) => {
      commitToasts((prev) =>
        prev.filter((toast) => {
          if (toast.timetableId !== timetableId) return true;
          if (dayId) {
            return !(
              (toast.type === 'study-before' || toast.type === 'study-after') &&
              toast.dayId === dayId
            );
          }
          return !(
            toast.type === 'study-before' ||
            toast.type === 'study-after' ||
            toast.type === 'schedule-update' ||
            toast.type === 'plan-created'
          );
        }),
      );
    },
    [commitToasts],
  );

  const addToast = useCallback(
    (toast: ReminderToastData) => {
      commitToasts((prev) => {
        const kept = prev.filter((item) => {
          if (item.id === toast.id) return false;
          if (
            toast.taskId &&
            item.taskId === toast.taskId &&
            (toast.type === 'reminder' || toast.type === 'missed') &&
            (item.type === 'reminder' || item.type === 'missed')
          ) {
            return false;
          }
          if (toast.timetableId && item.timetableId === toast.timetableId) {
            if (toast.type === 'schedule-update' && item.type === 'schedule-update') return false;
            if (toast.type === 'plan-created' && item.type === 'plan-created') return false;
            if (
              (toast.type === 'study-before' || toast.type === 'study-after') &&
              item.type === toast.type &&
              item.dayId === toast.dayId
            ) {
              return false;
            }
          }
          return true;
        });
        return [...kept, toast].slice(-3);
      });
    },
    [commitToasts],
  );

  const showBrowserNotification = useCallback((title: string, body: string, tag: string) => {
    if (!settingsRef.current.notificationsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      if (Notification.permission !== 'granted') return;
      const notification = new Notification(title, {
        body,
        tag,
        icon: `${import.meta.env.BASE_URL}favicon.svg`,
        badge: `${import.meta.env.BASE_URL}favicon.svg`,
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    } catch {
      // Some browsers only allow notifications through a service worker.
      // In-app reminders still work in that case.
    }
  }, []);

  const runReminderCheck = useCallback(
    (timestamp: number) => {
      const { updates, alerts } = evaluateReminders(
        tasksRef.current,
        timestamp,
        settingsRef.current.missedGraceMinutes * MINUTE_MS,
      );
      if (alerts.length === 0) return;

      const byId = new Map(tasksRef.current.map((task) => [task.id, task]));
      const patchById = new Map(updates.map((update) => [update.id, update.patch]));
      commitTasks((prev) =>
        prev.map((task) => {
          const patch = patchById.get(task.id);
          return patch ? { ...task, ...patch } : task;
        }),
      );

      for (const alert of alerts) {
        const task = byId.get(alert.taskId);
        if (!task) continue;

        if (alert.type === 'missed') {
          const title = 'Missed Task Reminder!';
          const dueText = `${formatDateKeyFull(toDateInputValue(alert.dueAt))} at ${formatTime(
            alert.dueAt,
          )}`;
          addToast({
            id: makeId('toast'),
            type: 'missed',
            taskId: task.id,
            taskTitle: task.title,
            title,
            message: `You missed this task. It was due ${dueText}. Complete it or reschedule for later.`,
            createdAt: timestamp,
          });
          showBrowserNotification(
            title,
            `You missed "${task.title}". It was due ${dueText}. Complete it or reschedule for later.`,
            `todopro-${task.id}-missed-${alert.dueAt}`,
          );
        } else {
          const title = 'Task Reminder!';
          addToast({
            id: makeId('toast'),
            type: 'reminder',
            taskId: task.id,
            taskTitle: task.title,
            title,
            message: "It's time! Don't forget to finish it.",
            createdAt: timestamp,
          });
          showBrowserNotification(
            title,
            `It's time for "${task.title}". Don't forget to finish it.`,
            `todopro-${task.id}-reminder-${alert.dueAt}`,
          );
        }
      }
    },
    [addToast, commitTasks, showBrowserNotification],
  );

  const runScheduleReconcile = useCallback(
    (timestamp: number) => {
      const { timetables: next, adjustments } = reconcileTimetables(
        timetablesRef.current,
        timestamp,
      );
      if (adjustments.length === 0) return;
      commitTimetables(() => next);

      for (const adjustment of adjustments) {
        const title = 'Study schedule updated';
        addToast({
          id: makeId('toast'),
          type: 'schedule-update',
          timetableId: adjustment.timetableId,
          taskTitle: adjustment.timetableTitle,
          title,
          message: `${adjustment.message} Open the timetable to see the recalculated days.`,
          createdAt: timestamp,
        });
        showBrowserNotification(
          title,
          `${adjustment.timetableTitle}: ${adjustment.message}`,
          `todopro-schedule-${adjustment.timetableId}-${timestamp}`,
        );
      }
    },
    [addToast, commitTimetables, showBrowserNotification],
  );

  const runStudyReminderCheck = useCallback(
    (timestamp: number) => {
      const { updates, alerts } = evaluateStudyReminders(
        timetablesRef.current,
        timestamp,
        settingsRef.current.studyLeadMinutes,
        settingsRef.current.studyFollowUpMinutes,
      );
      if (alerts.length === 0) return;
      commitTimetables((prev) => applyStudyReminderUpdates(prev, updates));

      for (const alert of alerts) {
        const label = `${alert.timetableTitle} · Day ${alert.dayNumber}`;
        const topics = alert.pendingTitles.join(', ');
        if (alert.type === 'before') {
          const title = 'Study session soon';
          addToast({
            id: makeId('toast'),
            type: 'study-before',
            timetableId: alert.timetableId,
            dayId: alert.dayId,
            taskTitle: label,
            title,
            message: `Starts at ${formatTime(alert.startAt)}. Topics for today: ${topics}.`,
            createdAt: timestamp,
          });
          showBrowserNotification(
            title,
            `${label} starts at ${formatTime(alert.startAt)}. Topics: ${topics}.`,
            `todopro-${alert.timetableId}-${alert.dayId}-before-${alert.startAt}`,
          );
        } else {
          const title = 'Study check-in';
          addToast({
            id: makeId('toast'),
            type: 'study-after',
            timetableId: alert.timetableId,
            dayId: alert.dayId,
            taskTitle: label,
            title,
            message: `Your ${formatTime(
              alert.startAt,
            )} session has unfinished topics: ${topics}. Finish them today — anything still open moves to the next study day automatically.`,
            createdAt: timestamp,
          });
          showBrowserNotification(
            title,
            `${label}: still open — ${topics}. Finish them or let the plan adjust.`,
            `todopro-${alert.timetableId}-${alert.dayId}-after-${alert.startAt}`,
          );
        }
      }
    },
    [addToast, commitTimetables, showBrowserNotification],
  );

  // Persist data locally in this browser.
  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    saveTimetables(timetables);
  }, [timetables]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // One-second heartbeat powers due labels, schedule recovery and reminder checks.
  useEffect(() => {
    const tick = () => {
      const timestamp = Date.now();
      setNow(timestamp);
      runScheduleReconcile(timestamp);
      runReminderCheck(timestamp);
      runStudyReminderCheck(timestamp);
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [runReminderCheck, runScheduleReconcile, runStudyReminderCheck]);

  // Catch task reminders immediately whenever tasks or the grace period change.
  useEffect(() => {
    runReminderCheck(Date.now());
  }, [tasks, settings.missedGraceMinutes, runReminderCheck]);

  // Catch study reminders immediately whenever plans or study timing change.
  useEffect(() => {
    runStudyReminderCheck(Date.now());
  }, [timetables, settings.studyLeadMinutes, settings.studyFollowUpMinutes, runStudyReminderCheck]);

  // On a brand-new install, preview the reminder card once if nothing real is firing.
  useEffect(() => {
    if (!freshInstallRef.current) return;
    const timer = window.setTimeout(() => {
      const hasLiveAlert = toastsRef.current.some(
        (toast) => toast.type === 'reminder' || toast.type === 'missed',
      );
      if (hasLiveAlert) return;
      try {
        if (window.sessionStorage.getItem(PREVIEW_SESSION_KEY) === '1') return;
        window.sessionStorage.setItem(PREVIEW_SESSION_KEY, '1');
      } catch {
        // Session storage can be unavailable; showing the preview once is still fine.
      }
      addToast({
        id: makeId('toast'),
        type: 'preview',
        taskTitle: SAMPLE_REMINDER.taskTitle,
        title: SAMPLE_REMINDER.title,
        message: SAMPLE_REMINDER.message,
        createdAt: Date.now(),
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [addToast]);

  const refreshPermission = useCallback(() => {
    setPermission(getNotificationPermission());
  }, []);

  useEffect(() => {
    window.addEventListener('focus', refreshPermission);
    document.addEventListener('visibilitychange', refreshPermission);
    return () => {
      window.removeEventListener('focus', refreshPermission);
      document.removeEventListener('visibilitychange', refreshPermission);
    };
  }, [refreshPermission]);

  const enableNotifications = useCallback(async (): Promise<EnableNotificationsResult> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return { ok: false, reason: 'unsupported' };
    }
    try {
      if (Notification.permission === 'granted') {
        setPermission('granted');
        commitSettings((prev) => ({ ...prev, notificationsEnabled: true }));
        return { ok: true };
      }
      if (Notification.permission === 'denied') {
        setPermission('denied');
        return { ok: false, reason: 'denied' };
      }
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        commitSettings((prev) => ({ ...prev, notificationsEnabled: true }));
        return { ok: true };
      }
      return { ok: false, reason: result === 'denied' ? 'denied' : 'dismissed' };
    } catch {
      return { ok: false, reason: 'error' };
    }
  }, [commitSettings]);

  const disableNotifications = useCallback(() => {
    commitSettings((prev) => ({ ...prev, notificationsEnabled: false }));
  }, [commitSettings]);

  const handleNavigate = useCallback((page: PageId) => {
    setActivePage(page);
    mainRef.current?.scrollTo({ top: 0 });
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }, []);

  const handleOpenTimetable = useCallback(
    (id: string) => {
      setSelectedTimetableId(id);
      handleNavigate('timetables');
    },
    [handleNavigate],
  );

  const handleAddTask = (input: {
    title: string;
    dueAt: number | null;
    reminderEnabled: boolean;
  }) => {
    const timestamp = Date.now();
    setNow(timestamp);
    const newTask: Task = {
      id: makeId('task'),
      title: input.title,
      completed: false,
      createdAt: timestamp,
      completedAt: null,
      dueAt: input.dueAt,
      reminderEnabled: input.dueAt !== null && input.reminderEnabled,
      remindedDueAt: null,
      missedNotifiedDueAt: null,
    };
    commitTasks((prev) => [...prev, newTask]);
    if (!matchesFilter(newTask, activeFilter, timestamp)) {
      setActiveFilter('all');
    }
  };

  const handleQuickAddTask = useCallback(
    (title: string) => {
      const timestamp = Date.now();
      setNow(timestamp);
      const newTask: Task = {
        id: makeId('task'),
        title,
        completed: false,
        createdAt: timestamp,
        completedAt: null,
        dueAt: null,
        reminderEnabled: false,
        remindedDueAt: null,
        missedNotifiedDueAt: null,
      };
      commitTasks((prev) => [...prev, newTask]);
    },
    [commitTasks],
  );

  const handleToggleComplete = (id: string) => {
    const target = tasksRef.current.find((task) => task.id === id);
    if (!target) return;
    const timestamp = Date.now();
    const completing = !target.completed;
    setNow(timestamp);
    commitTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? { ...task, completed: completing, completedAt: completing ? timestamp : null }
          : task,
      ),
    );
    if (completing) {
      dismissTaskToasts(id);
    }
  };

  const handleToggleReminder = (id: string) => {
    const target = tasksRef.current.find((task) => task.id === id);
    if (!target || target.dueAt === null) return;
    const enabling = !target.reminderEnabled;
    setNow(Date.now());
    commitTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? {
              ...task,
              reminderEnabled: enabling,
              remindedDueAt: enabling ? null : task.remindedDueAt,
              missedNotifiedDueAt: enabling ? null : task.missedNotifiedDueAt,
            }
          : task,
      ),
    );
    if (!enabling) dismissTaskToasts(id);
  };

  const handleSaveEdit = (
    taskId: string,
    updates: { title: string; dueAt: number | null; reminderEnabled: boolean },
  ) => {
    setNow(Date.now());
    commitTasks((prev) =>
      prev.map((task) => {
        if (task.id !== taskId) return task;
        const dueChanged = task.dueAt !== updates.dueAt;
        const reminderOff = !updates.reminderEnabled || updates.dueAt === null;
        return {
          ...task,
          title: updates.title,
          dueAt: updates.dueAt,
          reminderEnabled: updates.dueAt !== null && updates.reminderEnabled,
          remindedDueAt: dueChanged || reminderOff ? null : task.remindedDueAt,
          missedNotifiedDueAt: dueChanged || reminderOff ? null : task.missedNotifiedDueAt,
        };
      }),
    );
    dismissTaskToasts(taskId);
  };

  const handleRequestDelete = (task: Task) => {
    setConfirmState({ type: 'delete-task', task });
  };

  const handleDeleteFromEdit = (task: Task) => {
    setEditingTaskId(null);
    setConfirmState({ type: 'delete-task', task });
  };

  const handleRescheduleFromProgress = (task: Task) => {
    setEditingTaskId(task.id);
  };

  const handleToastMarkDone = useCallback(
    (toast: ReminderToastData) => {
      if (!toast.taskId) return;
      const taskId = toast.taskId;
      const timestamp = Date.now();
      setNow(timestamp);
      commitTasks((prev) =>
        prev.map((task) =>
          task.id === taskId
            ? { ...task, completed: true, completedAt: timestamp }
            : task,
        ),
      );
      dismissTaskToasts(taskId);
    },
    [commitTasks, dismissTaskToasts],
  );

  const handleToastSnooze = useCallback(
    (toast: ReminderToastData) => {
      if (!toast.taskId) return;
      const taskId = toast.taskId;
      const snoozedUntil = Date.now() + 10 * MINUTE_MS;
      setNow(Date.now());
      commitTasks((prev) =>
        prev.map((task) =>
          task.id === taskId
            ? {
                ...task,
                dueAt: snoozedUntil,
                reminderEnabled: true,
                remindedDueAt: null,
                missedNotifiedDueAt: null,
              }
            : task,
        ),
      );
      dismissTaskToasts(taskId);
    },
    [commitTasks, dismissTaskToasts],
  );

  const handleToastReschedule = useCallback(
    (toast: ReminderToastData) => {
      if (!toast.taskId) return;
      const task = tasksRef.current.find((item) => item.id === toast.taskId);
      commitToasts((prev) => prev.filter((item) => item.id !== toast.id));
      if (task) setEditingTaskId(task.id);
    },
    [commitToasts],
  );

  const handleToastOpenTimetable = useCallback(
    (toast: ReminderToastData) => {
      if (!toast.timetableId) return;
      setSelectedTimetableId(toast.timetableId);
      handleNavigate('timetables');
      dismissToast(toast.id);
    },
    [dismissToast, handleNavigate],
  );

  const handleSendTestReminder = useCallback(() => {
    const title = 'Task Reminder!';
    const message = "It's time! Don't forget to finish it.";
    addToast({
      id: makeId('toast'),
      type: 'test',
      taskTitle: 'Test reminder',
      title,
      message,
      createdAt: Date.now(),
    });
    showBrowserNotification(
      title,
      'Test reminder — notifications are working. We will nudge you when tasks are due or missed.',
      'todopro-test',
    );
  }, [addToast, showBrowserNotification]);

  const handleSendTestStudyReminder = useCallback(() => {
    const title = 'Study session soon';
    const timestamp = Date.now();
    addToast({
      id: makeId('toast'),
      type: 'study-before',
      taskTitle: 'Frontend Interview Sprint · Day 1',
      title,
      message: `Starts at ${formatTime(timestamp + 10 * MINUTE_MS)}. Topics for today: React Basics, Components.`,
      createdAt: timestamp,
    });
    showBrowserNotification(
      title,
      'Test study reminder — study sessions nudge you before the study time and check in afterwards.',
      'todopro-test-study',
    );
  }, [addToast, showBrowserNotification]);

  const handleGenerateTimetable = useCallback(
    (input: CreateTimetableInput) => {
      const timestamp = Date.now();
      setNow(timestamp);
      const plan = generateTimetable(input, timestamp);
      commitTimetables((prev) => [plan, ...prev]);
      setSelectedTimetableId(plan.id);
      handleNavigate('timetables');

      const extra = getExtraDaysRequired(plan);
      const first = plan.days[0];
      const last = plan.days[plan.days.length - 1];
      const range =
        first && last
          ? ` from ${formatDateKeyFull(first.date)} to ${formatDateKeyFull(last.date)}`
          : '';
      const summary = `${plan.days.length} ${plan.days.length === 1 ? 'day' : 'days'} scheduled${range} at ${plan.studyTime} daily, up to ${getDailyCapacity(plan.difficulty)} topics per day.`;
      const extraText =
        extra > 0
          ? ` ${extra} extra ${extra === 1 ? 'day was' : 'days were'} added automatically because ${extra === 1 ? 'it was' : 'they were'} needed to avoid overload.`
          : '';
      addToast({
        id: makeId('toast'),
        type: 'plan-created',
        timetableId: plan.id,
        taskTitle: plan.title,
        title: 'Timetable created',
        message: `${summary}${extraText}`,
        createdAt: timestamp,
      });
    },
    [addToast, commitTimetables, handleNavigate],
  );

  const handleToggleStudyItem = useCallback(
    (timetableId: string, dayId: string, itemId: string) => {
      const timetable = timetablesRef.current.find((plan) => plan.id === timetableId);
      const day = timetable?.days.find((entry) => entry.id === dayId);
      const item = day?.items.find((entry) => entry.id === itemId);
      if (!timetable || !day || !item) return;

      const timestamp = Date.now();
      const completing = item.status !== 'completed';
      setNow(timestamp);
      commitTimetables((prev) =>
        prev.map((plan) => {
          if (plan.id !== timetableId) return plan;
          return {
            ...plan,
            updatedAt: timestamp,
            days: plan.days.map((entry) => {
              if (entry.id !== dayId) return entry;
              return {
                ...entry,
                items: entry.items.map((studyItem) =>
                  studyItem.id === itemId
                    ? {
                        ...studyItem,
                        status: completing ? 'completed' : 'pending',
                        completedAt: completing ? timestamp : null,
                      }
                    : studyItem,
                ),
              };
            }),
          };
        }),
      );

      if (completing) {
        const remaining = day.items.filter(
          (entry) => entry.id !== itemId && entry.status !== 'completed',
        ).length;
        if (remaining === 0) {
          dismissStudyToasts(timetableId, dayId);
        }
      }
    },
    [commitTimetables, dismissStudyToasts],
  );

  const handleRequestDeleteTimetable = (timetable: Timetable) => {
    setConfirmState({ type: 'delete-timetable', timetable });
  };

  const handleChangeName = (name: string) => {
    commitSettings((prev) => ({ ...prev, name: name.slice(0, 24) }));
  };

  const handleCommitName = () => {
    commitSettings((prev) => {
      const clean = prev.name.trim().slice(0, 24);
      if (clean === prev.name) return prev;
      return { ...prev, name: clean || 'Sneha' };
    });
  };

  const handleUpdateGrace = (minutes: MissedGraceMinutes) => {
    commitSettings((prev) => ({ ...prev, missedGraceMinutes: minutes }));
  };

  const handleUpdateLead = (minutes: StudyLeadMinutes) => {
    commitSettings((prev) => ({ ...prev, studyLeadMinutes: minutes }));
  };

  const handleUpdateFollowUp = (minutes: StudyFollowUpMinutes) => {
    commitSettings((prev) => ({ ...prev, studyFollowUpMinutes: minutes }));
  };

  const handleConfirm = () => {
    if (!confirmState) return;

    if (confirmState.type === 'delete-task') {
      const taskId = confirmState.task.id;
      commitTasks((prev) => prev.filter((task) => task.id !== taskId));
      dismissTaskToasts(taskId);
      if (editingTaskId === taskId) setEditingTaskId(null);
      setConfirmState(null);
      return;
    }

    if (confirmState.type === 'clear-completed') {
      const completedIds = new Set(
        tasksRef.current.filter((task) => task.completed).map((task) => task.id),
      );
      commitTasks((prev) => prev.filter((task) => !task.completed));
      commitToasts((prev) =>
        prev.filter((toast) => !toast.taskId || !completedIds.has(toast.taskId)),
      );
      setConfirmState(null);
      return;
    }

    if (confirmState.type === 'delete-timetable') {
      const timetableId = confirmState.timetable.id;
      const remaining = timetablesRef.current.filter((plan) => plan.id !== timetableId);
      commitTimetables(() => remaining);
      commitToasts((prev) => prev.filter((toast) => toast.timetableId !== timetableId));
      setSelectedTimetableId((prev) =>
        prev === timetableId ? (remaining[0]?.id ?? null) : prev,
      );
      setConfirmState(null);
      return;
    }

    const timestamp = Date.now();
    setNow(timestamp);
    commitTasks(() => createSeedTasks(timestamp));
    commitToasts((prev) => prev.filter((toast) => toast.type !== 'reminder' && toast.type !== 'missed'));
    setActiveFilter('all');
    setEditingTaskId(null);
    setConfirmState(null);
  };

  const counts = useMemo(() => getFilterCounts(tasks, now), [tasks, now]);
  const visibleTasks = useMemo(
    () => filterTasks(tasks, activeFilter, now),
    [tasks, activeFilter, now],
  );
  const stats = useMemo(
    () => getProgressStats(tasks, now, settings.missedGraceMinutes),
    [tasks, now, settings.missedGraceMinutes],
  );
  const displayName = settings.name.trim() || 'Sneha';
  const notificationsOn = settings.notificationsEnabled && permission === 'granted';
  const editingTask = editingTaskId
    ? (tasks.find((task) => task.id === editingTaskId) ?? null)
    : null;

  const sidebarBadges = useMemo(() => {
    const todayStr = toDateInputValue(now);
    let remindersToday = 0;
    for (const task of tasks) {
      if (
        !task.completed &&
        task.reminderEnabled &&
        task.dueAt !== null &&
        isSameDay(task.dueAt, now)
      ) {
        remindersToday += 1;
      }
    }
    for (const plan of timetables) {
      for (const day of plan.days) {
        if (
          day.kind === 'study' &&
          day.date === todayStr &&
          day.items.some((item) => item.status === 'pending')
        ) {
          remindersToday += 1;
        }
      }
    }
    return {
      tasks: tasks.filter((task) => !task.completed).length,
      timetables: timetables.length,
      reminders: remindersToday,
    };
  }, [tasks, timetables, now]);

  let confirmDialog = null;
  if (confirmState?.type === 'delete-task') {
    const task = confirmState.task;
    confirmDialog = (
      <ConfirmDialog
        icon={<TrashIcon size={22} />}
        tone="danger"
        title="Delete this task?"
        message={`"${task.title}" will be removed from your list and progress. This can't be undone.`}
        confirmLabel="Delete task"
        cancelLabel="Keep task"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    );
  } else if (confirmState?.type === 'clear-completed') {
    const count = tasks.filter((task) => task.completed).length;
    confirmDialog = (
      <ConfirmDialog
        icon={<TrashIcon size={22} />}
        tone="danger"
        title="Clear completed tasks?"
        message={`This removes ${count} completed ${
          count === 1 ? 'task' : 'tasks'
        } from your list and activity history. This can't be undone.`}
        confirmLabel="Clear completed"
        cancelLabel="Cancel"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    );
  } else if (confirmState?.type === 'restore-samples') {
    confirmDialog = (
      <ConfirmDialog
        icon={<RotateCcwIcon size={22} />}
        tone="danger"
        title="Restore sample tasks?"
        message="This replaces all of your current tasks with the original four sample tasks. Your name, study plans and notification settings stay the same."
        confirmLabel="Restore samples"
        cancelLabel="Cancel"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    );
  } else if (confirmState?.type === 'delete-timetable') {
    const plan = confirmState.timetable;
    confirmDialog = (
      <ConfirmDialog
        icon={<TrashIcon size={22} />}
        tone="danger"
        title="Delete this timetable?"
        message={`"${plan.title}" and its progress will be removed. Your tasks and other timetables stay as they are. This can't be undone.`}
        confirmLabel="Delete timetable"
        cancelLabel="Keep timetable"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    );
  }

  let pageContent = null;
  if (activePage === 'dashboard') {
    pageContent = (
      <DashboardPage
        now={now}
        name={displayName}
        tasks={tasks}
        timetables={timetables}
        taskStats={stats}
        graceMinutes={settings.missedGraceMinutes}
        onNavigate={handleNavigate}
        onOpenTimetable={handleOpenTimetable}
        onQuickAddTask={handleQuickAddTask}
        onToggleComplete={handleToggleComplete}
        onEditTask={(task) => setEditingTaskId(task.id)}
        onDeleteTask={handleRequestDelete}
        onToggleReminder={handleToggleReminder}
      />
    );
  } else if (activePage === 'tasks') {
    pageContent = (
      <div className="page-body tasks-page">
        <header className="main-header">
          <div className="greeting">
            <span className="page-eyebrow">Personal todo list</span>
            <h1>
              Hello {displayName}!{' '}
              <span className="wave" aria-hidden="true">
                👋
              </span>
            </h1>
            <p>Let&apos;s get things done today.</p>
          </div>

          <button
            type="button"
            className="progress-pill"
            onClick={() => handleNavigate('progress')}
            aria-label={`Open your progress. ${stats.completed} of ${stats.total} tasks done.`}
          >
            <MiniProgressRing percent={stats.completionRate} />
            <span className="progress-pill-text">
              <span className="progress-pill-title">Your progress</span>
              <span className="progress-pill-sub">
                {stats.completed} of {stats.total} done
              </span>
            </span>
            <ChevronRightIcon size={16} className="progress-pill-chevron" />
          </button>
        </header>

        <AddTaskBar
          now={now}
          focusSignal={focusSignal}
          notificationsOn={notificationsOn}
          onEnableNotifications={enableNotifications}
          onDisableNotifications={disableNotifications}
          onAddTask={handleAddTask}
        />

        <div className="tabs" role="tablist" aria-label="Filter tasks">
          {FILTERS.map((filter) => {
            const active = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={active}
                className={`tab${active ? ' active' : ''}`}
                onClick={() => setActiveFilter(filter)}
              >
                {TAB_LABELS[filter]}
                <span className="tab-count">({counts[filter]})</span>
              </button>
            );
          })}
        </div>

        <section className="task-area" aria-label={`${TAB_LABELS[activeFilter]} tasks`}>
          {visibleTasks.length === 0 ? (
            <EmptyState filter={activeFilter} onAdd={() => setFocusSignal((value) => value + 1)} />
          ) : (
            <div className="task-list">
              {visibleTasks.map((task, index) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  now={now}
                  graceMinutes={settings.missedGraceMinutes}
                  index={index}
                  onToggleComplete={handleToggleComplete}
                  onEdit={(target) => setEditingTaskId(target.id)}
                  onDelete={handleRequestDelete}
                  onToggleReminder={handleToggleReminder}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    );
  } else if (activePage === 'create') {
    pageContent = <CreateTimetablePage now={now} onGenerate={handleGenerateTimetable} />;
  } else if (activePage === 'timetables') {
    pageContent = (
      <TimetablesPage
        now={now}
        timetables={timetables}
        selectedId={selectedTimetableId}
        onSelect={setSelectedTimetableId}
        onToggleItem={handleToggleStudyItem}
        onDelete={handleRequestDeleteTimetable}
        onCreate={() => handleNavigate('create')}
      />
    );
  } else if (activePage === 'reminders') {
    pageContent = (
      <RemindersPage
        now={now}
        settings={settings}
        permission={permission}
        tasks={tasks}
        timetables={timetables}
        onChangeLead={handleUpdateLead}
        onChangeFollowUp={handleUpdateFollowUp}
        onChangeGrace={handleUpdateGrace}
        onEnableNotifications={enableNotifications}
        onDisableNotifications={disableNotifications}
        onSendTestReminder={handleSendTestReminder}
        onSendTestStudyReminder={handleSendTestStudyReminder}
        onNavigate={handleNavigate}
      />
    );
  } else if (activePage === 'progress') {
    pageContent = (
      <ProgressPage
        now={now}
        name={displayName}
        timetables={timetables}
        stats={stats}
        onCompleteTask={handleToggleComplete}
        onRescheduleTask={handleRescheduleFromProgress}
        onOpenTimetable={handleOpenTimetable}
        onNavigate={handleNavigate}
      />
    );
  } else {
    pageContent = (
      <SettingsPage
        settings={settings}
        permission={permission}
        completedCount={stats.completed}
        pendingCount={stats.active}
        timetableCount={timetables.length}
        onChangeName={handleChangeName}
        onBlurName={handleCommitName}
        onEnableNotifications={enableNotifications}
        onNavigate={handleNavigate}
        onClearCompleted={() => setConfirmState({ type: 'clear-completed' })}
        onRestoreSamples={() => setConfirmState({ type: 'restore-samples' })}
      />
    );
  }

  return (
    <div className="page">
      <div className="app-shell">
        <Sidebar activePage={activePage} badges={sidebarBadges} onNavigate={handleNavigate} />

        <main className="main" ref={mainRef}>
          {pageContent}
        </main>
      </div>

      {editingTask && (
        <EditTaskModal
          key={editingTask.id}
          task={editingTask}
          now={now}
          onClose={() => setEditingTaskId(null)}
          onSave={handleSaveEdit}
          onDelete={handleDeleteFromEdit}
        />
      )}

      {confirmDialog}

      {toasts.length > 0 && (
        <div className="toast-stack" aria-label="Reminders">
          {toasts.map((toast) => (
            <ReminderToast
              key={toast.id}
              toast={toast}
              onDismiss={dismissToast}
              onMarkDone={handleToastMarkDone}
              onSnooze={handleToastSnooze}
              onReschedule={handleToastReschedule}
              onOpenTimetable={handleToastOpenTimetable}
            />
          ))}
        </div>
      )}
    </div>
  );
}
