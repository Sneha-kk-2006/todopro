import { useMemo } from 'react';
import type { PageId, Task, Timetable } from '../types';
import { DAY_MS, formatDueLabel } from '../lib/date';
import { getTimetableStats } from '../lib/study';
import type { ProgressStats } from '../lib/tasks';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CalendarCheckIcon,
  CheckIcon,
  CheckCircleIcon,
  ClockIcon,
  FlameIcon,
  LayersIcon,
  PencilIcon,
  SparklesIcon,
  TargetIcon,
} from './Icons';
import { PageHeader } from './PageHeader';

interface ProgressPageProps {
  now: number;
  name: string;
  timetables: Timetable[];
  stats: ProgressStats;
  onCompleteTask: (id: string) => void;
  onRescheduleTask: (task: Task) => void;
  onOpenTimetable: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

const RING_RADIUS = 46;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function getHeroHeadline(stats: ProgressStats): string {
  if (stats.total === 0) return 'A fresh start';
  if (stats.active === 0) return 'List cleared!';
  if (stats.completionRate >= 75) return 'Almost there';
  if (stats.completionRate >= 40) return 'Great momentum';
  if (stats.completionRate > 0) return 'Nice start';
  return 'Ready when you are';
}

export function ProgressPage({
  now,
  name,
  timetables,
  stats,
  onCompleteTask,
  onRescheduleTask,
  onOpenTimetable,
  onNavigate,
}: ProgressPageProps) {
  const displayName = name.trim() || 'there';

  const planSummaries = useMemo(
    () => timetables.map((timetable) => ({ timetable, stats: getTimetableStats(timetable, now) })),
    [timetables, now],
  );

  const study = useMemo(() => {
    const items = timetables.flatMap((timetable) =>
      timetable.days.flatMap((day) => day.items),
    );
    const completed = items.filter((item) => item.status === 'completed');
    const total = items.length;
    const done = completed.length;
    const weekly = stats.weekly.map((day) => {
      const start = day.ts;
      const end = start + DAY_MS - 1;
      const count = completed.filter(
        (item) => item.completedAt !== null && item.completedAt >= start && item.completedAt <= end,
      ).length;
      return { ts: day.ts, count };
    });
    return {
      total,
      done,
      pending: total - done,
      percent: total === 0 ? 0 : Math.round((done / total) * 100),
      weekly,
      weekDone: weekly.reduce((sum, day) => sum + day.count, 0),
      revised: items.filter((item) => item.kind === 'revision').length,
      moved: items.filter((item) => item.carriedFromDay !== null).length,
    };
  }, [timetables, stats.weekly]);

  const adjustedPlans = planSummaries.filter((summary) => summary.stats.adjusted);
  const extraDaysTotal = planSummaries.reduce(
    (sum, summary) => sum + summary.stats.extraDaysRequired,
    0,
  );
  const maxWeekCount = Math.max(
    1,
    ...stats.weekly.map((day, index) => day.count + study.weekly[index].count),
  );
  const taskRingOffset = RING_CIRCUMFERENCE * (1 - stats.completionRate / 100);
  const studyRingOffset = RING_CIRCUMFERENCE * (1 - study.percent / 100);

  let studyHeadline = 'No study plans yet';
  if (study.total > 0) {
    if (study.done === study.total) studyHeadline = 'Every topic complete!';
    else if (study.percent >= 60) studyHeadline = 'Strong study rhythm';
    else if (study.percent > 0) studyHeadline = 'Building momentum';
    else studyHeadline = 'Ready to begin';
  }

  return (
    <div className="page-body progress-page">
      <PageHeader
        eyebrow="Your momentum"
        title="Progress Tracker"
        subtitle={`A clear view of your tasks and study plans, ${displayName}. Everything updates automatically as you complete, miss or reschedule.`}
        actions={
          <>
            <button type="button" className="btn-soft" onClick={() => onNavigate('tasks')}>
              <TargetIcon size={15} />
              Open My Tasks
            </button>
            <button type="button" className="btn-primary" onClick={() => onNavigate('create')}>
              <SparklesIcon size={15} />
              New timetable
            </button>
          </>
        }
      />

      <div className="prog-hero-grid">
        <section className="progress-hero" aria-label="Task completion">
          <div className="hero-orbit orbit-one" aria-hidden="true" />
          <div className="hero-orbit orbit-two" aria-hidden="true" />
          <div className="progress-ring-wrap">
            <svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true">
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
                strokeDashoffset={taskRingOffset}
                transform="rotate(-90 60 60)"
                style={{
                  transition: 'stroke-dashoffset 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                  opacity: stats.completionRate === 0 ? 0 : 1,
                }}
              />
            </svg>
            <div className="progress-ring-center">
              <span className="ring-value">{stats.completionRate}%</span>
              <span className="ring-caption">tasks</span>
            </div>
          </div>
          <div className="progress-hero-copy">
            <span className="hero-kicker">Task progress</span>
            <h3>{getHeroHeadline(stats)}</h3>
            <p>
              {stats.completed} of {stats.total} {stats.total === 1 ? 'task' : 'tasks'} completed ·{' '}
              {stats.active} open · {stats.missedCount} missed
            </p>
          </div>
        </section>

        <section className="progress-hero study" aria-label="Study plan completion">
          <div className="hero-orbit orbit-one" aria-hidden="true" />
          <div className="hero-orbit orbit-two" aria-hidden="true" />
          <div className="progress-ring-wrap">
            <svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true">
              <circle
                cx="60"
                cy="60"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(255,255,255,0.24)"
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
                strokeDashoffset={studyRingOffset}
                transform="rotate(-90 60 60)"
                style={{
                  transition: 'stroke-dashoffset 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                  opacity: study.percent === 0 ? 0 : 1,
                }}
              />
            </svg>
            <div className="progress-ring-center">
              <span className="ring-value">{study.percent}%</span>
              <span className="ring-caption">study</span>
            </div>
          </div>
          <div className="progress-hero-copy">
            <span className="hero-kicker">Study progress</span>
            <h3>{studyHeadline}</h3>
            <p>
              {study.done} of {study.total} study topics completed across {planSummaries.length}{' '}
              {planSummaries.length === 1 ? 'timetable' : 'timetables'} · {study.pending} pending
            </p>
          </div>
        </section>
      </div>

      <section className="stat-grid prog-stat-grid" aria-label="Summary">
        <div className="stat-tile done">
          <span className="stat-icon" aria-hidden="true">
            <CheckIcon size={16} strokeWidth={2.8} />
          </span>
          <span className="stat-value">{stats.completed}</span>
          <span className="stat-label">Tasks completed</span>
        </div>
        <div className="stat-tile active">
          <span className="stat-icon" aria-hidden="true">
            <ClockIcon size={16} />
          </span>
          <span className="stat-value">{stats.active}</span>
          <span className="stat-label">Tasks in progress</span>
        </div>
        <div className={`stat-tile missed${stats.missedCount > 0 ? ' alerting' : ''}`}>
          <span className="stat-icon" aria-hidden="true">
            <AlertTriangleIcon size={16} />
          </span>
          <span className="stat-value">{stats.missedCount}</span>
          <span className="stat-label">Missed tasks</span>
        </div>
        <div className="stat-tile study">
          <span className="stat-icon" aria-hidden="true">
            <LayersIcon size={16} />
          </span>
          <span className="stat-value">{study.done}</span>
          <span className="stat-label">Study topics done</span>
        </div>
        <div className={`stat-tile study${extraDaysTotal > 0 ? ' alerting-study' : ''}`}>
          <span className="stat-icon" aria-hidden="true">
            <CalendarCheckIcon size={16} />
          </span>
          <span className="stat-value">{extraDaysTotal}</span>
          <span className="stat-label">Extra study days</span>
        </div>
      </section>

      {stats.dueNowCount > 0 && (
        <div className="due-now-note" role="status">
          <ClockIcon size={15} />
          <span>
            {stats.dueNowCount === 1
              ? '1 task is due right now. You still have a short grace period before it counts as missed.'
              : `${stats.dueNowCount} tasks are due right now. You still have a short grace period before they count as missed.`}
          </span>
        </div>
      )}

      <div className="prog-grid">
        <div className="prog-col">
          <section className="panel-card" aria-labelledby="prog-today-title">
            <div className="panel-card-head">
              <div>
                <h3 id="prog-today-title">Today&apos;s focus</h3>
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
              <span>{stats.dueTodayCount} due today</span>
            </div>
          </section>

          <section className="panel-card" aria-labelledby="prog-weekly-title">
            <div className="panel-card-head">
              <div>
                <h3 id="prog-weekly-title">Last 7 days</h3>
                <p>
                  {stats.weekCompleted} {stats.weekCompleted === 1 ? 'task' : 'tasks'} and{' '}
                  {study.weekDone} study {study.weekDone === 1 ? 'topic' : 'topics'} completed this
                  week
                </p>
              </div>
              <span className={`streak-badge${stats.streak > 0 ? ' active' : ''}`}>
                <FlameIcon size={14} />
                {stats.streak > 0 ? `${stats.streak}-day streak` : 'Start a streak'}
              </span>
            </div>

            <div className="week-legend" aria-hidden="true">
              <span>
                <i className="legend-dot task" /> Tasks
              </span>
              <span>
                <i className="legend-dot study" /> Study topics
              </span>
            </div>

            <div
              className="week-chart"
              role="img"
              aria-label={`Completed in the last 7 days: ${stats.weekly
                .map(
                  (day, index) =>
                    `${day.weekday} ${day.count} tasks and ${study.weekly[index].count} study topics`,
                )
                .join(', ')}`}
            >
              {stats.weekly.map((day, index) => {
                const studyCount = study.weekly[index].count;
                const total = day.count + studyCount;
                const totalHeight = total === 0 ? 6 : Math.max(16, Math.round((total / maxWeekCount) * 92));
                const taskHeight = total === 0 ? 6 : Math.round((day.count / total) * totalHeight);
                const studyHeight = total === 0 ? 0 : totalHeight - taskHeight;
                return (
                  <div
                    key={day.ts}
                    className={`week-col${day.isToday ? ' today' : ''}`}
                    aria-hidden="true"
                  >
                    <div className="week-bar-area">
                      {total > 0 && <span className="week-count">{total}</span>}
                      <span
                        className={`week-bar-stack${day.count > 0 ? ' has-tasks' : ''}${
                          studyCount > 0 ? ' has-study' : ''
                        }`}
                        style={{ height: `${totalHeight}px` }}
                      >
                        {studyHeight > 0 && (
                          <span className="week-seg study" style={{ height: `${studyHeight}px` }} />
                        )}
                        {taskHeight > 0 && (
                          <span className="week-seg task" style={{ height: `${taskHeight}px` }} />
                        )}
                      </span>
                    </div>
                    <span className="week-day">{day.weekday}</span>
                    <span className="week-date">{day.dayNumber}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel-card" aria-labelledby="prog-attention-title">
            <div className="panel-card-head">
              <div>
                <h3 id="prog-attention-title">Needs attention</h3>
                <p>Missed tasks and study plans that were auto-adjusted.</p>
              </div>
              {(stats.missedCount > 0 || adjustedPlans.length > 0) && (
                <span className="count-chip rose">{stats.missedCount + adjustedPlans.length}</span>
              )}
            </div>

            {stats.missedTasks.length === 0 && adjustedPlans.length === 0 ? (
              <div className="all-clear">
                <span className="all-clear-icon" aria-hidden="true">
                  <CheckIcon size={13} strokeWidth={2.8} />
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
                          <ClockIcon size={12} />
                          Was due {formatDueLabel(task.dueAt, now)}
                        </span>
                      </div>
                      <div className="missed-actions">
                        <button
                          type="button"
                          className="mini-btn done"
                          onClick={() => onCompleteTask(task.id)}
                        >
                          <CheckIcon size={13} strokeWidth={2.8} />
                          Done
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => onRescheduleTask(task)}
                        >
                          <PencilIcon size={12} />
                          Reschedule
                        </button>
                      </div>
                    </li>
                  );
                })}
                {adjustedPlans.map(({ timetable, stats: planStats }) => (
                  <li key={`plan-${timetable.id}`} className="missed-row study-row">
                    <div className="missed-copy">
                      <span className="missed-title">{timetable.title}</span>
                      <span className="missed-due study">
                        <AlertTriangleIcon size={12} />
                        Auto-adjusted after {planStats.sourceDayNumbers.length === 1 ? 'Day' : 'Days'}{' '}
                        {planStats.sourceDayNumbers.join(', ')}
                        {planStats.extraDaysRequired > 0
                          ? ` · +${planStats.extraDaysRequired} extra ${
                              planStats.extraDaysRequired === 1 ? 'day' : 'days'
                            }`
                          : ' · no extra day needed'}
                      </span>
                    </div>
                    <div className="missed-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => onOpenTimetable(timetable.id)}
                      >
                        Review plan
                        <ArrowRightIcon size={12} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="prog-col">
          <section className="panel-card" aria-labelledby="prog-plans-title">
            <div className="panel-card-head">
              <div>
                <h3 id="prog-plans-title">Study plans</h3>
                <p>Daily progress, buffer state and whether extra days were needed.</p>
              </div>
              {planSummaries.length > 0 && (
                <span className="focus-fraction">
                  {study.done}/{study.total}
                </span>
              )}
            </div>

            {planSummaries.length === 0 ? (
              <div className="all-clear neutral">
                <span className="all-clear-icon" aria-hidden="true">
                  <LayersIcon size={13} />
                </span>
                <span>No study plans yet — create one to start tracking.</span>
              </div>
            ) : (
              <ul className="plan-progress-list">
                {planSummaries.map(({ timetable, stats: planStats }) => (
                  <li key={timetable.id} className="plan-progress-item">
                    <div className="plan-progress-top">
                      <div className="plan-progress-name">
                        <strong>{timetable.title}</strong>
                        <span>
                          {planStats.completedItems} of {planStats.totalItems} topics ·{' '}
                          {planStats.totalDays} days
                        </span>
                      </div>
                      <span className="plan-progress-percent">{planStats.percent}%</span>
                    </div>
                    <div className="progress-bar thin" aria-hidden="true">
                      <span style={{ width: `${planStats.percent}%` }} />
                    </div>
                    <div className="plan-progress-tags">
                      {planStats.completed ? (
                        <span className="tag-chip success">
                          <CheckCircleIcon size={11} /> Completed
                        </span>
                      ) : planStats.todayDay ? (
                        <span className="tag-chip primary">Day {planStats.todayDay.dayNumber} is today</span>
                      ) : planStats.nextPendingDay ? (
                        <span className="tag-chip">Next: Day {planStats.nextPendingDay.dayNumber}</span>
                      ) : null}
                      {planStats.bufferUsed ? (
                        <span className="tag-chip warn">Buffer day used</span>
                      ) : planStats.bufferDays > 0 ? (
                        <span className="tag-chip">Buffer day ready</span>
                      ) : null}
                      {planStats.extraDaysRequired > 0 && (
                        <span className="tag-chip danger">
                          +{planStats.extraDaysRequired} extra{' '}
                          {planStats.extraDaysRequired === 1 ? 'day' : 'days'}
                        </span>
                      )}
                      {study.moved > 0 && (
                        <span className="tag-chip">
                          {study.moved} moved {study.moved === 1 ? 'topic' : 'topics'}
                        </span>
                      )}
                      <button
                        type="button"
                        className="mini-btn push-right"
                        onClick={() => onOpenTimetable(timetable.id)}
                      >
                        Open <ArrowRightIcon size={12} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {stats.nextTask && stats.nextTask.dueAt !== null && (
            <section className="next-up-card" aria-label="Next task">
              <span className="next-up-icon" aria-hidden="true">
                <CalendarCheckIcon size={19} />
              </span>
              <div className="next-up-copy">
                <span className="next-up-kicker">Next task</span>
                <h3>{stats.nextTask.title}</h3>
                <p>
                  <ClockIcon size={12} />
                  {formatDueLabel(stats.nextTask.dueAt, now)}
                </p>
              </div>
            </section>
          )}

          <div className="insight-box">
            <span className="insight-icon" aria-hidden="true">
              <SparklesIcon size={17} />
            </span>
            <div>
              <h3>A little nudge</h3>
              <p>
                {stats.insight}
                {study.total > 0
                  ? study.pending === 0
                    ? ' Your study plan is fully complete — amazing work!'
                    : ` Study-wise: ${study.pending} ${
                        study.pending === 1 ? 'topic is' : 'topics are'
                      } still waiting across ${planSummaries.length} ${
                        planSummaries.length === 1 ? 'timetable' : 'timetables'
                      }.`
                  : ' Create a study timetable to track study progress alongside your tasks.'}
              </p>
            </div>
          </div>

          <p className="drawer-footnote">
            Progress updates automatically as you complete, miss or reschedule tasks and study
            topics.
          </p>
        </div>
      </div>
    </div>
  );
}
