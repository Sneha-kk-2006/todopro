import type {
  EnableNotificationsResult,
  NotificationPermissionState,
  PageId,
  Settings,
} from '../types';
import {
  BellIcon,
  ChevronRightIcon,
  ClockIcon,
  InfoIcon,
  RotateCcwIcon,
  SettingsIcon,
  TrashIcon,
} from './Icons';
import { PageHeader } from './PageHeader';

interface SettingsPageProps {
  settings: Settings;
  permission: NotificationPermissionState;
  completedCount: number;
  pendingCount: number;
  timetableCount: number;
  onChangeName: (name: string) => void;
  onBlurName: () => void;
  onEnableNotifications: () => Promise<EnableNotificationsResult>;
  onNavigate: (page: PageId) => void;
  onClearCompleted: () => void;
  onRestoreSamples: () => void;
}

export function SettingsPage({
  settings,
  permission,
  completedCount,
  pendingCount,
  timetableCount,
  onChangeName,
  onBlurName,
  onNavigate,
  onClearCompleted,
  onRestoreSamples,
}: SettingsPageProps) {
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

  return (
    <div className="page-body settings-page">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        subtitle="Make TodoPro feel like yours. Every change saves automatically in this browser."
      />

      <div className="settings-page-grid">
        <div className="settings-col">
          <section className="form-card" aria-labelledby="settings-profile-title">
            <div className="form-card-head">
              <span className="form-card-icon" aria-hidden="true">
                <SettingsIcon size={17} />
              </span>
              <div>
                <h2 id="settings-profile-title">Profile</h2>
                <p>How TodoPro greets you on the dashboard and in progress views.</p>
              </div>
            </div>

            <div className="field-stack">
              <label className="form-field" htmlFor="settings-name">
                <span className="field-label">What should we call you?</span>
                <input
                  id="settings-name"
                  className="text-field"
                  type="text"
                  value={settings.name}
                  maxLength={24}
                  placeholder="Your name"
                  autoComplete="given-name"
                  onChange={(event) => onChangeName(event.target.value)}
                  onBlur={onBlurName}
                />
              </label>
              <p className="field-help">
                Used in your daily greeting. Leave it blank and we&apos;ll keep calling you Sneha.
              </p>
            </div>
          </section>

          <section className="form-card" aria-labelledby="settings-notify-title">
            <div className="form-card-head">
              <span className="form-card-icon" aria-hidden="true">
                <BellIcon size={17} />
              </span>
              <div>
                <h2 id="settings-notify-title">Reminders &amp; notifications</h2>
                <p>Your reminder channels and timing live on the dedicated page.</p>
              </div>
            </div>

            <div className="settings-summary-list">
              <div className="settings-summary-row">
                <div>
                  <span className="field-label">Browser notifications</span>
                  <p className="field-help">
                    {notificationsOn
                      ? 'On — alerts also appear outside this tab.'
                      : 'Off — in-app reminders still run while TodoPro is open.'}
                  </p>
                </div>
                <span className={`status-pill ${statusTone}`}>{statusLabel}</span>
              </div>
              <div className="settings-divider" />
              <div className="settings-summary-row">
                <div>
                  <span className="field-label">Smart reminder timing</span>
                  <p className="field-help">
                    Task missed follow-up after {settings.missedGraceMinutes}{' '}
                    {settings.missedGraceMinutes === 1 ? 'minute' : 'minutes'} · study reminder{' '}
                    {settings.studyLeadMinutes} min before · study check-in{' '}
                    {settings.studyFollowUpMinutes} min after.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => onNavigate('reminders')}
                >
                  Manage reminders
                  <ChevronRightIcon size={14} />
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="settings-col">
          <section className="form-card" aria-labelledby="settings-data-title">
            <div className="form-card-head">
              <span className="form-card-icon" aria-hidden="true">
                <TrashIcon size={17} />
              </span>
              <div>
                <h2 id="settings-data-title">Your data</h2>
                <p>Everything is stored only in this browser — nothing leaves your device.</p>
              </div>
            </div>

            <div className="data-actions">
              <button
                type="button"
                className="data-btn"
                disabled={completedCount === 0}
                onClick={onClearCompleted}
              >
                <span className="data-btn-icon" aria-hidden="true">
                  <TrashIcon size={16} />
                </span>
                <span className="data-btn-copy">
                  <span className="data-btn-title">Clear completed tasks</span>
                  <span className="data-btn-sub">
                    Remove {completedCount} finished {completedCount === 1 ? 'task' : 'tasks'} from
                    your list and activity history. Study plans are not affected.
                  </span>
                </span>
              </button>

              <button type="button" className="data-btn" onClick={onRestoreSamples}>
                <span className="data-btn-icon" aria-hidden="true">
                  <RotateCcwIcon size={16} />
                </span>
                <span className="data-btn-copy">
                  <span className="data-btn-title">Restore sample tasks</span>
                  <span className="data-btn-sub">
                    Replace your current tasks with the original four sample tasks. Study plans and
                    settings stay as they are.
                  </span>
                </span>
              </button>
            </div>

            <p className="field-help data-note">
              <ClockIcon size={13} />
              TodoPro stores tasks, timetables and settings in this browser&apos;s local storage.
            </p>
          </section>

          <section className="form-card about-card" aria-labelledby="settings-about-title">
            <div className="form-card-head">
              <span className="form-card-icon" aria-hidden="true">
                <InfoIcon size={17} />
              </span>
              <div>
                <h2 id="settings-about-title">At a glance</h2>
                <p>A quick snapshot of what&apos;s saved right now.</p>
              </div>
            </div>

            <div className="about-stats">
              <div className="about-stat">
                <span className="about-stat-value">{pendingCount}</span>
                <span className="about-stat-label">Open tasks</span>
              </div>
              <div className="about-stat">
                <span className="about-stat-value">{completedCount}</span>
                <span className="about-stat-label">Completed tasks</span>
              </div>
              <div className="about-stat">
                <span className="about-stat-value">{timetableCount}</span>
                <span className="about-stat-label">Study timetables</span>
              </div>
            </div>

            <p className="field-help">
              Smart Todo + Study Timetable Planner keeps personal tasks and study plans connected
              but separate, so each stays clear and easy to manage.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
