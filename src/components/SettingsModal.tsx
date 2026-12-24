import { useRef, useState } from 'react';
import type {
  EnableNotificationsResult,
  MissedGraceMinutes,
  NotificationPermissionState,
  Settings,
} from '../types';
import { MISSED_GRACE_OPTIONS } from '../lib/tasks';
import { useOverlay } from '../lib/useOverlay';
import {
  BellIcon,
  ChevronDownIcon,
  ClockIcon,
  RotateCcwIcon,
  SettingsIcon,
  TrashIcon,
  XIcon,
} from './Icons';

interface SettingsModalProps {
  open: boolean;
  settings: Settings;
  permission: NotificationPermissionState;
  completedCount: number;
  onClose: () => void;
  onChangeName: (name: string) => void;
  onEnableNotifications: () => Promise<EnableNotificationsResult>;
  onDisableNotifications: () => void;
  onUpdateGrace: (minutes: MissedGraceMinutes) => void;
  onSendTestReminder: () => void;
  onClearCompleted: () => void;
  onRestoreSamples: () => void;
}

export function SettingsModal({
  open,
  settings,
  permission,
  completedCount,
  onClose,
  onChangeName,
  onEnableNotifications,
  onDisableNotifications,
  onUpdateGrace,
  onSendTestReminder,
  onClearCompleted,
  onRestoreSamples,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLElement>(null);
  useOverlay(open, onClose, dialogRef);
  const [toggling, setToggling] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null);

  if (!open) return null;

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

  return (
    <div
      className="overlay modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="modal settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="modal-header">
          <div className="modal-title-row">
            <span className="modal-icon" aria-hidden="true">
              <SettingsIcon size={21} />
            </span>
            <div>
              <h2 id="settings-title">Settings</h2>
              <p>Make TodoPro feel like yours. Changes save automatically.</p>
            </div>
          </div>
          <button type="button" className="icon-close" aria-label="Close settings" onClick={onClose}>
            <XIcon size={20} />
          </button>
        </header>

        <div className="modal-body settings-body">
          <section className="settings-section" aria-labelledby="profile-heading">
            <h3 id="profile-heading" className="settings-section-title">
              Profile
            </h3>
            <label className="field-label" htmlFor="settings-name">
              What should we call you?
            </label>
            <input
              id="settings-name"
              className="text-field"
              type="text"
              value={settings.name}
              maxLength={24}
              placeholder="Your name"
              autoComplete="given-name"
              onChange={(event) => onChangeName(event.target.value)}
              autoFocus
            />
            <p className="field-help">Used in your daily greeting.</p>
          </section>

          <section className="settings-section" aria-labelledby="notifications-heading">
            <h3 id="notifications-heading" className="settings-section-title">
              Notifications
            </h3>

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
                    In-app reminders always run while TodoPro is open. Turn this on to get
                    browser alerts too, including when this tab is in the background.
                  </p>
                </div>
              </div>

              {note && (
                <p className={`notify-note ${note.tone}`} aria-live="polite">
                  {note.text}
                </p>
              )}

              <div className="settings-divider" />

              <div className="grace-row">
                <div className="grace-copy">
                  <span className="field-label" id="grace-label">
                    Missed follow-up timing
                  </span>
                  <p className="field-help">
                    If a task is still incomplete after this delay, we send a missed reminder.
                  </p>
                </div>
                <div className="select-wrap">
                  <select
                    className="select-field"
                    aria-labelledby="grace-label"
                    value={settings.missedGraceMinutes}
                    onChange={(event) =>
                      onUpdateGrace(Number(event.target.value) as MissedGraceMinutes)
                    }
                  >
                    {MISSED_GRACE_OPTIONS.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {minutes} {minutes === 1 ? 'minute' : 'minutes'}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon size={16} className="select-caret" />
                </div>
              </div>

              <div className="settings-divider" />

              <div className="test-row">
                <button type="button" className="btn-soft" onClick={onSendTestReminder}>
                  <BellIcon size={17} />
                  Send test reminder
                </button>
                <p className="field-help">
                  Preview how reminders look. If you reopen TodoPro after a due time, missed
                  tasks are flagged right away.
                </p>
              </div>
            </div>
          </section>

          <section className="settings-section" aria-labelledby="data-heading">
            <h3 id="data-heading" className="settings-section-title">
              Your data
            </h3>
            <div className="data-actions">
              <button
                type="button"
                className="data-btn"
                disabled={completedCount === 0}
                onClick={onClearCompleted}
              >
                <span className="data-btn-icon" aria-hidden="true">
                  <TrashIcon size={18} />
                </span>
                <span className="data-btn-copy">
                  <span className="data-btn-title">Clear completed</span>
                  <span className="data-btn-sub">
                    Remove {completedCount} finished {completedCount === 1 ? 'task' : 'tasks'} from
                    your list and activity history.
                  </span>
                </span>
              </button>

              <button type="button" className="data-btn" onClick={onRestoreSamples}>
                <span className="data-btn-icon" aria-hidden="true">
                  <RotateCcwIcon size={18} />
                </span>
                <span className="data-btn-copy">
                  <span className="data-btn-title">Restore sample tasks</span>
                  <span className="data-btn-sub">
                    Replace your current tasks with the original four sample tasks.
                  </span>
                </span>
              </button>
            </div>
            <p className="field-help data-note">
              <ClockIcon size={14} />
              TodoPro stores your tasks and settings only in this browser.
            </p>
          </section>
        </div>

        <footer className="modal-footer">
          <span className="footer-hint">Private by design — nothing leaves this device.</span>
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}
