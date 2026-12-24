import { useMemo, useState } from 'react';
import type {
  EnableNotificationsResult,
  MissedGraceMinutes,
  NotificationPermissionState,
  PageId,
  Settings,
  StudyFollowUpMinutes,
  StudyLeadMinutes,
  Task,
  Timetable,
} from '../types';
import {
  formatDateKeyLabel,
  formatDueInSentence,
  formatTime,
  toDateInputValue,
} from '../lib/date';
import {
  STUDY_FOLLOW_UP_OPTIONS,
  STUDY_LEAD_OPTIONS,
  getDayStartAt,
} from '../lib/study';
import { MISSED_GRACE_OPTIONS } from '../lib/tasks';
import {
  BellIcon,
  CalendarClockIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  InfoIcon,
  SparklesIcon,
} from './Icons';
import { PageHeader } from './PageHeader';

interface RemindersPageProps {
  now: number;
  settings: Settings;
  permission: NotificationPermissionState;
  tasks: Task[];
  timetables: Timetable[];
  onChangeLead: (minutes: StudyLeadMinutes) => void;
  onChangeFollowUp: (minutes: StudyFollowUpMinutes) => void;
  onChangeGrace: (minutes: MissedGraceMinutes) => void;
  onEnableNotifications: () => Promise<EnableNotificationsResult>;
  onDisableNotifications: () => void;
  onSendTestReminder: () => void;
  onSendTestStudyReminder: () => void;
  onNavigate: (page: PageId) => void;
}

interface TimelineEntry {
  id: string;
  at: number;
  kind: 'task' | 'study-before' | 'study-after';
  badge: string;
  title: string;
  detail: string;
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0
    ? `${hours} ${hours === 1 ? 'hour' : 'hours'}`
    : `${hours}h ${rest}m`;
}

export function RemindersPage({
  now,
  settings,
  permission,
  tasks,
  timetables,
  onChangeLead,
  onChangeFollowUp,
  onChangeGrace,
  onEnableNotifications,
  onDisableNotifications,
  onSendTestReminder,
  onSendTestStudyReminder,
  onNavigate,
}: RemindersPageProps) {
  const [toggling, setToggling] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null);

  const notificationsOn = settings.notificationsEnabled && permission === 'granted';

  let statusLabel = 'Off';
  let statusTone = 'neutral';
  if (permission === 'unsupported') {
    statusLabel = 'Not supported';
  } else if (permission === 'denied') {
    statusLabel = 'Blocked';
    statusTone = 'danger';
  } else if (notificationsOn) {
    statusLabel = 'On';
    statusTone = 'ok';
  }

  const leadMs = settings.studyLeadMinutes * 60_000;
  const followUpMs = settings.studyFollowUpMinutes * 60_000;
  const todayStr = toDateInputValue(now);

  const handleToggle = async () => {
    if (toggling) return;
    if (notificationsOn) {
      onDisableNotifications();
      setNote(null);
      return;
    }
    setToggling(true);
    try {
      const result = await onEnableNotifications();
      if (result.ok) {
        setNote({ tone: 'ok', text: 'Browser notifications are on.' });
      } else if (result.reason === 'denied') {
        setNote({
          tone: 'error',
          text: 'Notifications are blocked by your browser. Allow them in site settings, then try again.',
        });
      } else if (result.reason === 'unsupported') {
        setNote({
          tone: 'error',
          text: "This browser doesn't support notifications. In-app reminders still work.",
        });
      } else if (result.reason === 'dismissed') {
        setNote({
          tone: 'warn',
          text: 'Permission was dismissed. Toggle again whenever you are ready.',
        });
      } else {
        setNote({
          tone: 'warn',
          text: "We couldn't enable browser notifications. In-app reminders still work.",
        });
      }
    } finally {
      setToggling(false);
    }
  };

  const timeline = useMemo<TimelineEntry[]>(() => {
    const entries: TimelineEntry[] = [];

    for (const task of tasks) {
      if (task.completed || !task.reminderEnabled || task.dueAt === null) continue;
      if (task.dueAt <= now) continue;
      entries.push({
        id: `task-${task.id}`,
        at: task.dueAt,
        kind: 'task',
        badge: 'Task',
        title: task.title,
        detail: `Due ${formatDueInSentence(task.dueAt, now)} — missed follow-up ${formatMinutes(
          settings.missedGraceMinutes,
        )} later if still open.`,
      });
    }

    for (const timetable of timetables) {
      for (const day of timetable.days) {
        if (day.kind !== 'study' || day.date < todayStr) continue;
        if (!day.items.some((item) => item.status === 'pending')) continue;
        const startAt = getDayStartAt(timetable, day);
        if (startAt === null) continue;
        const dateLabel = formatDateKeyLabel(day.date, now);
        const topics = day.items
          .filter((item) => item.status === 'pending')
          .map((item) => item.title)
          .join(', ');
        const beforeAt = startAt - leadMs;
        if (beforeAt > now) {
          entries.push({
            id: `before-${timetable.id}-${day.id}`,
            at: beforeAt,
            kind: 'study-before',
            badge: `${settings.studyLeadMinutes} min before`,
            title: `${timetable.title} · Day ${day.dayNumber}`,
            detail: `Starts ${dateLabel === 'Today' ? 'today' : dateLabel} at ${formatTime(
              startAt,
            )}. ${topics}`,
          });
        }
        const afterAt = startAt + followUpMs;
        if (startAt > now - followUpMs) {
          entries.push({
            id: `after-${timetable.id}-${day.id}`,
            at: afterAt,
            kind: 'study-after',
            badge: `${formatMinutes(settings.studyFollowUpMinutes)} after`,
            title: `${timetable.title} · Day ${day.dayNumber}`,
            detail:
              startAt > now
                ? `If topics are still open after ${formatTime(startAt)}, we'll nudge you to finish or let the plan adjust.`
                : `Check-in on ${topics || 'today’s topics'}.`,
          });
        }
      }
    }

    return entries.sort((a, b) => a.at - b.at).slice(0, 8);
  }, [tasks, timetables, now, todayStr, leadMs, followUpMs, settings.missedGraceMinutes, settings.studyLeadMinutes, settings.studyFollowUpMinutes]);

  return (
    <div className="page-body reminders-page">
      <PageHeader
        eyebrow="Never miss a thing"
        title="Reminders & Notifications"
        subtitle="In-app reminders always run while TodoPro is open. Tune when tasks and study sessions nudge you, and optionally get browser notifications too."
      />

      <div className="reminders-grid">
        <div className="reminders-col">
          <section className="form-card" aria-labelledby="channels-title">
            <div className="form-card-head">
              <span className="form-card-icon" aria-hidden="true">
                <BellIcon size={17} />
              </span>
              <div>
                <h2 id="channels-title">Notification channels</h2>
                <p>In-app toasts are always on. Browser alerts are optional.</p>
              </div>
            </div>

            <div className="settings-card">
              <div className="notify-setting-row">
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsOn}
                  aria-label="Enable browser notifications"
                  disabled={toggling}
                  className={`switch${notificationsOn ? ' on' : ''}`}
                  onClick={handleToggle}
                >
                  <span className="switch-thumb" />
                </button>
                <div className="notify-setting-copy">
                  <div className="notify-setting-title">
                    <span>Browser notifications</span>
                    <span className={`status-pill ${statusTone}`}>{statusLabel}</span>
                  </div>
                  <p>
                    Get desktop alerts for task reminders, study sessions and automatic schedule
                    updates — even when this tab is in the background.
                  </p>
                </div>
              </div>

              {note && (
                <p className={`notify-note ${note.tone}`} aria-live="polite">
                  {note.text}
                </p>
              )}

              <div className="settings-divider" />

              <div className="test-row test-row-stack">
                <div className="test-buttons">
                  <button type="button" className="btn-soft" onClick={onSendTestReminder}>
                    <BellIcon size={15} />
                    Test task reminder
                  </button>
                  <button type="button" className="btn-soft" onClick={onSendTestStudyReminder}>
                    <SparklesIcon size={15} />
                    Test study reminder
                  </button>
                </div>
                <p className="field-help">
                  Previews appear in the top-right corner and pause when you hover or focus them.
                </p>
              </div>
            </div>
          </section>

          <section className="form-card" aria-labelledby="timing-title">
            <div className="form-card-head">
              <span className="form-card-icon" aria-hidden="true">
                <ClockIcon size={17} />
              </span>
              <div>
                <h2 id="timing-title">Smart reminder timing</h2>
                <p>Changes save automatically and re-arm future reminders.</p>
              </div>
            </div>

            <div className="timing-list">
              <div className="grace-row">
                <div className="grace-copy">
                  <span className="field-label" id="grace-label">
                    Task missed follow-up
                  </span>
                  <p className="field-help">
                    If a task is still incomplete after this delay past its due time, we send a
                    missed reminder with complete or reschedule actions.
                  </p>
                </div>
                <div className="select-wrap">
                  <select
                    className="select-field"
                    aria-labelledby="grace-label"
                    value={settings.missedGraceMinutes}
                    onChange={(event) =>
                      onChangeGrace(Number(event.target.value) as MissedGraceMinutes)
                    }
                  >
                    {MISSED_GRACE_OPTIONS.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {formatMinutes(minutes)}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon size={15} className="select-caret" />
                </div>
              </div>

              <div className="settings-divider" />

              <div className="grace-row">
                <div className="grace-copy">
                  <span className="field-label" id="study-lead-label">
                    Study reminder before session
                  </span>
                  <p className="field-help">
                    Nudges you before the scheduled daily study time so you can settle in.
                  </p>
                </div>
                <div className="select-wrap">
                  <select
                    className="select-field"
                    aria-labelledby="study-lead-label"
                    value={settings.studyLeadMinutes}
                    onChange={(event) =>
                      onChangeLead(Number(event.target.value) as StudyLeadMinutes)
                    }
                  >
                    {STUDY_LEAD_OPTIONS.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {formatMinutes(minutes)} before
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon size={15} className="select-caret" />
                </div>
              </div>

              <div className="settings-divider" />

              <div className="grace-row">
                <div className="grace-copy">
                  <span className="field-label" id="study-after-label">
                    Study check-in after session
                  </span>
                  <p className="field-help">
                    If topics are still pending after this delay, we remind you to finish them.
                    Anything you don&apos;t complete rolls into the next study day automatically.
                  </p>
                </div>
                <div className="select-wrap">
                  <select
                    className="select-field"
                    aria-labelledby="study-after-label"
                    value={settings.studyFollowUpMinutes}
                    onChange={(event) =>
                      onChangeFollowUp(Number(event.target.value) as StudyFollowUpMinutes)
                    }
                  >
                    {STUDY_FOLLOW_UP_OPTIONS.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {formatMinutes(minutes)} after
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon size={15} className="select-caret" />
                </div>
              </div>
            </div>
          </section>

          <section className="insight-box how-card" aria-labelledby="how-title">
            <span className="insight-icon" aria-hidden="true">
              <SparklesIcon size={17} />
            </span>
            <div>
              <h3 id="how-title">How smart reminders work</h3>
              <ul className="how-list">
                <li>
                  <CheckCircleIcon size={13} /> Tasks fire one reminder at the due time and one
                  missed follow-up after the grace delay.
                </li>
                <li>
                  <CheckCircleIcon size={13} /> Study sessions fire once before the study time and
                  once after it if any topics are still pending.
                </li>
                <li>
                  <CheckCircleIcon size={13} /> When a study day is missed, the schedule update is
                  announced in-app (and by browser notification if enabled).
                </li>
              </ul>
            </div>
          </section>
        </div>

        <aside className="reminders-col">
          <section className="form-card timeline-card" aria-labelledby="upcoming-title">
            <div className="form-card-head">
              <span className="form-card-icon" aria-hidden="true">
                <CalendarClockIcon size={17} />
              </span>
              <div>
                <h2 id="upcoming-title">Upcoming reminders</h2>
                <p>The next nudges based on your current tasks and study plans.</p>
              </div>
            </div>

            {timeline.length === 0 ? (
              <div className="timeline-empty">
                <span className="dash-empty-icon" aria-hidden="true">
                  <BellIcon size={20} />
                </span>
                <h3>Nothing scheduled yet</h3>
                <p>
                  Give a task a due date in My Tasks, or create a timetable with a study time —
                  reminders will appear here.
                </p>
                <div className="timeline-empty-actions">
                  <button type="button" className="btn-soft" onClick={() => onNavigate('tasks')}>
                    Go to My Tasks
                  </button>
                  <button type="button" className="btn-primary" onClick={() => onNavigate('create')}>
                    Create timetable
                  </button>
                </div>
              </div>
            ) : (
              <ol className="reminder-timeline">
                {timeline.map((entry) => (
                  <li key={entry.id} className={`timeline-row ${entry.kind}`}>
                    <span className="timeline-dot" aria-hidden="true" />
                    <div className="timeline-copy">
                      <div className="timeline-top">
                        <span className={`timeline-badge ${entry.kind}`}>{entry.badge}</span>
                        <span className="timeline-time">
                          {formatDateKeyLabel(toDateInputValue(entry.at), now)} ·{' '}
                          {formatTime(entry.at)}
                        </span>
                      </div>
                      <strong>{entry.title}</strong>
                      <p>{entry.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <p className="field-help timeline-note">
              <InfoIcon size={13} />
              Reminder settings apply immediately. Already-sent reminders stay recorded so you are
              never double-notified.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
