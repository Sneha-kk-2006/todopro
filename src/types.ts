export type PageId =
  | 'dashboard'
  | 'tasks'
  | 'create'
  | 'timetables'
  | 'reminders'
  | 'progress'
  | 'settings';

export type TaskFilter = 'all' | 'today' | 'upcoming' | 'completed';

export type MissedGraceMinutes = 1 | 5 | 15 | 30;
export type StudyLeadMinutes = 5 | 10 | 15 | 30;
export type StudyFollowUpMinutes = 15 | 30 | 45 | 60;

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  createdAt: number;
  completedAt: number | null;
  dueAt: number | null;
  reminderEnabled: boolean;
  /** The due timestamp for which the "it's time" reminder was already sent. */
  remindedDueAt: number | null;
  /** The due timestamp for which the "missed" follow-up was already sent. */
  missedNotifiedDueAt: number | null;
}

export interface Settings {
  name: string;
  notificationsEnabled: boolean;
  missedGraceMinutes: MissedGraceMinutes;
  studyLeadMinutes: StudyLeadMinutes;
  studyFollowUpMinutes: StudyFollowUpMinutes;
}

export type StudyDifficulty = 'simple' | 'advanced' | 'interview';

export type StudyItemKind = 'topic' | 'revision';

export interface StudyItem {
  id: string;
  title: string;
  kind: StudyItemKind;
  status: 'pending' | 'completed';
  completedAt: number | null;
  /** The first study day this item was scheduled on, if it has been moved. */
  carriedFromDay: number | null;
  /** How many times the item has been pushed to a later day. */
  timesMoved: number;
}

export interface StudyMovedRecord {
  itemId: string;
  title: string;
  toDayNumber: number;
}

export interface StudyDay {
  id: string;
  dayNumber: number;
  /** Local calendar date as YYYY-MM-DD. */
  date: string;
  kind: 'study' | 'buffer';
  /** True when the original buffer day was converted into a catch-up study day. */
  wasBuffer: boolean;
  items: StudyItem[];
  /** Unfinished items that were on this day when it was missed and moved forward. */
  movedOut: StudyMovedRecord[];
  note: string | null;
  beforeNotifiedAt: number | null;
  afterNotifiedAt: number | null;
}

export interface Timetable {
  id: string;
  title: string;
  topics: string[];
  requestedDays: number;
  difficulty: StudyDifficulty;
  startDate: string;
  studyTime: string;
  bufferDay: boolean;
  revisionMode: boolean;
  days: StudyDay[];
  createdAt: number;
  updatedAt: number;
}

export type ToastType =
  | 'reminder'
  | 'missed'
  | 'preview'
  | 'test'
  | 'study-before'
  | 'study-after'
  | 'schedule-update'
  | 'plan-created';

export interface ReminderToastData {
  id: string;
  type: ToastType;
  taskId?: string;
  timetableId?: string;
  dayId?: string;
  taskTitle: string;
  title: string;
  message: string;
  createdAt: number;
}

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export type EnableNotificationsResult = {
  ok: boolean;
  reason?: 'denied' | 'dismissed' | 'unsupported' | 'error';
};
