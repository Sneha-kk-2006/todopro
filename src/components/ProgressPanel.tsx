import { useRef } from 'react';
import type { ProgressStats } from '../lib/tasks';
import { formatDueLabel } from '../lib/date';
import { useOverlay } from '../lib/useOverlay';
import type { Task } from '../types';
import {
  AlertTriangleIcon,
  CalendarCheckIcon,
  CheckIcon,
  ClockIcon,
  FlameIcon,
  PencilIcon,
  SparklesIcon,
  TargetIcon,
  XIcon,
} from './Icons';

interface ProgressPanelProps {
  open: boolean;
  name: string;
  now: number;
  stats: ProgressStats;
  onClose: () => void;
  onCompleteTask: (id: string) => void;
  onRescheduleTask: (task: Task) => void;
}

const RING_RADIUS = 48;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function getHeroHeadline(stats: ProgressStats): string {
  if (stats.total === 0) return 'A fresh start';
  if (stats.active === 0) return 'List cleared!';
  if (stats.completionRate >= 75) return 'Almost there';
  if (stats.completionRate >= 40) return 'Great momentum';
  if (stats.completionRate > 0) return 'Nice start';
  return 'Ready when you are';
}

export function ProgressPanel({
  open,
  name,
  now,
  stats,
  onClose,
  onCompleteTask,
  onRescheduleTask,
}: ProgressPanelProps) {
  const drawerRef = useRef<HTMLElement>(null);
  useOverlay(open, onClose, drawerRef);

  if (!open) return null;

  const maxWeekCount = Math.max(1, ...stats.weekly.map((day) => day.count));
  const displayName = name.trim() || 'there';
  const ringOffset = RING_CIRCUMFERENCE * (1 - stats.completionRate / 100);

  return (
    <div
      className="overlay progress-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className="drawer progress-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="progress-title"
      >
        <header className="drawer-header">
          <div>
            <span className="drawer-eyebrow">
              <TargetIcon size={15} />
              Progress
            </span>
            <h2 id="progress-title">Your progress</h2>
            <p>A clear view of how you&apos;re doing, {displayName}.</p>
          </div>
          <button
            type="button"
            className="icon-close"
            aria-label="Close progress"
            onClick={onClose}
            autoFocus
          >
            <XIcon size={20} />
          </button>
        </header>

        <div className="drawer-body">
          <section className="progress-hero" aria-label="Overall completion">
            <div className="hero-orbit orbit-one" aria-hidden="true" />
            <div className="hero-orbit orbit-two" aria-hidden="true" />
            <div className="progress-ring-wrap">
              <svg viewBox="0 0 120 120" width="118" height="118" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="10"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 60 60)"
                  style={{
                    transition: 'stroke-dashoffset 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                    opacity: stats.completionRate === 0 ? 0 : 1,
                  }}
                />
              </svg>
              <div className="progress-ring-center">
                <span className="ring-value">{stats.completionRate}%</span>
                <span className="ring-caption">complete</span>
              </div>
            </div>

            <div className="progress-hero-copy">
              <span className="hero-kicker">Overall progress</span>
              <h3>{getHeroHeadline(stats)}</h3>
              <p>
                {stats.completed} of {stats.total} {stats.total === 1 ? 'task' : 'tasks'}{' '}
                completed
              </p>
            </div>
          </section>

          <section className="stat-grid" aria-label="Task summary">
            <div className="stat-tile done">
              <span className="stat-icon" aria-hidden="true">
                <CheckIcon size={18} strokeWidth={2.8} />
              </span>
              <span className="stat-value">{stats.completed}</span>
              <span className="stat-label">Completed</span>
            </div>
            <div className="stat-tile active">
              <span className="stat-icon" aria-hidden="true">
                <ClockIcon size={18} />
              </span>
              <span className="stat-value">{stats.active}</span>
              <span className="stat-label">In progress</span>
            </div>
            <div className={`stat-tile missed${stats.missedCount > 0 ? ' alerting' : ''}`}>
              <span className="stat-icon" aria-hidden="true">
                <AlertTriangleIcon size={18} />
              </span>
              <span className="stat-value">{stats.missedCount}</span>
              <span className="stat-label">Missed</span>
            </div>
          </section>

          {stats.dueNowCount > 0 && (
            <div className="due-now-note" role="status">
              <ClockIcon size={16} />
              <span>
                {stats.dueNowCount === 1
                  ? '1 task is due right now. You still have a short grace period before it counts as missed.'
                  : `${stats.dueNowCount} tasks are due right now. You still have a short grace period before they count as missed.`}
              </span>
            </div>
          )}

          <section className="panel-card" aria-labelledby="today-focus-title">
            <div className="panel-card-head">
              <div>
                <h3 id="today-focus-title">Today&apos;s focus</h3>
                <p>Completed today + tasks still due today or overdue.</p>
              </div>
              <span className="focus-fraction">
                {stats.doneToday} of {stats.todayTotal}
              </span>
            </div>
            <div
              className="progress-bar"
              role="progressbar"
              aria-label="Today's focus progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={stats.todayRate}
            >
              <span style={{ width: `${stats.todayRate}%` }} />
            </div>
            <div className="focus-caption">
              <span>
                {stats.todayTotal === 0
                  ? "Nothing on today's plate yet"
                  : `${stats.todayRate}% of today's workload done`}
              </span>
              <span>
                {stats.dueTodayCount} due today
              </span>
            </div>
          </section>

          <section className="panel-card" aria-labelledby="weekly-title">
            <div className="panel-card-head">
              <div>
                <h3 id="weekly-title">Last 7 days</h3>
                <p>
                  {stats.weekCompleted} {stats.weekCompleted === 1 ? 'task' : 'tasks'} completed
                  this week
                </p>
              </div>
              <span className={`streak-badge${stats.streak > 0 ? ' active' : ''}`}>
                <FlameIcon size={15} />
                {stats.streak > 0 ? `${stats.streak}-day streak` : 'Start a streak'}
              </span>
            </div>

            <div
              className="week-chart"
              role="img"
              aria-label={`Tasks completed in the last 7 days: ${stats.weekly
                .map((day) => `${day.weekday} ${day.count}`)
                .join(', ')}`}
            >
              {stats.weekly.map((day) => {
                const barHeight =
                  day.count === 0
                    ? 6
                    : Math.max(16, Math.round((day.count / maxWeekCount) * 92));
                return (
                  <div
                    key={day.ts}
                    className={`week-col${day.isToday ? ' today' : ''}`}
                    aria-hidden="true"
                  >
                    <div className="week-bar-area">
                      {day.count > 0 && <span className="week-count">{day.count}</span>}
                      <span className="week-bar" style={{ height: `${barHeight}px` }} />
                    </div>
                    <span className="week-day">{day.weekday}</span>
                    <span className="week-date">{day.dayNumber}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel-card" aria-labelledby="attention-title">
            <div className="panel-card-head">
              <div>
                <h3 id="attention-title">Needs attention</h3>
                <p>Tasks past their due time and still open.</p>
              </div>
              {stats.missedCount > 0 && (
                <span className="count-chip rose">{stats.missedCount}</span>
              )}
            </div>

            {stats.missedTasks.length === 0 ? (
              <div className="all-clear">
                <span className="all-clear-icon" aria-hidden="true">
                  <CheckIcon size={15} strokeWidth={2.8} />
                </span>
                <span>Nothing missed — you&apos;re all caught up.</span>
              </div>
            ) : (
              <ul className="missed-list">
                {stats.missedTasks.map((task) => {
                  if (task.dueAt === null) return null;
                  return (
                    <li key={task.id} className="missed-row">
                      <div className="missed-copy">
                        <span className="missed-title">{task.title}</span>
                        <span className="missed-due">
                          <ClockIcon size={13} />
                          Was due {formatDueLabel(task.dueAt, now)}
                        </span>
                      </div>
                      <div className="missed-actions">
                        <button
                          type="button"
                          className="mini-btn done"
                          onClick={() => onCompleteTask(task.id)}
                        >
                          <CheckIcon size={14} strokeWidth={2.8} />
                          Done
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => onRescheduleTask(task)}
                        >
                          <PencilIcon size={13} />
                          Reschedule
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {stats.nextTask && stats.nextTask.dueAt !== null && (
            <section className="next-up-card" aria-label="Next up">
              <span className="next-up-icon" aria-hidden="true">
                <CalendarCheckIcon size={21} />
              </span>
              <div className="next-up-copy">
                <span className="next-up-kicker">Next up</span>
                <h3>{stats.nextTask.title}</h3>
                <p>
                  <ClockIcon size={13} />
                  {formatDueLabel(stats.nextTask.dueAt, now)}
                </p>
              </div>
            </section>
          )}

          <div className="insight-box">
            <span className="insight-icon" aria-hidden="true">
              <SparklesIcon size={19} />
            </span>
            <div>
              <h3>A little nudge</h3>
              <p>{stats.insight}</p>
            </div>
          </div>

          <p className="drawer-footnote">
            Progress updates automatically as you complete, miss or reschedule tasks.
          </p>
        </div>
      </aside>
    </div>
  );
}
