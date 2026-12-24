import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { EnableNotificationsResult } from '../types';
import {
  HOUR_MS,
  formatDateLabel,
  formatTime,
  fromDateTimeInputs,
  toDateInputValue,
  toTimeInputValue,
  todayAt7pm,
  tomorrowAt9am,
} from '../lib/date';
import {
  AlertTriangleIcon,
  BellIcon,
  BellOffIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  InfoIcon,
  PlusIcon,
} from './Icons';

type ReminderChoice =
  | { kind: 'none' }
  | { kind: 'today' }
  | { kind: 'tomorrow' }
  | { kind: 'custom'; date: string; time: string };

interface AddTaskBarProps {
  now: number;
  focusSignal: number;
  notificationsOn: boolean;
  onEnableNotifications: () => Promise<EnableNotificationsResult>;
  onDisableNotifications: () => void;
  onAddTask: (input: {
    title: string;
    dueAt: number | null;
    reminderEnabled: boolean;
  }) => void;
}

function getDefaultCustom(now: number): { date: string; time: string } {
  const d = new Date(now + HOUR_MS);
  d.setSeconds(0, 0);
  if (d.getMinutes() < 30) {
    d.setMinutes(30, 0, 0);
  } else {
    d.setHours(d.getHours() + 1, 0, 0, 0);
  }
  return { date: toDateInputValue(d.getTime()), time: toTimeInputValue(d.getTime()) };
}

export function AddTaskBar({
  now,
  focusSignal,
  notificationsOn,
  onEnableNotifications,
  onDisableNotifications,
  onAddTask,
}: AddTaskBarProps) {
  const [title, setTitle] = useState('');
  const [choice, setChoice] = useState<ReminderChoice>({ kind: 'none' });
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customDate, setCustomDate] = useState(() => getDefaultCustom(now).date);
  const [customTime, setCustomTime] = useState(() => getDefaultCustom(now).time);
  const [customError, setCustomError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [permissionNote, setPermissionNote] = useState<{
    tone: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);

  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const shakeTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (focusSignal === 0) return;
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [focusSignal]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (fieldRef.current && !fieldRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const quickToday = todayAt7pm(now);
  const quickTomorrow = tomorrowAt9am(now);
  const isTodayPassed = quickToday <= now;
  const customTimestamp = fromDateTimeInputs(customDate, customTime);

  const customChoiceTimestamp =
    choice.kind === 'custom' ? fromDateTimeInputs(choice.date, choice.time) : null;

  let triggerTitle = 'Set Reminder';
  let triggerSub = 'e.g. Today, 7:00 PM';
  if (choice.kind === 'today') {
    triggerTitle = 'Today';
    triggerSub = `at ${formatTime(quickToday)}`;
  } else if (choice.kind === 'tomorrow') {
    triggerTitle = 'Tomorrow';
    triggerSub = `at ${formatTime(quickTomorrow)}`;
  } else if (choice.kind === 'custom' && customChoiceTimestamp !== null) {
    triggerTitle = formatDateLabel(customChoiceTimestamp, now);
    triggerSub = `at ${formatTime(customChoiceTimestamp)}`;
  }

  const closePopover = () => {
    setOpen(false);
    setCustomOpen(false);
    setCustomError(null);
    setPermissionNote(null);
  };

  const handleTriggerClick = () => {
    if (open) closePopover();
    else setOpen(true);
  };

  const selectChoice = (next: ReminderChoice) => {
    setChoice(next);
    closePopover();
  };

  const handleCustomClick = () => {
    if (!customOpen) {
      if (choice.kind === 'custom') {
        setCustomDate(choice.date);
        setCustomTime(choice.time);
      } else {
        // If the app has been open for a while, refresh a stale default so it
        // doesn't point at a time that has already passed.
        const current = fromDateTimeInputs(customDate, customTime);
        if (current === null || current <= Date.now()) {
          const next = getDefaultCustom(Date.now());
          setCustomDate(next.date);
          setCustomTime(next.time);
        }
      }
    }
    setCustomError(null);
    setCustomOpen((value) => !value);
  };

  const applyCustom = () => {
    const ts = fromDateTimeInputs(customDate, customTime);
    if (ts === null) {
      setCustomError('Choose a valid date and time.');
      return;
    }
    selectChoice({ kind: 'custom', date: customDate, time: customTime });
  };

  const handleToggleNotifications = async () => {
    if (toggling) return;
    if (notificationsOn) {
      onDisableNotifications();
      setPermissionNote(null);
      return;
    }

    setToggling(true);
    try {
      const result = await onEnableNotifications();
      if (result.ok) {
        setPermissionNote({ tone: 'ok', text: 'Browser notifications are on.' });
      } else if (result.reason === 'denied') {
        setPermissionNote({
          tone: 'error',
          text: 'Blocked by your browser. Allow notifications in site settings to turn this on.',
        });
      } else if (result.reason === 'unsupported') {
        setPermissionNote({
          tone: 'error',
          text: "This browser doesn't support notifications. In-app reminders still work.",
        });
      } else if (result.reason === 'dismissed') {
        setPermissionNote({
          tone: 'warn',
          text: 'Permission was dismissed. Toggle again whenever you are ready.',
        });
      } else {
        setPermissionNote({
          tone: 'warn',
          text: "We couldn't turn on browser notifications. In-app reminders still work.",
        });
      }
    } finally {
      setToggling(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      setError('Please type a task first.');
      setShake(false);
      window.requestAnimationFrame(() => setShake(true));
      if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setShake(false), 450);
      inputRef.current?.focus();
      return;
    }

    let dueAt: number | null = null;
    if (choice.kind === 'today') dueAt = quickToday;
    else if (choice.kind === 'tomorrow') dueAt = quickTomorrow;
    else if (choice.kind === 'custom') {
      dueAt = fromDateTimeInputs(choice.date, choice.time);
    }

    onAddTask({
      title: trimmed,
      dueAt,
      reminderEnabled: dueAt !== null,
    });

    setTitle('');
    setChoice({ kind: 'none' });
    setError(null);
    closePopover();
    inputRef.current?.focus();
  };

  const optionBadge = isTodayPassed ? (
    <span className="option-badge warn">Passed</span>
  ) : null;

  return (
    <div className="add-area">
      <form
        className={`add-bar${shake ? ' shake' : ''}${error ? ' has-error' : ''}`}
        onSubmit={handleSubmit}
        noValidate
      >
        <span className="add-check" aria-hidden="true" />

        <input
          ref={inputRef}
          className="add-input"
          type="text"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError(null);
          }}
          placeholder="Add a new task..."
          aria-label="New task title"
          aria-invalid={error ? true : undefined}
          maxLength={140}
          autoComplete="off"
          enterKeyHint="done"
        />

        <span className="add-divider add-divider-input" aria-hidden="true" />

        <div className="reminder-field" ref={fieldRef}>
          <button
            ref={triggerRef}
            type="button"
            className={`reminder-trigger${open ? ' open' : ''}${
              choice.kind !== 'none' ? ' has-reminder' : ''
            }`}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={`Reminder: ${triggerTitle}${choice.kind !== 'none' ? `, ${triggerSub}` : ''}`}
            onClick={handleTriggerClick}
          >
            <BellIcon size={24} className="reminder-trigger-icon" />
            <span className="reminder-trigger-text">
              <span className="reminder-trigger-title">{triggerTitle}</span>
              <span className="reminder-trigger-sub">{triggerSub}</span>
            </span>
            <ChevronDownIcon size={19} className="reminder-chevron" />
          </button>

          {open && (
            <div className="reminder-popover" role="dialog" aria-label="Reminder options">
              <div className="popover-heading">
                <BellIcon size={21} />
                <span>Reminder</span>
              </div>

              <div className="popover-options">
                <button
                  type="button"
                  className={`reminder-option${choice.kind === 'none' ? ' selected' : ''}`}
                  onClick={() => selectChoice({ kind: 'none' })}
                >
                  <BellOffIcon size={21} />
                  <span className="option-label">No Reminder</span>
                  {choice.kind === 'none' && <CheckIcon size={18} className="option-check" />}
                </button>

                <button
                  type="button"
                  className={`reminder-option${choice.kind === 'today' ? ' selected' : ''}`}
                  onClick={() => selectChoice({ kind: 'today' })}
                >
                  <ClockIcon size={21} />
                  <span className="option-label">Today at 7:00 PM</span>
                  {optionBadge}
                  {choice.kind === 'today' && <CheckIcon size={18} className="option-check" />}
                </button>

                <button
                  type="button"
                  className={`reminder-option${choice.kind === 'tomorrow' ? ' selected' : ''}`}
                  onClick={() => selectChoice({ kind: 'tomorrow' })}
                >
                  <CalendarIcon size={21} />
                  <span className="option-label">Tomorrow at 9:00 AM</span>
                  {choice.kind === 'tomorrow' && <CheckIcon size={18} className="option-check" />}
                </button>

                <button
                  type="button"
                  className={`reminder-option${
                    choice.kind === 'custom' && !customOpen ? ' selected' : ''
                  }${customOpen ? ' expanded' : ''}`}
                  aria-expanded={customOpen}
                  onClick={handleCustomClick}
                >
                  <CalendarIcon size={21} />
                  <span className="option-label">Custom Date &amp; Time</span>
                  {choice.kind === 'custom' && !customOpen && (
                    <CheckIcon size={18} className="option-check" />
                  )}
                  <ChevronDownIcon
                    size={17}
                    className={`option-caret${customOpen ? ' rotated' : ''}`}
                  />
                </button>
              </div>

              {customOpen && (
                <div
                  className="custom-panel"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      event.stopPropagation();
                      applyCustom();
                    }
                  }}
                >
                  <label className="custom-field">
                    <span>Date</span>
                    <input
                      type="date"
                      value={customDate}
                      onChange={(event) => {
                        setCustomDate(event.target.value);
                        setCustomError(null);
                      }}
                    />
                  </label>
                  <label className="custom-field">
                    <span>Time</span>
                    <input
                      type="time"
                      value={customTime}
                      onChange={(event) => {
                        setCustomTime(event.target.value);
                        setCustomError(null);
                      }}
                    />
                  </label>
                  {customTimestamp !== null && customTimestamp <= now && (
                    <p className="custom-hint">
                      <InfoIcon size={14} />
                      That time has already passed. The task will start as missed.
                    </p>
                  )}
                  {customError && (
                    <p className="custom-error" role="alert">
                      {customError}
                    </p>
                  )}
                  <button type="button" className="custom-apply" onClick={applyCustom}>
                    Set Reminder
                  </button>
                </div>
              )}

              <div className="popover-divider" />

              <div className="notify-row">
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsOn}
                  aria-label="Enable browser notifications"
                  disabled={toggling}
                  className={`switch${notificationsOn ? ' on' : ''}`}
                  onClick={handleToggleNotifications}
                >
                  <span className="switch-thumb" />
                </button>
                <div className="notify-copy">
                  <div className="notify-title">Enable Notifications</div>
                  <div className="notify-sub">Get notified even if you miss it</div>
                  {permissionNote && (
                    <p className={`notify-note ${permissionNote.tone}`} aria-live="polite">
                      {permissionNote.text}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <span className="add-divider add-divider-button" aria-hidden="true" />

        <button type="submit" className="add-button">
          <PlusIcon size={21} strokeWidth={2.7} />
          <span>Add</span>
        </button>
      </form>

      {error && (
        <p className="add-error" role="alert">
          <AlertTriangleIcon size={15} />
          {error}
        </p>
      )}
    </div>
  );
}
