import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { MissedGraceMinutes, PageId, Task, Timetable, StudyDay } from '../types';
import {
  formatDateKeyLabel,
  formatDueLabel,
  formatTime,
  toDateInputValue,
} from '../lib/date';
import {
  STUDY_DIFFICULTY_META,
  getDayStartAt,
  getStudyDayStatus,
  getTimetableStats,
} from '../lib/study';
import { filterTasks, type ProgressStats } from '../lib/tasks';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CalendarClockIcon,
  CheckCircleIcon,
  ClockIcon,
  LayersIcon,
  PlusIcon,
  SparklesIcon,
  TargetIcon,
} from './Icons';
import { TaskItem } from './TaskItem';

interface DashboardPageProps {
  now: number;
  name: string;
  tasks: Task[];
  timetables: Timetable[];
  taskStats: ProgressStats;
  graceMinutes: MissedGraceMinutes;
  onNavigate: (page: PageId) => void;
  onOpenTimetable: (id: string) => void;
  onQuickAddTask: (title: string) => void;
  onToggleComplete: (id: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onToggleReminder: (id: string) => void;
}

interface StudySession {
  timetable: Timetable;
  day: StudyDay;
  done: number;
  total: number;
  pending: string[];
}

function MiniRing({ percent, label }: { percent: number; label: string }) {
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  return (
    <span className="mini-ring dash-ring" role="img" aria-label={`${label}: ${percent}%`}>
      <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <circle cx="22" cy="22" r={radius} fill="none" stroke="#ebe7fa" strokeWidth="4.4" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke="#5f48e0"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
          transform="rotate(-90 22 22)"
          style={{ transition: 'stroke-dashoffset 0.45s ease', opacity: percent === 0 ? 0 : 1 }}
        />
      </svg>
      <span className="mini-ring-label">{percent}%</span>
    </span>
  );
}

export function DashboardPage({
  now,
  name,
  tasks,
  timetables,
  taskStats,
  graceMinutes,
  onNavigate,
  onOpenTimetable,
  onQuickAddTask,
  onToggleComplete,
  onEditTask,
  onDeleteTask,
  onToggleReminder,
}: DashboardPageProps) {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickError, setQuickError] = useState(false);
  const todayStr = toDateInputValue(now);
  const displayName = name.trim() || 'Sneha';
  const todayLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);

  const planSummaries = useMemo(
    () => timetables.map((timetable) => ({ timetable, stats: getTimetableStats(timetable, now) })),
    [timetables, now],
  );

  const studyTotals = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const summary of planSummaries) {
      total += summary.stats.totalItems;
      done += summary.stats.completedItems;
    }
    return {
      total,
      done,
      pending: total - done,
      percent: total === 0 ? 0 : Math.round((done / total) * 100),
    };
  }, [planSummaries]);

  const sessionsToday: StudySession[] = useMemo(() => {
    const sessions: StudySession[] = [];
    for (const { timetable } of planSummaries) {
      for (const day of timetable.days) {
        if (day.kind !== 'study' || day.date !== todayStr || day.items.length === 0) continue;
        sessions.push({
          timetable,
          day,
          done: day.items.filter((item) => item.status === 'completed').length,
          total: day.items.length,
          pending: day.items.filter((item) => item.status === 'pending').map((item) => item.title),
        });
      }
    }
    return sessions.sort((a, b) => {
      const aTime = getDayStartAt(a.timetable, a.day) ?? 0;
      const bTime = getDayStartAt(b.timetable, b.day) ?? 0;
      return aTime - bTime;
    });
  }, [planSummaries, todayStr]);

  const nextSession: StudySession | null = useMemo(() => {
    let best: StudySession | null = null;
    let bestDate = '';
    for (const { timetable } of planSummaries) {
      for (const day of timetable.days) {
        if (day.kind !== 'study' || day.date <= todayStr) continue;
        if (!day.items.some((item) => item.status === 'pending')) continue;
        if (!best || day.date < bestDate) {
          best = {
            timetable,
            day,
            done: day.items.filter((item) => item.status === 'completed').length,
            total: day.items.length,
            pending: day.items
              .filter((item) => item.status === 'pending')
              .map((item) => item.title),
          };
          bestDate = day.date;
        }
      }
    }
    return best;
  }, [planSummaries, todayStr]);

  const todayTasks = useMemo(() => filterTasks(tasks, 'today', now), [tasks, now]);
  const openTodayTasks = todayTasks.filter((task) => !task.completed);
  const shownTasks = openTodayTasks.slice(0, 4);
  const adjustedPlans = planSummaries.filter((summary) => summary.stats.adjusted);
  const extraDaysTotal = planSummaries.reduce(
    (sum, summary) => sum + summary.stats.extraDaysRequired,
    0,
  );

  const handleQuickAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = quickTitle.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setQuickError(true);
      return;
    }
    onQuickAddTask(clean);
    setQuickTitle('');
    setQuickError(false);
  };

  return (
    <div className="page-body dashboard-page">
      <header className="main-header dash-header">
        <div className="greeting">
          <span className="page-eyebrow">{todayLabel}</span>
          <h1>
            Hello {displayName}!{' '}
            <span className="wave" aria-hidden="true">
              👋
            </span>
          </h1>
          <p>Here&apos;s your day at a glance — tasks on one side, study plan on the other.</p>
        </div>
        <div className="dash-header-actions">
          <button type="button" className="btn-soft" onClick={() => onNavigate('create')}>
            <SparklesIcon size={15} />
            New timetable
          </button>
          <button type="button" className="btn-primary" onClick={() => onNavigate('tasks')}>
            <PlusIcon size={15} strokeWidth={2.6} />
            Add task
          </button>
        </div>
      </header>

      {adjustedPlans.length > 0 && (
        <section className="dash-alert" role="status">
          <span className="dash-alert-icon" aria-hidden="true">
            <AlertTriangleIcon size={17} />
          </span>
          <div>
            <strong>
              {adjustedPlans.length === 1
                ? `${adjustedPlans[0].timetable.title} was auto-adjusted`
                : `${adjustedPlans.length} timetables were auto-adjusted`}
            </strong>
            <p>
              Missed-day topics were moved to the next available study days.
              {extraDaysTotal > 0
                ? ` ${extraDaysTotal} extra ${extraDaysTotal === 1 ? 'day is' : 'days are'} required in total.`
                : ' No extra days were needed.'}
            </p>
          </div>
          <button
            type="button"
            className="dash-alert-btn"
            onClick={() => {
              if (adjustedPlans[0]) onOpenTimetable(adjustedPlans[0].timetable.id);
            }}
          >
            Review schedule
            <ArrowRightIcon size={14} />
          </button>
        </section>
      )}

      <section className="dash-stats" aria-label="Overview">
        <article className="dash-stat">
          <span className="dash-stat-icon purple" aria-hidden="true">
            <TargetIcon size={17} />
          </span>
          <div className="dash-stat-copy">
            <span className="dash-stat-label">Today&apos;s tasks</span>
            <span className="dash-stat-value">
              {taskStats.doneToday}
              <small> / {taskStats.todayTotal} done</small>
            </span>
            <div className="mini-bar" aria-hidden="true">
              <span style={{ width: `${taskStats.todayRate}%` }} />
            </div>
          </div>
        </article>

        <article className="dash-stat">
          <span className="dash-stat-icon green" aria-hidden="true">
            <CheckCircleIcon size={17} />
          </span>
          <div className="dash-stat-copy">
            <span className="dash-stat-label">All tasks progress</span>
            <span className="dash-stat-value">
              {taskStats.completionRate}%
              <small>
                {' '}
                · {taskStats.completed}/{taskStats.total}
              </small>
            </span>
            <div className="mini-bar" aria-hidden="true">
              <span style={{ width: `${taskStats.completionRate}%` }} />
            </div>
          </div>
        </article>

        <article className="dash-stat">
          <span className="dash-stat-icon blue" aria-hidden="true">
            <LayersIcon size={17} />
          </span>
          <div className="dash-stat-copy">
            <span className="dash-stat-label">Study topics done</span>
            <span className="dash-stat-value">
              {studyTotals.done}
              <small> / {studyTotals.total} topics</small>
            </span>
            <div className="mini-bar" aria-hidden="true">
              <span style={{ width: `${studyTotals.percent}%` }} />
            </div>
          </div>
        </article>

        <article className="dash-stat">
          <span className="dash-stat-icon amber" aria-hidden="true">
            <CalendarClockIcon size={17} />
          </span>
          <div className="dash-stat-copy">
            <span className="dash-stat-label">Study sessions today</span>
            <span className="dash-stat-value">
              {sessionsToday.length}
              <small>
                {' '}
                · {timetables.length} {timetables.length === 1 ? 'plan' : 'plans'}
              </small>
            </span>
            <span className="dash-stat-note">
              {extraDaysTotal > 0
                ? `${extraDaysTotal} extra ${extraDaysTotal === 1 ? 'day' : 'days'} required`
                : adjustedPlans.length > 0
                  ? 'Adjusted — buffer absorbed it'
                  : studyTotals.pending === 0 && studyTotals.total > 0
                    ? 'All study topics complete'
                    : 'Plans are on track'}
            </span>
          </div>
        </article>
      </section>

      <div className="dash-grid">
        <section className="dash-card" aria-labelledby="dash-study-title">
          <div className="dash-card-head">
            <div>
              <h2 id="dash-study-title">Today&apos;s study plan</h2>
              <p>Sessions scheduled for {formatDateKeyLabel(todayStr, now)}.</p>
            </div>
            <button
              type="button"
              className="link-btn with-arrow"
              onClick={() => onNavigate('timetables')}
            >
              My Timetables <ArrowRightIcon size={13} />
            </button>
          </div>

          {sessionsToday.length === 0 ? (
            <div className="dash-empty">
              <span className="dash-empty-icon" aria-hidden="true">
                <CalendarClockIcon size={20} />
              </span>
              <div>
                <h3>No study sessions scheduled for today</h3>
                {nextSession ? (
                  <p>
                    Next up: <strong>{nextSession.timetable.title}</strong> · Day{' '}
                    {nextSession.day.dayNumber} on{' '}
                    {formatDateKeyLabel(nextSession.day.date, now)} at{' '}
                    {formatTime(getDayStartAt(nextSession.timetable, nextSession.day) ?? now)} —{' '}
                    {nextSession.pending.join(', ')}.
                  </p>
                ) : (
                  <p>
                    {timetables.length === 0
                      ? 'Create a timetable and we will spread your topics across the days.'
                      : 'You have no upcoming study sessions left. Create a new timetable to keep going.'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="dash-sessions">
              {sessionsToday.map(({ timetable, day, done, total, pending }) => {
                const status = getStudyDayStatus(day, todayStr);
                const percent = total === 0 ? 0 : Math.round((done / total) * 100);
                return (
                  <article key={`${timetable.id}-${day.id}`} className="dash-session">
                    <div className="dash-session-head">
                      <div>
                        <span className="dash-session-plan">
                          {timetable.title} · Day {day.dayNumber}
                        </span>
                        <h3>
                          <ClockIcon size={14} />
                          {formatTime(getDayStartAt(timetable, day) ?? now)}
                          <span className="dash-session-diff">
                            {STUDY_DIFFICULTY_META[timetable.difficulty].label}
                          </span>
                        </h3>
                      </div>
                      <MiniRing percent={percent} label="Today's session progress" />
                    </div>
                    <ul className="dash-session-items">
                      {day.items.map((item) => (
                        <li key={item.id} className={item.status === 'completed' ? 'done' : ''}>
                          <span className="dash-dot" aria-hidden="true" />
                          {item.title}
                          {item.kind === 'revision' ? ' (revision)' : ''}
                        </li>
                      ))}
                    </ul>
                    <div className="dash-session-foot">
                      <span className={`day-status-pill ${status}`}>
                        {done === total
                          ? 'All done today'
                          : pending.length === 1
                            ? '1 topic left'
                            : `${pending.length} topics left`}
                      </span>
                      <button
                        type="button"
                        className="btn-soft btn-sm"
                        onClick={() => onOpenTimetable(timetable.id)}
                      >
                        Open timetable <ArrowRightIcon size={13} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="dash-card" aria-labelledby="dash-tasks-title">
          <div className="dash-card-head">
            <div>
              <h2 id="dash-tasks-title">Today&apos;s tasks</h2>
              <p>Due today and anything still open from before.</p>
            </div>
            <button
              type="button"
              className="link-btn with-arrow"
              onClick={() => onNavigate('tasks')}
            >
              All tasks <ArrowRightIcon size={13} />
            </button>
          </div>

          <form className={`quick-add${quickError ? ' has-error' : ''}`} onSubmit={handleQuickAdd}>
            <input
              type="text"
              value={quickTitle}
              maxLength={140}
              placeholder="Quick add a task and press Enter..."
              aria-label="Quick add a task"
              onChange={(event) => {
                setQuickTitle(event.target.value);
                if (quickError) setQuickError(false);
              }}
            />
            <button type="submit" aria-label="Add task">
              <PlusIcon size={16} strokeWidth={2.6} />
            </button>
          </form>
          {quickError && (
            <p className="quick-add-error" role="alert">
              Type a task title first.
            </p>
          )}

          {shownTasks.length === 0 ? (
            <div className="dash-empty">
              <span className="dash-empty-icon green" aria-hidden="true">
                <CheckCircleIcon size={20} />
              </span>
              <div>
                <h3>Nothing left for today</h3>
                <p>
                  {todayTasks.length > 0
                    ? 'Every task due today is complete. Add another above if something comes up.'
                    : 'No tasks are due today. Add one above or plan ahead in My Tasks.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="task-list dash-task-list">
              {shownTasks.map((task, index) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  now={now}
                  graceMinutes={graceMinutes}
                  index={index}
                  onToggleComplete={onToggleComplete}
                  onEdit={onEditTask}
                  onDelete={onDeleteTask}
                  onToggleReminder={onToggleReminder}
                />
              ))}
            </div>
          )}

          {openTodayTasks.length > shownTasks.length && (
            <p className="dash-more">
              +{openTodayTasks.length - shownTasks.length} more open{' '}
              {openTodayTasks.length - shownTasks.length === 1 ? 'task' : 'tasks'} in My Tasks
              {taskStats.nextTask?.dueAt != null
                ? ` · Next: ${taskStats.nextTask.title} (${formatDueLabel(taskStats.nextTask.dueAt, now)})`
                : ''}
            </p>
          )}
        </section>
      </div>

      <section className="dash-card dash-plans" aria-labelledby="dash-plans-title">
        <div className="dash-card-head">
          <div>
            <h2 id="dash-plans-title">Your timetables</h2>
            <p>Progress across every study plan you&apos;ve created.</p>
          </div>
          <button type="button" className="link-btn with-arrow" onClick={() => onNavigate('create')}>
            Create new <ArrowRightIcon size={13} />
          </button>
        </div>

        {planSummaries.length === 0 ? (
          <div className="dash-empty">
            <span className="dash-empty-icon" aria-hidden="true">
              <LayersIcon size={20} />
            </span>
            <div>
              <h3>No timetables yet</h3>
              <p>Create one and it will show up here with daily progress and extra-day warnings.</p>
            </div>
          </div>
        ) : (
          <div className="dash-plan-grid">
            {[...planSummaries]
              .sort((a, b) => b.timetable.createdAt - a.timetable.createdAt)
              .slice(0, 3)
              .map(({ timetable, stats }) => (
                <button
                  key={timetable.id}
                  type="button"
                  className="dash-plan"
                  onClick={() => onOpenTimetable(timetable.id)}
                >
                  <div className="dash-plan-top">
                    <span className={`plan-badge ${timetable.difficulty}`}>
                      {STUDY_DIFFICULTY_META[timetable.difficulty].label}
                    </span>
                    <span className="dash-plan-percent">{stats.percent}%</span>
                  </div>
                  <h3>{timetable.title}</h3>
                  <div className="mini-bar" aria-hidden="true">
                    <span style={{ width: `${stats.percent}%` }} />
                  </div>
                  <div className="dash-plan-meta">
                    <span>
                      {stats.completedItems}/{stats.totalItems} topics done
                    </span>
                    <span>
                      {stats.todayDay
                        ? `Day ${stats.todayDay.dayNumber} is today`
                        : stats.completed
                          ? 'Completed'
                          : stats.nextPendingDay
                            ? `Next: Day ${stats.nextPendingDay.dayNumber}`
                            : '—'}
                    </span>
                  </div>
                  {(stats.extraDaysRequired > 0 || stats.adjusted) && (
                    <span className="dash-plan-alert">
                      <AlertTriangleIcon size={12} />
                      {stats.extraDaysRequired > 0
                        ? `Adjusted · +${stats.extraDaysRequired} extra ${stats.extraDaysRequired === 1 ? 'day' : 'days'} required`
                        : 'Adjusted · buffer day absorbed catch-up'}
                    </span>
                  )}
                  {!stats.adjusted && stats.bufferDays > 0 && (
                    <span className="dash-plan-ok">
                      <CheckCircleIcon size={12} /> Buffer day ready
                    </span>
                  )}
                </button>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
