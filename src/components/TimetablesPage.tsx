import { useMemo } from 'react';
import type { StudyDay, Timetable } from '../types';
import {
  formatDateKeyFull,
  formatDateKeyLabel,
  formatTime,
  parseDateInput,
  toDateInputValue,
} from '../lib/date';
import {
  STUDY_DIFFICULTY_META,
  describeMovedOut,
  getDayStartAt,
  getStudyDayStatus,
  getTimetableStats,
  type StudyDayStatus,
} from '../lib/study';
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CalendarPlusIcon,
  CheckIcon,
  ClockIcon,
  LayersIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
} from './Icons';
import { PageHeader } from './PageHeader';

interface TimetablesPageProps {
  now: number;
  timetables: Timetable[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleItem: (timetableId: string, dayId: string, itemId: string) => void;
  onDelete: (timetable: Timetable) => void;
  onCreate: () => void;
}

const STATUS_LABEL: Partial<Record<StudyDayStatus, string>> = {
  done: 'Completed',
  today: 'Today',
  upcoming: 'Upcoming',
  missed: 'Missed',
  partial: 'Partly done',
  buffer: 'Buffer day',
  flex: 'Flex day',
};

function formatDayTime(timetable: Timetable, day: StudyDay): string {
  const startAt = getDayStartAt(timetable, day);
  if (startAt === null) return timetable.studyTime;
  return formatTime(startAt);
}

export function TimetablesPage({
  now,
  timetables,
  selectedId,
  onSelect,
  onToggleItem,
  onDelete,
  onCreate,
}: TimetablesPageProps) {
  const sorted = useMemo(
    () => [...timetables].sort((a, b) => b.createdAt - a.createdAt),
    [timetables],
  );
  const selected = sorted.find((plan) => plan.id === selectedId) ?? sorted[0] ?? null;
  const stats = selected ? getTimetableStats(selected, now) : null;

  return (
    <div className="page-body timetables-page">
      <PageHeader
        eyebrow="Study planner"
        title="My Timetables"
        subtitle="Check off topics as you finish them. Fall behind one day and the plan quietly reshuffles itself — no manual rescheduling."
        actions={
          <button type="button" className="btn-primary" onClick={onCreate}>
            <PlusIcon size={15} strokeWidth={2.6} />
            Create timetable
          </button>
        }
      />

      {sorted.length === 0 || !selected || !stats ? (
        <section className="empty-plans" aria-label="No timetables yet">
          <span className="empty-plans-art" aria-hidden="true">
            <LayersIcon size={30} />
          </span>
          <h2>No study timetables yet</h2>
          <p>
            Turn a list of topics into a balanced day-by-day plan. Add a buffer day and we&apos;ll
            handle missed days for you.
          </p>
          <button type="button" className="btn-primary" onClick={onCreate}>
            <CalendarPlusIcon size={16} />
            Create your first timetable
          </button>
        </section>
      ) : (
        <>
          {sorted.length > 1 && (
            <div className="plan-tabs" role="tablist" aria-label="Your timetables">
              {sorted.map((plan) => {
                const planStats = getTimetableStats(plan, now);
                const active = plan.id === selected.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`plan-tab${active ? ' active' : ''}`}
                    onClick={() => onSelect(plan.id)}
                  >
                    <span className="plan-tab-title">{plan.title}</span>
                    <span className="plan-tab-meta">
                      {planStats.completedItems}/{planStats.totalItems} done
                      {planStats.extraDaysRequired > 0 && (
                        <span className="plan-tab-alert">+{planStats.extraDaysRequired}d</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <section className="plan-hero" aria-label={`${selected.title} overview`}>
            <div className="plan-hero-main">
              <div className="plan-hero-tags">
                <span className="tag-chip primary">
                  {STUDY_DIFFICULTY_META[selected.difficulty].label} ·{' '}
                  {STUDY_DIFFICULTY_META[selected.difficulty].subtitle}
                </span>
                <span className="tag-chip">
                  <ClockIcon size={12} /> Daily at {selected.studyTime}
                </span>
                <span className="tag-chip">
                  <CalendarClockIcon size={12} />
                  {formatDateKeyFull(stats.firstDate)}
                  {stats.lastDate !== stats.firstDate
                    ? ` → ${formatDateKeyFull(stats.lastDate)}`
                    : ''}
                </span>
              </div>
              <h2>{selected.title}</h2>
              <p className="plan-hero-sub">
                {stats.totalItems} {stats.totalItems === 1 ? 'item' : 'items'} across{' '}
                {stats.totalDays} scheduled {stats.totalDays === 1 ? 'day' : 'days'}
                {stats.bufferDays > 0 ? ` (${stats.bufferDays} buffer)` : ''}. Requested{' '}
                {selected.requestedDays} {selected.requestedDays === 1 ? 'day' : 'days'}
                {selected.bufferDay ? ' + buffer day' : ''}.
              </p>

              <div className="plan-progress">
                <div
                  className="progress-bar"
                  role="progressbar"
                  aria-label="Timetable completion"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={stats.percent}
                >
                  <span style={{ width: `${stats.percent}%` }} />
                </div>
                <div className="plan-progress-meta">
                  <span>
                    <strong>{stats.percent}%</strong> complete · {stats.completedItems} of{' '}
                    {stats.totalItems} done
                  </span>
                  <span>{stats.pendingItems} pending</span>
                </div>
              </div>
            </div>

            <div className="plan-hero-side">
              <div className="plan-stat-grid">
                <div className="plan-stat">
                  <span className="plan-stat-value">{stats.pendingItems}</span>
                  <span className="plan-stat-label">Pending topics</span>
                </div>
                <div className="plan-stat">
                  <span className="plan-stat-value">{stats.completedItems}</span>
                  <span className="plan-stat-label">Completed</span>
                </div>
                <div className={`plan-stat${stats.extraDaysRequired > 0 ? ' warn' : ''}`}>
                  <span className="plan-stat-value">{stats.extraDaysRequired}</span>
                  <span className="plan-stat-label">Extra days required</span>
                </div>
                <div className={`plan-stat${stats.bufferUsed ? ' used' : ''}`}>
                  <span className="plan-stat-value small">
                    {stats.bufferUsed
                      ? 'Used'
                      : stats.bufferDays > 0
                        ? 'Ready'
                        : 'None'}
                  </span>
                  <span className="plan-stat-label">Buffer day</span>
                </div>
              </div>
              <button
                type="button"
                className="btn-text-danger plan-delete"
                onClick={() => onDelete(selected)}
              >
                <TrashIcon size={14} />
                Delete timetable
              </button>
            </div>
          </section>

          {stats.adjusted && (
            <section className="adjustment-banner" role="status" aria-live="polite">
              <span className="adjustment-icon" aria-hidden="true">
                <AlertTriangleIcon size={18} />
              </span>
              <div className="adjustment-copy">
                <h3>Schedule auto-adjusted after a missed day</h3>
                <p>
                  Unfinished topics were moved to the next available study days and later days
                  were recalculated so nothing is lost.
                  {stats.extraDaysRequired > 0
                    ? ` ${stats.extraDaysRequired} extra ${
                        stats.extraDaysRequired === 1 ? 'day is' : 'days are'
                      } required beyond your requested ${selected.requestedDays} ${
                        selected.requestedDays === 1 ? 'day' : 'days'
                      }${selected.bufferDay ? ' + buffer' : ''}.`
                    : stats.bufferUsed
                      ? ' Your buffer day absorbed the catch-up — no extra day was needed.'
                      : ' No extra days were needed.'}
                </p>
                <div className="adjustment-tags">
                  {stats.missedDays.map((day) => (
                    <span key={day.id} className="adjustment-tag">
                      Day {day.dayNumber}: {describeMovedOut(day)}
                    </span>
                  ))}
                  {stats.bufferUsed && (
                    <span className="adjustment-tag buffer">Buffer day used for catch-up</span>
                  )}
                  {stats.extraDaysRequired > 0 && (
                    <span className="adjustment-tag warn">
                      +{stats.extraDaysRequired} extra{' '}
                      {stats.extraDaysRequired === 1 ? 'day' : 'days'} required
                    </span>
                  )}
                </div>
              </div>
            </section>
          )}

          <div className="timeline-head">
            <h3>Day-by-day plan</h3>
            <p>Tap a topic to mark it done. Past days with open topics are recovered automatically.</p>
          </div>

          <ol className="day-list">
            {selected.days.map((day) => {
              const status = getStudyDayStatus(day, toDateInputValue(now));
              const dateTs = parseDateInput(day.date);
              const doneCount = day.items.filter((item) => item.status === 'completed').length;
              const isBuffer = day.kind === 'buffer';
              return (
                <li key={day.id} className={`day-card status-${status}`}>
                  <div className="day-card-head">
                    <div className="day-badge" aria-hidden="true">
                      <span className="day-badge-label">Day</span>
                      <span className="day-badge-num">{day.dayNumber}</span>
                    </div>
                    <div className="day-head-copy">
                      <div className="day-title-row">
                        <h4>
                          {dateTs !== null ? formatDateKeyLabel(day.date, now) : day.date}
                          {dateTs !== null &&
                            formatDateKeyLabel(day.date, now) !== formatDateKeyFull(day.date) && (
                              <span className="day-date-full">
                                {' '}
                                · {formatDateKeyFull(day.date)}
                              </span>
                            )}
                        </h4>
                        {!isBuffer && (
                          <span className={`day-status-pill ${status}`}>
                            {STATUS_LABEL[status] ?? status}
                          </span>
                        )}
                        {isBuffer && <span className="day-status-pill buffer">Buffer day</span>}
                        {!isBuffer && day.wasBuffer && (
                          <span className="day-status-pill buffer">Buffer used</span>
                        )}
                      </div>
                      <div className="day-meta-row">
                        {isBuffer ? (
                          <span>
                            <CalendarClockIcon size={13} /> {day.note ?? 'Extra buffer day'}
                          </span>
                        ) : (
                          <>
                            <span>
                              <ClockIcon size={13} /> {formatDayTime(selected, day)}
                            </span>
                            <span>
                              <CheckIcon size={13} /> {doneCount}/{day.items.length} done
                            </span>
                            {day.wasBuffer && (
                              <span className="was-buffer-note">
                                <CalendarClockIcon size={13} /> Buffer day used for catch-up
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {day.movedOut.length > 0 && (
                    <div className="day-moved-note">
                      <AlertTriangleIcon size={14} />
                      <div>
                        <strong>
                          {status === 'partial' ? 'Partly completed' : 'Missed day'} —{' '}
                          {describeMovedOut(day)}
                        </strong>
                        <ul>
                          {day.movedOut.map((record) => (
                            <li key={record.itemId}>
                              {record.title} → Day {record.toDayNumber}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {isBuffer ? (
                    <p className="day-buffer-note">
                      {day.wasBuffer
                        ? 'The buffer day is now a study day and its topics can be checked off above.'
                        : 'Nothing scheduled. If you fall behind, this day becomes catch-up time before any extra day is added.'}
                    </p>
                  ) : day.items.length === 0 && day.movedOut.length === 0 ? (
                    <p className="day-empty-note">{day.note ?? 'Flex day — rest or catch up.'}</p>
                  ) : day.items.length > 0 ? (
                    <ul className="study-items">
                      {day.items.map((item) => {
                        const done = item.status === 'completed';
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              className={`study-item${done ? ' done' : ''}`}
                              aria-pressed={done}
                              aria-label={
                                done
                                  ? `Mark "${item.title}" as not completed`
                                  : `Mark "${item.title}" as completed`
                              }
                              onClick={() => onToggleItem(selected.id, day.id, item.id)}
                            >
                              <span className="study-check" aria-hidden="true">
                                <CheckIcon size={13} strokeWidth={3.2} />
                              </span>
                              <span className="study-item-title">{item.title}</span>
                              <span className="study-tags">
                                {item.kind === 'revision' && (
                                  <span className="study-tag revision">
                                    <SparklesIcon size={11} /> Revision
                                  </span>
                                )}
                                {item.carriedFromDay !== null && (
                                  <span className="study-tag moved">
                                    From Day {item.carriedFromDay}
                                    {item.timesMoved > 1 ? ` · moved ${item.timesMoved}×` : ''}
                                  </span>
                                )}
                                {done && <span className="study-tag done">Done</span>}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ol>

          <p className="planner-footnote">
            <SparklesIcon size={14} />
            Smart recovery: open topics on past days move to the next study day up to capacity.
            Overflow fills the buffer day first, then adds extra days automatically.
          </p>
        </>
      )}
    </div>
  );
}
