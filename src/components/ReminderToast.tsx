import { useEffect, useState } from 'react';
import type { ReminderToastData } from '../types';
import { AlertBellArt } from './Illustrations';
import { ArrowRightIcon, CheckIcon, PencilIcon, SnoozeIcon, XIcon } from './Icons';

interface ReminderToastProps {
  toast: ReminderToastData;
  onDismiss: (id: string) => void;
  onMarkDone?: (toast: ReminderToastData) => void;
  onSnooze?: (toast: ReminderToastData) => void;
  onReschedule?: (toast: ReminderToastData) => void;
  onOpenTimetable?: (toast: ReminderToastData) => void;
}

function getDuration(type: ReminderToastData['type']): number {
  switch (type) {
    case 'preview':
      return 16_000;
    case 'missed':
      return 24_000;
    case 'test':
      return 11_000;
    case 'plan-created':
      return 10_000;
    case 'schedule-update':
      return 26_000;
    case 'study-after':
      return 22_000;
    case 'study-before':
    case 'reminder':
    default:
      return 18_000;
  }
}

export function ReminderToast({
  toast,
  onDismiss,
  onMarkDone,
  onSnooze,
  onReschedule,
  onOpenTimetable,
}: ReminderToastProps) {
  const [paused, setPaused] = useState(false);
  const duration = getDuration(toast.type);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDismiss, paused, toast.id]);

  const isMissed = toast.type === 'missed';
  const canActTask = Boolean(toast.taskId) && (toast.type === 'reminder' || isMissed);
  const isStudyToast =
    toast.type === 'study-before' ||
    toast.type === 'study-after' ||
    toast.type === 'schedule-update' ||
    toast.type === 'plan-created';
  const canOpenPlan = Boolean(toast.timetableId) && isStudyToast && Boolean(onOpenTimetable);

  let planActionLabel = 'Open timetable';
  let planActionPrimary = true;
  if (toast.type === 'study-before') {
    planActionLabel = 'Open timetable';
    planActionPrimary = false;
  } else if (toast.type === 'study-after') {
    planActionLabel = 'Finish topics';
  } else if (toast.type === 'schedule-update') {
    planActionLabel = 'Review schedule';
  } else if (toast.type === 'plan-created') {
    planActionLabel = 'View timetable';
  }

  return (
    <article
      className={`toast-card ${toast.type}`}
      role="alert"
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="toast-bell" aria-hidden="true">
        <AlertBellArt />
      </div>

      <div className="toast-content">
        <h2 className="toast-title">{toast.title}</h2>
        <p className="toast-task">{toast.taskTitle}</p>
        <p className="toast-message">{toast.message}</p>

        {canActTask && (
          <div className="toast-actions">
            {onMarkDone && (
              <button
                type="button"
                className="toast-action primary"
                onClick={() => onMarkDone(toast)}
              >
                <CheckIcon size={14} strokeWidth={2.8} />
                Mark done
              </button>
            )}
            {isMissed
              ? onReschedule && (
                  <button
                    type="button"
                    className="toast-action"
                    onClick={() => onReschedule(toast)}
                  >
                    <PencilIcon size={13} />
                    Reschedule
                  </button>
                )
              : onSnooze && (
                  <button
                    type="button"
                    className="toast-action"
                    onClick={() => onSnooze(toast)}
                  >
                    <SnoozeIcon size={14} />
                    Snooze 10 min
                  </button>
                )}
          </div>
        )}

        {canOpenPlan && (
          <div className="toast-actions">
            <button
              type="button"
              className={`toast-action${planActionPrimary ? ' primary' : ''}`}
              onClick={() => onOpenTimetable?.(toast)}
            >
              {planActionLabel}
              <ArrowRightIcon size={13} />
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className="toast-close"
        aria-label={`Dismiss: ${toast.title}`}
        title="Dismiss"
        onClick={() => onDismiss(toast.id)}
      >
        <XIcon size={18} />
      </button>
    </article>
  );
}
